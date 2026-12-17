import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createNotification, db, initDatabase, logActivity } from './server/db.ts';
import {
  cleanText,
  constantTimeEqual,
  generateSessionToken,
  hashPassword,
  hashToken,
  isValidDateStr,
  isValidEmail,
  isValidTimeStr,
  verifyPassword,
} from './server/security.ts';
import {
  formatIndonesianDate,
  getCurrentWIBMinutes,
  getDayOfWeekFromDate,
  getNowWIBISO,
  getTodayWIBDate,
  minutesToTime,
  timesOverlap,
  timeToMinutes,
} from './server/time.ts';
import type {
  Appointment,
  AvailabilitySlot,
  TimeSlotOption,
  User,
  UserRole,
} from './src/types.ts';

initDatabase();

interface AuthenticatedRequest extends Request {
  user?: User;
  tokenHash?: string;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam

const DAY_NAMES_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

function serializeUser(row: Record<string, unknown>): User {
  return {
    id: Number(row.id),
    full_name: String(row.full_name),
    email: String(row.email),
    role: row.role as UserRole,
    identifier: String(row.identifier ?? ''),
    department_or_field: String(row.department_or_field ?? ''),
    room_or_location: String(row.room_or_location ?? ''),
    is_active: Number(row.is_active ?? 1),
    has_password: Boolean(row.password_hash && String(row.password_hash).length > 0),
    created_at: String(row.created_at),
  };
}

function createSession(userId: number): string {
  const token = generateSessionToken();
  const tokenHash = hashToken(token);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, userId, expiresAt, getNowWIBISO());
  return token;
}

function cleanupExpiredSessions() {
  db.prepare(`DELETE FROM sessions WHERE expires_at < ?`).run(Date.now());
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan login terlebih dahulu.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Token sesi tidak valid.' });
    return;
  }

  const tokenHash = hashToken(token);
  const row = db
    .prepare(`
      SELECT u.*, s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as (Record<string, unknown> & { expires_at: number }) | undefined;

  if (!row || row.expires_at < Date.now()) {
    if (row) {
      db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
    }
    res.status(401).json({ error: 'Sesi telah berakhir. Silakan login kembali.' });
    return;
  }

  if (Number(row.is_active) !== 1) {
    res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan oleh administrator.' });
    return;
  }

  req.user = serializeUser(row);
  req.tokenHash = tokenHash;
  next();
}

function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin untuk mengakses fitur ini.' });
      return;
    }
    next();
  };
}

function getEnvAdminConfig() {
  const passcode = (process.env.ADMIN_PASSCODE || '').trim();
  const email = (process.env.ADMIN_EMAIL || 'admin@bimbinganku.ac.id').trim().toLowerCase();
  return {
    active: passcode.length > 0,
    passcode,
    email,
  };
}

function hasDatabaseAdmin(): boolean {
  const row = db
    .prepare(`SELECT COUNT(*) as cnt FROM users WHERE role = 'admin' AND password_hash != ''`)
    .get() as { cnt: number };
  return row.cnt > 0;
}

function computeAvailableSlotsForDate(lecturerId: number, dateStr: string): TimeSlotOption[] {
  const dow = getDayOfWeekFromDate(dateStr);
  const rules = db
    .prepare(`
      SELECT * FROM availability_slots
      WHERE lecturer_id = ? AND day_of_week = ? AND is_active = 1
      ORDER BY start_time ASC
    `)
    .all(lecturerId, dow) as AvailabilitySlot[];

  if (rules.length === 0) {
    return [];
  }

  const existingAppointments = db
    .prepare(`
      SELECT start_time, end_time, status
      FROM appointments
      WHERE lecturer_id = ? AND consultation_date = ? AND status IN ('disetujui', 'menunggu')
    `)
    .all(lecturerId, dateStr) as Array<{
    start_time: string;
    end_time: string;
    status: 'disetujui' | 'menunggu';
  }>;

  const todayWIB = getTodayWIBDate();
  const currentMinutesWIB = getCurrentWIBMinutes();

  const slots: TimeSlotOption[] = [];

  for (const rule of rules) {
    const startMin = timeToMinutes(rule.start_time);
    const endMin = timeToMinutes(rule.end_time);
    const step = Math.max(15, Number(rule.slot_duration_minutes) || 60);

    for (let cursor = startMin; cursor + step <= endMin; cursor += step) {
      const sTime = minutesToTime(cursor);
      const eTime = minutesToTime(cursor + step);

      const isApprovedBooked = existingAppointments.some(
        (appt) => appt.status === 'disetujui' && timesOverlap(sTime, eTime, appt.start_time, appt.end_time)
      );

      if (isApprovedBooked) {
        slots.push({
          start_time: sTime,
          end_time: eTime,
          status: 'booked',
          reason: 'Sudah disetujui untuk jadwal lain',
        });
        continue;
      }

      const isPastDate = dateStr < todayWIB;
      const isPastToday = dateStr === todayWIB && cursor <= currentMinutesWIB;
      if (isPastDate || isPastToday) {
        slots.push({
          start_time: sTime,
          end_time: eTime,
          status: 'past',
          reason: 'Waktu telah berlalu (WIB)',
        });
        continue;
      }

      const hasPending = existingAppointments.some(
        (appt) => appt.status === 'menunggu' && timesOverlap(sTime, eTime, appt.start_time, appt.end_time)
      );

      if (hasPending) {
        slots.push({
          start_time: sTime,
          end_time: eTime,
          status: 'pending',
          reason: 'Sedang diajukan (menunggu konfirmasi)',
        });
        continue;
      }

      slots.push({
        start_time: sTime,
        end_time: eTime,
        status: 'available',
      });
    }
  }

  return slots;
}

const APPOINTMENT_SELECT_SQL = `
  SELECT
    a.id,
    a.student_id,
    a.lecturer_id,
    s.full_name AS student_name,
    s.identifier AS student_identifier,
    s.department_or_field AS student_department,
    s.email AS student_email,
    l.full_name AS lecturer_name,
    l.identifier AS lecturer_identifier,
    l.department_or_field AS lecturer_field,
    l.room_or_location AS lecturer_room,
    a.topic,
    a.consultation_date,
    a.start_time,
    a.end_time,
    a.additional_notes,
    a.lecturer_notes,
    a.status,
    a.submitted_at,
    a.updated_at
  FROM appointments a
  JOIN users s ON s.id = a.student_id
  JOIN users l ON l.id = a.lecturer_id
`;

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // --- HEALTH ---
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timezone: 'Asia/Jakarta', nowWIB: getNowWIBISO() });
  });

  // --- PUBLIC AUTH STATUS ---
  app.get('/api/auth/status', (_req, res) => {
    const envAdmin = getEnvAdminConfig();
    const dbAdminExists = hasDatabaseAdmin();
    const lecturersCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE role = 'dosen' AND is_active = 1`).get() as { cnt: number }
    ).cnt;
    const studentsCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE role = 'mahasiswa' AND is_active = 1`).get() as { cnt: number }
    ).cnt;
    const approvedCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM appointments WHERE status IN ('disetujui', 'selesai')`).get() as {
        cnt: number;
      }
    ).cnt;

    res.json({
      adminConfigured: envAdmin.active || dbAdminExists,
      envAdminActive: envAdmin.active,
      summary: {
        lecturersCount,
        studentsCount,
        approvedCount,
      },
    });
  });

  // --- FIRST-RUN ADMIN SETUP (ONE-TIME ATOMIC BOOTSTRAP) ---
  app.post('/api/auth/setup-admin', (req, res) => {
    const envAdmin = getEnvAdminConfig();
    if (envAdmin.active || hasDatabaseAdmin()) {
      res.status(403).json({
        error: 'Akun administrator sudah aktif. Gunakan halaman login standar.',
      });
      return;
    }

    const full_name = cleanText(req.body?.full_name, 120);
    const email = cleanText(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (full_name.length < 3) {
      res.status(400).json({ error: 'Nama lengkap minimal 3 karakter.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Kata sandi administrator minimal 8 karakter.' });
      return;
    }

    const existingEmail = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
    if (existingEmail) {
      res.status(409).json({ error: 'Email tersebut sudah terdaftar.' });
      return;
    }

    const tx = db.transaction(() => {
      if (hasDatabaseAdmin()) {
        return null;
      }
      const nowISO = getNowWIBISO();
      const passwordHash = hashPassword(password);
      const info = db
        .prepare(`
          INSERT INTO users (full_name, email, password_hash, role, identifier, department_or_field, room_or_location, is_active, created_at)
          VALUES (?, ?, ?, 'admin', 'ADMIN-001', 'Administrasi Akademik', 'Pusat Layanan Akademik', 1, ?)
        `)
        .run(full_name, email, passwordHash, nowISO);
      const userId = Number(info.lastInsertRowid);
      logActivity(userId, full_name, 'admin', 'Aktivasi Administrator', `Akun administrator utama (${email}) berhasil diaktifkan.`);
      return db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as Record<string, unknown>;
    });

    const created = tx();
    if (!created) {
      res.status(403).json({ error: 'Akun administrator sudah dikonfigurasi.' });
      return;
    }

    const user = serializeUser(created);
    const token = createSession(user.id);
    res.status(201).json({ token, user });
  });

  // --- REGISTER (MAHASISWA / DOSEN) ---
  app.post('/api/auth/register', (req, res) => {
    try {
      const full_name = cleanText(req.body?.full_name, 120);
      const email = cleanText(req.body?.email, 160).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const role = req.body?.role;
      const identifier = cleanText(req.body?.identifier, 60);
      const departmentInput = cleanText(req.body?.department_or_field, 140);
      const department_or_field =
        departmentInput || (role === 'mahasiswa' ? 'Program Studi Umum' : 'Pembimbing Akademik');
      const room_or_location = cleanText(req.body?.room_or_location, 140);

      if (role !== 'mahasiswa' && role !== 'dosen') {
        res.status(400).json({ error: 'Pilih jenis akun Mahasiswa/Siswa atau Dosen/Guru.' });
        return;
      }
      if (full_name.length < 2) {
        res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Format email tidak valid.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'Password minimal 6 karakter.' });
        return;
      }

      const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
      if (existing) {
        res.status(409).json({
          error: 'Email sudah terdaftar di sistem. Silakan gunakan tab Login untuk masuk.',
        });
        return;
      }

      const nowISO = getNowWIBISO();
      const passwordHash = hashPassword(password);

      const tx = db.transaction(() => {
        const info = db
          .prepare(`
            INSERT INTO users (full_name, email, password_hash, role, identifier, department_or_field, room_or_location, is_active, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
          `)
          .run(
            full_name,
            email,
            passwordHash,
            role,
            identifier,
            department_or_field,
            role === 'dosen' ? room_or_location || 'Ruang Konsultasi Akademik' : '',
            nowISO
          );

        const userId = Number(info.lastInsertRowid);

        // Berikan jadwal ketersediaan awal yang dapat diubah oleh dosen baru
        if (role === 'dosen') {
          const insertSlot = db.prepare(`
            INSERT INTO availability_slots (lecturer_id, day_of_week, start_time, end_time, slot_duration_minutes, is_active, created_at)
            VALUES (?, ?, ?, ?, 60, 1, ?)
          `);
          insertSlot.run(userId, 1, '09:00', '12:00', nowISO);
          insertSlot.run(userId, 3, '09:00', '12:00', nowISO);
          insertSlot.run(userId, 5, '13:00', '15:00', nowISO);
        }

        logActivity(
          userId,
          full_name,
          role,
          'Registrasi Akun',
          `Pengguna baru mendaftar sebagai ${role === 'mahasiswa' ? 'Mahasiswa/Siswa' : 'Dosen/Guru'} (${email}).`
        );

        return db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as Record<string, unknown>;
      });

      const createdRow = tx();
      const user = serializeUser(createdRow);
      const token = createSession(user.id);
      res.status(201).json({ token, user });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Gagal memproses pendaftaran akun. Silakan coba lagi.' });
    }
  });

  // --- LOGIN ---
  app.post('/api/auth/login', (req, res) => {
    cleanupExpiredSessions();

    const email = cleanText(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Email dan password wajib diisi.' });
      return;
    }

    // Cek override env ADMIN_PASSCODE jika dikonfigurasi di server
    const envAdmin = getEnvAdminConfig();
    if (envAdmin.active && email === envAdmin.email && constantTimeEqual(password, envAdmin.passcode)) {
      let adminRow = db.prepare(`SELECT * FROM users WHERE email = ? AND role = 'admin'`).get(email) as
        | Record<string, unknown>
        | undefined;
      if (!adminRow) {
        const nowISO = getNowWIBISO();
        const info = db
          .prepare(`
            INSERT INTO users (full_name, email, password_hash, role, identifier, department_or_field, room_or_location, is_active, created_at)
            VALUES ('Administrator Akademik', ?, ?, 'admin', 'ADMIN-ENV', 'Administrasi Akademik', 'Pusat Layanan Akademik', 1, ?)
          `)
          .run(email, hashPassword(password), nowISO);
        adminRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(Number(info.lastInsertRowid)) as Record<
          string,
          unknown
        >;
      }
      const user = serializeUser(adminRow);
      const token = createSession(user.id);
      logActivity(user.id, user.full_name, user.role, 'Login Sistem', 'Masuk ke panel administrator.');
      res.json({ token, user });
      return;
    }

    const userRow = db.prepare(`SELECT * FROM users WHERE email = ?`).get(email) as
      | Record<string, unknown>
      | undefined;

    if (!userRow) {
      res.status(401).json({ error: 'Email atau password tidak sesuai.' });
      return;
    }

    if (Number(userRow.is_active) !== 1) {
      res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan. Hubungi administrator.' });
      return;
    }

    const storedHash = String(userRow.password_hash ?? '');
    if (!storedHash || !verifyPassword(password, storedHash)) {
      res.status(401).json({ error: 'Email atau password tidak sesuai.' });
      return;
    }

    const user = serializeUser(userRow);
    const token = createSession(user.id);
    logActivity(user.id, user.full_name, user.role, 'Login Sistem', `Berhasil masuk sebagai ${user.role}.`);
    res.json({ token, user });
  });

  // --- LOGOUT & CURRENT USER ---
  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.tokenHash) {
      db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(req.tokenHash);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  // --- DASHBOARD SUMMARY ---
  app.get('/api/dashboard/summary', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const todayWIB = getTodayWIBDate();
    const currentMin = getCurrentWIBMinutes();
    const nowTimeStr = minutesToTime(currentMin);

    if (user.role === 'mahasiswa') {
      const counts = db
        .prepare(`
          SELECT
            COUNT(*) AS totalAppointments,
            SUM(CASE WHEN status = 'menunggu' THEN 1 ELSE 0 END) AS pendingAppointments,
            SUM(CASE WHEN status = 'disetujui' THEN 1 ELSE 0 END) AS approvedAppointments,
            SUM(CASE WHEN status = 'selesai' THEN 1 ELSE 0 END) AS completedAppointments,
            SUM(CASE WHEN status IN ('ditolak', 'dibatalkan') THEN 1 ELSE 0 END) AS rejectedOrCancelled
          FROM appointments
          WHERE student_id = ?
        `)
        .get(user.id) as Record<string, number | null>;

      const nextAppointment = db
        .prepare(`
          ${APPOINTMENT_SELECT_SQL}
          WHERE a.student_id = ?
            AND a.status = 'disetujui'
            AND (a.consultation_date > ? OR (a.consultation_date = ? AND a.end_time >= ?))
          ORDER BY a.consultation_date ASC, a.start_time ASC
          LIMIT 1
        `)
        .get(user.id, todayWIB, todayWIB, nowTimeStr) as Appointment | undefined;

      res.json({
        role: user.role,
        todayWIB,
        counts: {
          totalAppointments: Number(counts.totalAppointments ?? 0),
          pendingAppointments: Number(counts.pendingAppointments ?? 0),
          approvedAppointments: Number(counts.approvedAppointments ?? 0),
          completedAppointments: Number(counts.completedAppointments ?? 0),
          rejectedOrCancelled: Number(counts.rejectedOrCancelled ?? 0),
        },
        nextAppointment: nextAppointment ?? null,
      });
      return;
    }

    if (user.role === 'dosen') {
      const counts = db
        .prepare(`
          SELECT
            COUNT(*) AS totalAppointments,
            SUM(CASE WHEN status = 'menunggu' THEN 1 ELSE 0 END) AS pendingAppointments,
            SUM(CASE WHEN status = 'disetujui' THEN 1 ELSE 0 END) AS approvedAppointments,
            SUM(CASE WHEN status = 'selesai' THEN 1 ELSE 0 END) AS completedAppointments,
            SUM(CASE WHEN status IN ('ditolak', 'dibatalkan') THEN 1 ELSE 0 END) AS rejectedOrCancelled,
            SUM(CASE WHEN status = 'disetujui' AND consultation_date = ? THEN 1 ELSE 0 END) AS todayAppointments
          FROM appointments
          WHERE lecturer_id = ?
        `)
        .get(todayWIB, user.id) as Record<string, number | null>;

      const nextAppointment = db
        .prepare(`
          ${APPOINTMENT_SELECT_SQL}
          WHERE a.lecturer_id = ?
            AND a.status = 'disetujui'
            AND (a.consultation_date > ? OR (a.consultation_date = ? AND a.end_time >= ?))
          ORDER BY a.consultation_date ASC, a.start_time ASC
          LIMIT 1
        `)
        .get(user.id, todayWIB, todayWIB, nowTimeStr) as Appointment | undefined;

      res.json({
        role: user.role,
        todayWIB,
        counts: {
          totalAppointments: Number(counts.totalAppointments ?? 0),
          pendingAppointments: Number(counts.pendingAppointments ?? 0),
          approvedAppointments: Number(counts.approvedAppointments ?? 0),
          completedAppointments: Number(counts.completedAppointments ?? 0),
          rejectedOrCancelled: Number(counts.rejectedOrCancelled ?? 0),
          todayAppointments: Number(counts.todayAppointments ?? 0),
        },
        nextAppointment: nextAppointment ?? null,
      });
      return;
    }

    // Admin
    const counts = db
      .prepare(`
        SELECT
          COUNT(*) AS totalAppointments,
          SUM(CASE WHEN status = 'menunggu' THEN 1 ELSE 0 END) AS pendingAppointments,
          SUM(CASE WHEN status = 'disetujui' THEN 1 ELSE 0 END) AS approvedAppointments,
          SUM(CASE WHEN status = 'selesai' THEN 1 ELSE 0 END) AS completedAppointments,
          SUM(CASE WHEN status IN ('ditolak', 'dibatalkan') THEN 1 ELSE 0 END) AS rejectedOrCancelled,
          SUM(CASE WHEN status = 'disetujui' AND consultation_date = ? THEN 1 ELSE 0 END) AS todayAppointments
        FROM appointments
      `)
      .get(todayWIB) as Record<string, number | null>;

    const totalStudents = (
      db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE role = 'mahasiswa'`).get() as { cnt: number }
    ).cnt;
    const totalLecturers = (
      db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE role = 'dosen'`).get() as { cnt: number }
    ).cnt;

    res.json({
      role: user.role,
      todayWIB,
      counts: {
        totalAppointments: Number(counts.totalAppointments ?? 0),
        pendingAppointments: Number(counts.pendingAppointments ?? 0),
        approvedAppointments: Number(counts.approvedAppointments ?? 0),
        completedAppointments: Number(counts.completedAppointments ?? 0),
        rejectedOrCancelled: Number(counts.rejectedOrCancelled ?? 0),
        todayAppointments: Number(counts.todayAppointments ?? 0),
        totalStudents,
        totalLecturers,
      },
      nextAppointment: null,
    });
  });

  // --- LECTURERS DIRECTORY & AVAILABLE SLOTS ---
  app.get('/api/lecturers', requireAuth, (_req: AuthenticatedRequest, res) => {
    const lecturers = db
      .prepare(`
        SELECT * FROM users
        WHERE role = 'dosen' AND is_active = 1
        ORDER BY full_name ASC
      `)
      .all() as Record<string, unknown>[];

    const allSlots = db
      .prepare(`
        SELECT * FROM availability_slots
        WHERE is_active = 1
        ORDER BY day_of_week ASC, start_time ASC
      `)
      .all() as AvailabilitySlot[];

    const result = lecturers.map((l) => {
      const user = serializeUser(l);
      const slots = allSlots.filter((s) => s.lecturer_id === user.id);
      const activeDays = Array.from(new Set(slots.map((s) => s.day_of_week))).sort((a, b) => a - b);
      return {
        ...user,
        availability_slots: slots,
        active_days: activeDays,
      };
    });

    res.json({ lecturers: result });
  });

  app.get('/api/lecturers/:id/available-slots', requireAuth, (req: AuthenticatedRequest, res) => {
    const lecturerId = Number(req.params.id);
    const dateStr = cleanText(req.query.date, 20);

    if (!Number.isInteger(lecturerId) || lecturerId <= 0) {
      res.status(400).json({ error: 'ID dosen/guru tidak valid.' });
      return;
    }
    if (!isValidDateStr(dateStr)) {
      res.status(400).json({ error: 'Format tanggal harus YYYY-MM-DD.' });
      return;
    }

    const lecturer = db
      .prepare(`SELECT id, full_name FROM users WHERE id = ? AND role = 'dosen' AND is_active = 1`)
      .get(lecturerId) as { id: number; full_name: string } | undefined;

    if (!lecturer) {
      res.status(404).json({ error: 'Dosen/guru tidak ditemukan.' });
      return;
    }

    const slots = computeAvailableSlotsForDate(lecturerId, dateStr);
    res.json({
      lecturerId,
      date: dateStr,
      dayOfWeek: getDayOfWeekFromDate(dateStr),
      dayName: DAY_NAMES_ID[getDayOfWeekFromDate(dateStr)],
      todayWIB: getTodayWIBDate(),
      slots,
    });
  });

  // --- AVAILABILITY MANAGEMENT (DOSEN / ADMIN) ---
  app.get('/api/availability', requireAuth, requireRole('dosen', 'admin'), (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const targetLecturerId =
      user.role === 'admin' && req.query.lecturerId ? Number(req.query.lecturerId) : user.id;

    if (!Number.isInteger(targetLecturerId) || targetLecturerId <= 0) {
      res.status(400).json({ error: 'ID dosen/guru tidak valid.' });
      return;
    }

    const slots = db
      .prepare(`
        SELECT * FROM availability_slots
        WHERE lecturer_id = ?
        ORDER BY day_of_week ASC, start_time ASC
      `)
      .all(targetLecturerId) as AvailabilitySlot[];

    res.json({ slots });
  });

  app.post('/api/availability', requireAuth, requireRole('dosen', 'admin'), (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const lecturerId =
      user.role === 'admin' && req.body?.lecturer_id ? Number(req.body.lecturer_id) : user.id;
    const dayOfWeek = Number(req.body?.day_of_week);
    const startTime = cleanText(req.body?.start_time, 10);
    const endTime = cleanText(req.body?.end_time, 10);
    const duration = Number(req.body?.slot_duration_minutes ?? 60);

    if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
      res.status(400).json({ error: 'Hari tidak valid.' });
      return;
    }
    if (!isValidTimeStr(startTime) || !isValidTimeStr(endTime)) {
      res.status(400).json({ error: 'Format jam harus HH:MM (contoh: 09:00).' });
      return;
    }
    const startMin = timeToMinutes(startTime);
    const endMin = timeToMinutes(endTime);
    if (endMin <= startMin) {
      res.status(400).json({ error: 'Jam selesai harus lebih akhir daripada jam mulai.' });
      return;
    }
    if (![15, 30, 45, 60, 90, 120].includes(duration) || endMin - startMin < duration) {
      res.status(400).json({ error: 'Durasi slot tidak valid atau melebihi rentang waktu.' });
      return;
    }

    // Cegah rentang ketersediaan bertabrakan di hari yang sama
    const existing = db
      .prepare(`SELECT * FROM availability_slots WHERE lecturer_id = ? AND day_of_week = ?`)
      .all(lecturerId, dayOfWeek) as AvailabilitySlot[];

    if (existing.some((slot) => timesOverlap(startTime, endTime, slot.start_time, slot.end_time))) {
      res.status(409).json({
        error: `Rentang jam ${startTime}–${endTime} bertabrakan dengan jadwal ketersediaan lain pada hari ${DAY_NAMES_ID[dayOfWeek]}.`,
      });
      return;
    }

    const nowISO = getNowWIBISO();
    const info = db
      .prepare(`
        INSERT INTO availability_slots (lecturer_id, day_of_week, start_time, end_time, slot_duration_minutes, is_active, created_at)
        VALUES (?, ?, ?, ?, ?, 1, ?)
      `)
      .run(lecturerId, dayOfWeek, startTime, endTime, duration, nowISO);

    logActivity(
      user.id,
      user.full_name,
      user.role,
      'Pengaturan Ketersediaan',
      `Menambahkan jadwal ketersediaan hari ${DAY_NAMES_ID[dayOfWeek]} (${startTime}–${endTime} WIB, durasi ${duration} menit).`
    );

    const created = db
      .prepare(`SELECT * FROM availability_slots WHERE id = ?`)
      .get(Number(info.lastInsertRowid)) as AvailabilitySlot;

    res.status(201).json({ slot: created });
  });

  app.patch('/api/availability/:id', requireAuth, requireRole('dosen', 'admin'), (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const slotId = Number(req.params.id);
    if (!Number.isInteger(slotId) || slotId <= 0) {
      res.status(400).json({ error: 'ID ketersediaan tidak valid.' });
      return;
    }

    const existing = db
      .prepare(`SELECT * FROM availability_slots WHERE id = ?`)
      .get(slotId) as AvailabilitySlot | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Jadwal ketersediaan tidak ditemukan.' });
      return;
    }
    if (user.role !== 'admin' && existing.lecturer_id !== user.id) {
      res.status(403).json({ error: 'Anda tidak dapat mengubah jadwal ketersediaan dosen lain.' });
      return;
    }

    const isActive =
      typeof req.body?.is_active === 'boolean'
        ? req.body.is_active
          ? 1
          : 0
        : existing.is_active;

    db.prepare(`UPDATE availability_slots SET is_active = ? WHERE id = ?`).run(isActive, slotId);

    const updated = db.prepare(`SELECT * FROM availability_slots WHERE id = ?`).get(slotId) as AvailabilitySlot;
    res.json({ slot: updated });
  });

  app.delete('/api/availability/:id', requireAuth, requireRole('dosen', 'admin'), (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const slotId = Number(req.params.id);
    if (!Number.isInteger(slotId) || slotId <= 0) {
      res.status(400).json({ error: 'ID ketersediaan tidak valid.' });
      return;
    }

    const existing = db
      .prepare(`SELECT * FROM availability_slots WHERE id = ?`)
      .get(slotId) as AvailabilitySlot | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Jadwal ketersediaan tidak ditemukan.' });
      return;
    }
    if (user.role !== 'admin' && existing.lecturer_id !== user.id) {
      res.status(403).json({ error: 'Anda tidak dapat menghapus jadwal ketersediaan dosen lain.' });
      return;
    }

    db.prepare(`DELETE FROM availability_slots WHERE id = ?`).run(slotId);
    logActivity(
      user.id,
      user.full_name,
      user.role,
      'Hapus Ketersediaan',
      `Menghapus jadwal hari ${DAY_NAMES_ID[existing.day_of_week]} (${existing.start_time}–${existing.end_time} WIB).`
    );
    res.json({ ok: true });
  });

  // --- APPOINTMENTS ---
  app.get('/api/appointments', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const statusFilter = cleanText(req.query.status, 30);

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (user.role === 'mahasiswa') {
      conditions.push('a.student_id = ?');
      params.push(user.id);
    } else if (user.role === 'dosen') {
      conditions.push('a.lecturer_id = ?');
      params.push(user.id);
    }

    if (
      statusFilter &&
      ['menunggu', 'disetujui', 'ditolak', 'dibatalkan', 'selesai'].includes(statusFilter)
    ) {
      conditions.push('a.status = ?');
      params.push(statusFilter);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(`
        ${APPOINTMENT_SELECT_SQL}
        ${whereClause}
        ORDER BY a.consultation_date DESC, a.start_time DESC, a.id DESC
      `)
      .all(...params) as Appointment[];

    res.json({ appointments: rows });
  });

  app.post('/api/appointments', requireAuth, requireRole('mahasiswa'), (req: AuthenticatedRequest, res) => {
    const student = req.user!;
    const lecturerId = Number(req.body?.lecturer_id);
    const topic = cleanText(req.body?.topic, 240);
    const consultationDate = cleanText(req.body?.consultation_date, 20);
    const startTime = cleanText(req.body?.start_time, 10);
    const endTime = cleanText(req.body?.end_time, 10);
    const additionalNotes = cleanText(req.body?.additional_notes, 600);

    if (!Number.isInteger(lecturerId) || lecturerId <= 0) {
      res.status(400).json({ error: 'Silakan pilih dosen/guru terlebih dahulu.' });
      return;
    }
    if (topic.length < 5) {
      res.status(400).json({ error: 'Topik bimbingan minimal 5 karakter.' });
      return;
    }
    if (!isValidDateStr(consultationDate)) {
      res.status(400).json({ error: 'Tanggal konsultasi tidak valid.' });
      return;
    }
    if (!isValidTimeStr(startTime) || !isValidTimeStr(endTime)) {
      res.status(400).json({ error: 'Jam konsultasi tidak valid.' });
      return;
    }

    const lecturer = db
      .prepare(`SELECT id, full_name FROM users WHERE id = ? AND role = 'dosen' AND is_active = 1`)
      .get(lecturerId) as { id: number; full_name: string } | undefined;

    if (!lecturer) {
      res.status(404).json({ error: 'Dosen/guru yang dipilih tidak tersedia.' });
      return;
    }

    const tx = db.transaction(() => {
      const slots = computeAvailableSlotsForDate(lecturerId, consultationDate);
      const matchedSlot = slots.find((s) => s.start_time === startTime && s.end_time === endTime);

      if (!matchedSlot) {
        return { error: 'Slot jam yang dipilih tidak termasuk jadwal ketersediaan dosen/guru.', status: 400 };
      }
      if (matchedSlot.status === 'booked') {
        return { error: 'Slot waktu tersebut sudah disetujui dan tidak dapat dipesan kembali.', status: 409 };
      }
      if (matchedSlot.status === 'past') {
        return { error: 'Slot waktu yang dipilih sudah berlalu berdasarkan waktu WIB.', status: 400 };
      }

      // Cegah pengajuan ganda dari mahasiswa yang sama pada tanggal & jam yang bertabrakan
      const studentConflict = db
        .prepare(`
          SELECT start_time, end_time FROM appointments
          WHERE student_id = ? AND consultation_date = ? AND status IN ('menunggu', 'disetujui')
        `)
        .all(student.id, consultationDate) as Array<{ start_time: string; end_time: string }>;

      if (studentConflict.some((c) => timesOverlap(startTime, endTime, c.start_time, c.end_time))) {
        return {
          error: 'Anda sudah memiliki jadwal bimbingan atau pengajuan aktif pada tanggal dan jam yang bertabrakan.',
          status: 409,
        };
      }

      // Cegah pengajuan di slot yang sudah dipesan atau sedang menunggu untuk dosen yang sama
      if (matchedSlot.status === 'pending') {
        return {
          error: 'Slot waktu ini sedang dalam antrean konfirmasi pengajuan lain. Silakan pilih slot jam lainnya.',
          status: 409,
        };
      }

      const nowISO = getNowWIBISO();
      const info = db
        .prepare(`
          INSERT INTO appointments (
            student_id, lecturer_id, topic, consultation_date, start_time, end_time,
            additional_notes, lecturer_notes, status, submitted_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, '', 'menunggu', ?, ?)
        `)
        .run(
          student.id,
          lecturerId,
          topic,
          consultationDate,
          startTime,
          endTime,
          additionalNotes,
          nowISO,
          nowISO
        );

      const apptId = Number(info.lastInsertRowid);
      const readableDate = formatIndonesianDate(consultationDate);

      createNotification(
        student.id,
        apptId,
        'pengajuan_dikirim',
        'Pengajuan Bimbingan Terkirim',
        `Pengajuan bimbingan "${topic}" kepada ${lecturer.full_name} pada ${readableDate} pukul ${startTime}–${endTime} WIB berhasil dikirim dan menunggu konfirmasi.`
      );

      createNotification(
        lecturerId,
        apptId,
        'pengajuan_dikirim',
        'Permintaan Bimbingan Baru',
        `${student.full_name} (${student.identifier || 'Mahasiswa/Siswa'}) mengajukan konsultasi "${topic}" pada ${readableDate} pukul ${startTime}–${endTime} WIB.`
      );

      logActivity(
        student.id,
        student.full_name,
        student.role,
        'Pengajuan Bimbingan',
        `Mengajukan jadwal #${apptId} kepada ${lecturer.full_name} (${consultationDate} ${startTime}–${endTime} WIB).`
      );

      const created = db
        .prepare(`${APPOINTMENT_SELECT_SQL} WHERE a.id = ?`)
        .get(apptId) as Appointment;

      return { appointment: created, status: 201 };
    });

    const result = tx();
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.status(201).json({ appointment: result.appointment });
  });

  // --- APPROVE / REJECT / COMPLETE APPOINTMENT (DOSEN / ADMIN) ---
  app.patch(
    '/api/appointments/:id/decision',
    requireAuth,
    requireRole('dosen', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.user!;
      const apptId = Number(req.params.id);
      const decision = req.body?.decision;
      const lecturerNotes = cleanText(req.body?.lecturer_notes, 600);

      if (!Number.isInteger(apptId) || apptId <= 0) {
        res.status(400).json({ error: 'ID jadwal tidak valid.' });
        return;
      }
      if (!['disetujui', 'ditolak', 'selesai'].includes(decision)) {
        res.status(400).json({ error: 'Keputusan tidak valid.' });
        return;
      }

      const tx = db.transaction(() => {
        const appt = db
          .prepare(`${APPOINTMENT_SELECT_SQL} WHERE a.id = ?`)
          .get(apptId) as Appointment | undefined;

        if (!appt) {
          return { error: 'Jadwal bimbingan tidak ditemukan.', status: 404 };
        }
        if (actor.role !== 'admin' && appt.lecturer_id !== actor.id) {
          return { error: 'Anda tidak berwenang memproses pengajuan milik dosen/guru lain.', status: 403 };
        }

        const nowISO = getNowWIBISO();
        const readableDate = formatIndonesianDate(appt.consultation_date);

        if (decision === 'disetujui') {
          if (appt.status !== 'menunggu') {
            return { error: 'Hanya pengajuan berstatus Menunggu Konfirmasi yang dapat disetujui.', status: 400 };
          }

          // Cegah jadwal ganda yang bertabrakan untuk dosen yang sama
          const approvedSameDay = db
            .prepare(`
              SELECT id, start_time, end_time FROM appointments
              WHERE lecturer_id = ? AND consultation_date = ? AND status = 'disetujui' AND id != ?
            `)
            .all(appt.lecturer_id, appt.consultation_date, appt.id) as Array<{
            id: number;
            start_time: string;
            end_time: string;
          }>;

          if (
            approvedSameDay.some((other) =>
              timesOverlap(appt.start_time, appt.end_time, other.start_time, other.end_time)
            )
          ) {
            return {
              error: 'Slot waktu ini bertabrakan dengan jadwal yang sudah disetujui sebelumnya.',
              status: 409,
            };
          }

          db.prepare(`
            UPDATE appointments
            SET status = 'disetujui', lecturer_notes = ?, updated_at = ?
            WHERE id = ?
          `).run(lecturerNotes || appt.lecturer_notes, nowISO, appt.id);

          createNotification(
            appt.student_id,
            appt.id,
            'jadwal_disetujui',
            'Jadwal Bimbingan Disetujui',
            `${appt.lecturer_name} menyetujui jadwal "${appt.topic}" pada ${readableDate} pukul ${appt.start_time}–${appt.end_time} WIB.${lecturerNotes ? ` Catatan: ${lecturerNotes}` : ''}`
          );

          // Otomatis tolak pengajuan menunggu lain yang bertabrakan dengan slot yang baru disetujui
          const otherPending = db
            .prepare(`
              SELECT id, student_id, topic, start_time, end_time FROM appointments
              WHERE lecturer_id = ? AND consultation_date = ? AND status = 'menunggu' AND id != ?
            `)
            .all(appt.lecturer_id, appt.consultation_date, appt.id) as Array<{
            id: number;
            student_id: number;
            topic: string;
            start_time: string;
            end_time: string;
          }>;

          for (const conflict of otherPending) {
            if (timesOverlap(appt.start_time, appt.end_time, conflict.start_time, conflict.end_time)) {
              const autoReason = 'Slot waktu yang diajukan telah disetujui untuk jadwal konsultasi lain.';
              db.prepare(`
                UPDATE appointments
                SET status = 'ditolak', lecturer_notes = ?, updated_at = ?
                WHERE id = ?
              `).run(autoReason, nowISO, conflict.id);
              createNotification(
                conflict.student_id,
                conflict.id,
                'jadwal_ditolak',
                'Jadwal Bimbingan Tidak Tersedia',
                `Pengajuan "${conflict.topic}" pada ${readableDate} pukul ${conflict.start_time}–${conflict.end_time} WIB tidak dapat disetujui karena slot telah terisi.`
              );
            }
          }

          logActivity(
            actor.id,
            actor.full_name,
            actor.role,
            'Persetujuan Jadwal',
            `Menyetujui bimbingan #${appt.id} untuk ${appt.student_name} (${appt.consultation_date} ${appt.start_time}–${appt.end_time} WIB).`
          );
        } else if (decision === 'ditolak') {
          if (appt.status !== 'menunggu') {
            return { error: 'Hanya pengajuan berstatus Menunggu Konfirmasi yang dapat ditolak.', status: 400 };
          }
          db.prepare(`
            UPDATE appointments
            SET status = 'ditolak', lecturer_notes = ?, updated_at = ?
            WHERE id = ?
          `).run(lecturerNotes || 'Pengajuan belum dapat disetujui pada waktu tersebut.', nowISO, appt.id);

          createNotification(
            appt.student_id,
            appt.id,
            'jadwal_ditolak',
            'Pengajuan Bimbingan Ditolak',
            `${appt.lecturer_name} menolak pengajuan "${appt.topic}" pada ${readableDate} pukul ${appt.start_time}–${appt.end_time} WIB.${lecturerNotes ? ` Alasan: ${lecturerNotes}` : ''}`
          );

          logActivity(
            actor.id,
            actor.full_name,
            actor.role,
            'Penolakan Jadwal',
            `Menolak bimbingan #${appt.id} dari ${appt.student_name}.`
          );
        } else if (decision === 'selesai') {
          if (appt.status !== 'disetujui') {
            return { error: 'Hanya jadwal yang telah disetujui yang dapat ditandai selesai.', status: 400 };
          }
          db.prepare(`
            UPDATE appointments
            SET status = 'selesai', lecturer_notes = ?, updated_at = ?
            WHERE id = ?
          `).run(lecturerNotes || appt.lecturer_notes, nowISO, appt.id);

          createNotification(
            appt.student_id,
            appt.id,
            'jadwal_selesai',
            'Sesi Bimbingan Selesai',
            `Sesi bimbingan "${appt.topic}" bersama ${appt.lecturer_name} telah selesai dan tercatat di riwayat konsultasi.${lecturerNotes ? ` Catatan: ${lecturerNotes}` : ''}`
          );

          logActivity(
            actor.id,
            actor.full_name,
            actor.role,
            'Penyelesaian Bimbingan',
            `Menandai jadwal #${appt.id} bersama ${appt.student_name} telah selesai.`
          );
        }

        const updated = db
          .prepare(`${APPOINTMENT_SELECT_SQL} WHERE a.id = ?`)
          .get(appt.id) as Appointment;

        return { appointment: updated, status: 200 };
      });

      const result = tx();
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ appointment: result.appointment });
    }
  );

  // --- UPDATE LECTURER NOTES ---
  app.patch(
    '/api/appointments/:id/notes',
    requireAuth,
    requireRole('dosen', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.user!;
      const apptId = Number(req.params.id);
      const lecturerNotes = cleanText(req.body?.lecturer_notes, 600);

      if (!Number.isInteger(apptId) || apptId <= 0) {
        res.status(400).json({ error: 'ID jadwal tidak valid.' });
        return;
      }
      if (!lecturerNotes) {
        res.status(400).json({ error: 'Catatan bimbingan tidak boleh kosong.' });
        return;
      }

      const appt = db
        .prepare(`${APPOINTMENT_SELECT_SQL} WHERE a.id = ?`)
        .get(apptId) as Appointment | undefined;

      if (!appt) {
        res.status(404).json({ error: 'Jadwal bimbingan tidak ditemukan.' });
        return;
      }
      if (actor.role !== 'admin' && appt.lecturer_id !== actor.id) {
        res.status(403).json({ error: 'Anda tidak berwenang menambahkan catatan pada jadwal ini.' });
        return;
      }

      db.prepare(`UPDATE appointments SET lecturer_notes = ?, updated_at = ? WHERE id = ?`).run(
        lecturerNotes,
        getNowWIBISO(),
        appt.id
      );

      createNotification(
        appt.student_id,
        appt.id,
        'catatan_baru',
        'Catatan Baru dari Dosen/Guru',
        `${appt.lecturer_name} menambahkan catatan untuk bimbingan "${appt.topic}": "${lecturerNotes}"`
      );

      logActivity(
        actor.id,
        actor.full_name,
        actor.role,
        'Catatan Bimbingan',
        `Memberikan catatan pada jadwal #${appt.id} (${appt.student_name}).`
      );

      const updated = db
        .prepare(`${APPOINTMENT_SELECT_SQL} WHERE a.id = ?`)
        .get(appt.id) as Appointment;

      res.json({ appointment: updated });
    }
  );

  // --- CANCEL APPOINTMENT ---
  app.patch('/api/appointments/:id/cancel', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.user!;
    const apptId = Number(req.params.id);
    const reason = cleanText(req.body?.reason, 300);

    if (!Number.isInteger(apptId) || apptId <= 0) {
      res.status(400).json({ error: 'ID jadwal tidak valid.' });
      return;
    }

    const appt = db
      .prepare(`${APPOINTMENT_SELECT_SQL} WHERE a.id = ?`)
      .get(apptId) as Appointment | undefined;

    if (!appt) {
      res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
      return;
    }

    const isOwner =
      actor.role === 'admin' ||
      (actor.role === 'mahasiswa' && appt.student_id === actor.id) ||
      (actor.role === 'dosen' && appt.lecturer_id === actor.id);

    if (!isOwner) {
      res.status(403).json({ error: 'Anda tidak memiliki izin membatalkan jadwal ini.' });
      return;
    }

    if (!['menunggu', 'disetujui'].includes(appt.status)) {
      res.status(400).json({ error: 'Jadwal dengan status ini tidak dapat dibatalkan.' });
      return;
    }

    const nowISO = getNowWIBISO();
    const cancelNote = reason
      ? `Dibatalkan oleh ${actor.full_name}: ${reason}`
      : `Dibatalkan oleh ${actor.full_name}.`;

    db.prepare(`
      UPDATE appointments
      SET status = 'dibatalkan', lecturer_notes = ?, updated_at = ?
      WHERE id = ?
    `).run(cancelNote, nowISO, appt.id);

    const readableDate = formatIndonesianDate(appt.consultation_date);

    createNotification(
      appt.student_id,
      appt.id,
      'jadwal_dibatalkan',
      'Jadwal Bimbingan Dibatalkan',
      `Jadwal "${appt.topic}" pada ${readableDate} pukul ${appt.start_time}–${appt.end_time} WIB telah dibatalkan. ${reason ? `Keterangan: ${reason}` : ''}`
    );

    if (appt.lecturer_id !== actor.id) {
      createNotification(
        appt.lecturer_id,
        appt.id,
        'jadwal_dibatalkan',
        'Jadwal Bimbingan Dibatalkan',
        `Jadwal "${appt.topic}" bersama ${appt.student_name} pada ${readableDate} pukul ${appt.start_time}–${appt.end_time} WIB dibatalkan. Slot waktu kini tersedia kembali.`
      );
    }

    logActivity(
      actor.id,
      actor.full_name,
      actor.role,
      'Pembatalan Jadwal',
      `Membatalkan jadwal #${appt.id} (${appt.consultation_date} ${appt.start_time}–${appt.end_time} WIB).`
    );

    const updated = db
      .prepare(`${APPOINTMENT_SELECT_SQL} WHERE a.id = ?`)
      .get(appt.id) as Appointment;

    res.json({ appointment: updated });
  });

  // --- NOTIFICATIONS ---
  app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const notifications = db
      .prepare(`
        SELECT * FROM notifications
        WHERE user_id = ?
        ORDER BY id DESC
        LIMIT 80
      `)
      .all(user.id);

    const unreadCount = (
      db
        .prepare(`SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0`)
        .get(user.id) as { cnt: number }
    ).cnt;

    res.json({ notifications, unreadCount });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const notifId = Number(req.params.id);
    if (!Number.isInteger(notifId) || notifId <= 0) {
      res.status(400).json({ error: 'ID notifikasi tidak valid.' });
      return;
    }

    db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(
      notifId,
      user.id
    );
    res.json({ ok: true });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(user.id);
    res.json({ ok: true });
  });

  // --- ADMIN: USER MANAGEMENT & ACTIVITY LOGS ---
  app.get('/api/admin/users', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
    const roleFilter = cleanText(req.query.role, 20);
    let rows: Record<string, unknown>[];

    if (roleFilter && ['mahasiswa', 'dosen', 'admin'].includes(roleFilter)) {
      rows = db
        .prepare(`SELECT * FROM users WHERE role = ? ORDER BY created_at DESC, id DESC`)
        .all(roleFilter) as Record<string, unknown>[];
    } else {
      rows = db
        .prepare(`SELECT * FROM users ORDER BY role ASC, created_at DESC, id DESC`)
        .all() as Record<string, unknown>[];
    }

    res.json({ users: rows.map(serializeUser) });
  });

  app.post('/api/admin/users', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
    const admin = req.user!;
    const full_name = cleanText(req.body?.full_name, 120);
    const email = cleanText(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = req.body?.role;
    const identifier = cleanText(req.body?.identifier, 60);
    const department_or_field = cleanText(req.body?.department_or_field, 140);
    const room_or_location = cleanText(req.body?.room_or_location, 140);

    if (!['mahasiswa', 'dosen', 'admin'].includes(role)) {
      res.status(400).json({ error: 'Peran pengguna tidak valid.' });
      return;
    }
    if (full_name.length < 3) {
      res.status(400).json({ error: 'Nama lengkap minimal 3 karakter.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
    if (existing) {
      res.status(409).json({ error: 'Email sudah digunakan oleh akun lain.' });
      return;
    }

    const nowISO = getNowWIBISO();
    const passwordHash = hashPassword(password);

    const tx = db.transaction(() => {
      const info = db
        .prepare(`
          INSERT INTO users (full_name, email, password_hash, role, identifier, department_or_field, room_or_location, is_active, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
        `)
        .run(
          full_name,
          email,
          passwordHash,
          role,
          identifier,
          department_or_field,
          room_or_location,
          nowISO
        );

      const newUserId = Number(info.lastInsertRowid);
      if (role === 'dosen') {
        const insertSlot = db.prepare(`
          INSERT INTO availability_slots (lecturer_id, day_of_week, start_time, end_time, slot_duration_minutes, is_active, created_at)
          VALUES (?, ?, ?, ?, 60, 1, ?)
        `);
        insertSlot.run(newUserId, 1, '09:00', '12:00', nowISO);
        insertSlot.run(newUserId, 3, '09:00', '12:00', nowISO);
      }

      logActivity(
        admin.id,
        admin.full_name,
        admin.role,
        'Tambah Pengguna',
        `Menambahkan akun ${role} baru: ${full_name} (${email}).`
      );

      return db.prepare(`SELECT * FROM users WHERE id = ?`).get(newUserId) as Record<string, unknown>;
    });

    const created = tx();
    res.status(201).json({ user: serializeUser(created) });
  });

  app.patch('/api/admin/users/:id', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
    const admin = req.user!;
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ error: 'ID pengguna tidak valid.' });
      return;
    }

    const existing = db.prepare(`SELECT * FROM users WHERE id = ?`).get(targetId) as
      | Record<string, unknown>
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    const full_name =
      req.body?.full_name !== undefined ? cleanText(req.body.full_name, 120) : String(existing.full_name);
    const identifier =
      req.body?.identifier !== undefined ? cleanText(req.body.identifier, 60) : String(existing.identifier);
    const department_or_field =
      req.body?.department_or_field !== undefined
        ? cleanText(req.body.department_or_field, 140)
        : String(existing.department_or_field);
    const room_or_location =
      req.body?.room_or_location !== undefined
        ? cleanText(req.body.room_or_location, 140)
        : String(existing.room_or_location);
    const is_active =
      typeof req.body?.is_active === 'boolean'
        ? req.body.is_active
          ? 1
          : 0
        : Number(existing.is_active);
    const newPassword = typeof req.body?.new_password === 'string' ? req.body.new_password : '';

    if (targetId === admin.id && is_active === 0) {
      res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun administrator Anda sendiri.' });
      return;
    }
    if (full_name.length < 3) {
      res.status(400).json({ error: 'Nama lengkap minimal 3 karakter.' });
      return;
    }
    if (newPassword && newPassword.length < 6) {
      res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
      return;
    }

    if (newPassword) {
      db.prepare(`
        UPDATE users
        SET full_name = ?, identifier = ?, department_or_field = ?, room_or_location = ?, is_active = ?, password_hash = ?
        WHERE id = ?
      `).run(full_name, identifier, department_or_field, room_or_location, is_active, hashPassword(newPassword), targetId);
    } else {
      db.prepare(`
        UPDATE users
        SET full_name = ?, identifier = ?, department_or_field = ?, room_or_location = ?, is_active = ?
        WHERE id = ?
      `).run(full_name, identifier, department_or_field, room_or_location, is_active, targetId);
    }

    if (is_active === 0) {
      db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(targetId);
    }

    logActivity(
      admin.id,
      admin.full_name,
      admin.role,
      'Perbarui Pengguna',
      `Memperbarui data akun ${full_name} (${String(existing.email)})${newPassword ? ' termasuk pengaturan kata sandi' : ''}.`
    );

    const updated = db.prepare(`SELECT * FROM users WHERE id = ?`).get(targetId) as Record<string, unknown>;
    res.json({ user: serializeUser(updated) });
  });

  app.delete('/api/admin/users/:id', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
    const admin = req.user!;
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ error: 'ID pengguna tidak valid.' });
      return;
    }
    if (targetId === admin.id) {
      res.status(400).json({ error: 'Anda tidak dapat menghapus akun Anda sendiri.' });
      return;
    }

    const existing = db.prepare(`SELECT * FROM users WHERE id = ?`).get(targetId) as
      | Record<string, unknown>
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    db.prepare(`DELETE FROM users WHERE id = ?`).run(targetId);
    logActivity(
      admin.id,
      admin.full_name,
      admin.role,
      'Hapus Pengguna',
      `Menghapus akun ${String(existing.full_name)} (${String(existing.email)}).`
    );
    res.json({ ok: true });
  });

  app.get(
    '/api/admin/activity-logs',
    requireAuth,
    requireRole('admin'),
    (_req: AuthenticatedRequest, res) => {
      const logs = db
        .prepare(`SELECT * FROM activity_logs ORDER BY id DESC LIMIT 100`)
        .all();
      res.json({ logs });
    }
  );

  // --- VITE / STATIC SERVING ---
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BIMBINGAN-KU server berjalan di http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server BIMBINGAN-KU:', err);
  process.exit(1);
});
