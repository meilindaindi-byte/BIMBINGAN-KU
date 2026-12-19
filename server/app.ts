import express, { type NextFunction, type Request, type Response } from 'express';
import {
  createNotification,
  DatabaseConfigError,
  type DbExecutor,
  ensureDatabaseInitialized,
  getDatabaseConfigError,
  isDatabaseConfigured,
  logActivity,
  query,
  withTransaction,
} from './db.ts';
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
} from './security.ts';
import {
  formatIndonesianDate,
  getCurrentWIBMinutes,
  getDayOfWeekFromDate,
  getNowWIBISO,
  getTodayWIBDate,
  minutesToTime,
  timesOverlap,
  timeToMinutes,
} from './time.ts';
import type {
  Appointment,
  AvailabilitySlot,
  TimeSlotOption,
  User,
  UserRole,
} from '../src/types.ts';

interface AuthenticatedRequest extends Request {
  user?: User;
  tokenHash?: string;
  authViaCookie?: boolean;
}

const SESSION_COOKIE_NAME = 'bimbingan_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam
const SESSION_TTL_SECONDS = Math.floor(SESSION_TTL_MS / 1000);

const DAY_NAMES_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function asyncHandler(
  fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawVal = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function isSecureContext(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (proto === 'https') return true;
  if (req.secure) return true;
  if (process.env.VERCEL === '1') return true;
  if (process.env.NODE_ENV === 'production') return true;
  return false;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = isSecureContext(req);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (secure) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const secure = isSecureContext(req);
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (secure) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function extractSessionToken(req: Request): { token: string; viaCookie: boolean } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = (cookies[SESSION_COOKIE_NAME] || '').trim();
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }
  return null;
}

function isTrustedCsrfRequest(req: Request): boolean {
  const xRequestedWith = String(req.headers['x-requested-with'] || '');
  if (xRequestedWith.toLowerCase() === 'xmlhttprequest') {
    return true;
  }

  const origin = req.headers.origin;
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const forwardedHost = String(req.headers['x-forwarded-host'] || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      const host = String(req.headers.host || '').trim().toLowerCase();
      if (originHost && (originHost === forwardedHost || originHost === host)) {
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  return false;
}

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

function serializeAvailabilitySlot(row: Record<string, unknown>): AvailabilitySlot {
  return {
    id: Number(row.id),
    lecturer_id: Number(row.lecturer_id),
    day_of_week: Number(row.day_of_week),
    start_time: String(row.start_time),
    end_time: String(row.end_time),
    slot_duration_minutes: Number(row.slot_duration_minutes ?? 60),
    is_active: Number(row.is_active ?? 1),
    created_at: String(row.created_at),
  };
}

function serializeAppointment(row: Record<string, unknown>): Appointment {
  return {
    id: Number(row.id),
    student_id: Number(row.student_id),
    lecturer_id: Number(row.lecturer_id),
    student_name: String(row.student_name ?? ''),
    student_identifier: String(row.student_identifier ?? ''),
    student_department: String(row.student_department ?? ''),
    student_email: String(row.student_email ?? ''),
    lecturer_name: String(row.lecturer_name ?? ''),
    lecturer_identifier: String(row.lecturer_identifier ?? ''),
    lecturer_field: String(row.lecturer_field ?? ''),
    lecturer_room: String(row.lecturer_room ?? ''),
    topic: String(row.topic ?? ''),
    consultation_date: String(row.consultation_date ?? ''),
    start_time: String(row.start_time ?? ''),
    end_time: String(row.end_time ?? ''),
    additional_notes: String(row.additional_notes ?? ''),
    lecturer_notes: String(row.lecturer_notes ?? ''),
    status: row.status as Appointment['status'],
    submitted_at: String(row.submitted_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  };
}

async function createSession(userId: number): Promise<string> {
  const token = generateSessionToken();
  const tokenHash = hashToken(token);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  await query(
    `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
     VALUES ($1, $2, $3, $4)`,
    [tokenHash, userId, expiresAt, getNowWIBISO()]
  );
  return token;
}

async function cleanupExpiredSessions(): Promise<void> {
  await query(`DELETE FROM sessions WHERE expires_at < $1`, [Date.now()]);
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

async function hasDatabaseAdmin(): Promise<boolean> {
  const res = await query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM users WHERE role = 'admin' AND password_hash != ''`
  );
  return Number(res.rows[0]?.cnt ?? 0) > 0;
}

async function computeAvailableSlotsForDate(
  lecturerId: number,
  dateStr: string,
  executor?: DbExecutor
): Promise<TimeSlotOption[]> {
  const exec = executor ?? { query };
  const dow = getDayOfWeekFromDate(dateStr);

  const rulesRes = await exec.query(
    `SELECT * FROM availability_slots
     WHERE lecturer_id = $1 AND day_of_week = $2 AND is_active = 1
     ORDER BY start_time ASC`,
    [lecturerId, dow]
  );

  const rules = rulesRes.rows.map(serializeAvailabilitySlot);
  if (rules.length === 0) {
    return [];
  }

  const apptRes = await exec.query<{
    start_time: string;
    end_time: string;
    status: 'disetujui' | 'menunggu';
  }>(
    `SELECT start_time, end_time, status
     FROM appointments
     WHERE lecturer_id = $1 AND consultation_date = $2 AND status IN ('disetujui', 'menunggu')`,
    [lecturerId, dateStr]
  );
  const existingAppointments = apptRes.rows;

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

const requireAuth = asyncHandler(async (req, res, next) => {
  const extracted = extractSessionToken(req);
  if (!extracted) {
    res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan login terlebih dahulu.' });
    return;
  }

  const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
  if (extracted.viaCookie && isMutating && !isTrustedCsrfRequest(req)) {
    res.status(403).json({ error: 'Permintaan lintas sumber tidak diizinkan.' });
    return;
  }

  const tokenHash = hashToken(extracted.token);
  const result = await query(
    `SELECT u.*, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1`,
    [tokenHash]
  );

  const row = result.rows[0] as (Record<string, unknown> & { expires_at: string | number }) | undefined;
  if (!row || Number(row.expires_at) < Date.now()) {
    if (row) {
      await query(`DELETE FROM sessions WHERE token_hash = $1`, [tokenHash]);
    }
    if (extracted.viaCookie) {
      clearSessionCookie(req, res);
    }
    res.status(401).json({ error: 'Sesi telah berakhir. Silakan login kembali.' });
    return;
  }

  if (Number(row.is_active) !== 1) {
    if (extracted.viaCookie) {
      clearSessionCookie(req, res);
    }
    res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan oleh administrator.' });
    return;
  }

  req.user = serializeUser(row);
  req.tokenHash = tokenHash;
  req.authViaCookie = extracted.viaCookie;
  next();
});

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

function getPgErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    return String((err as { code?: unknown }).code ?? '');
  }
  return '';
}

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // --- HEALTH (tidak mewajibkan DB agar diagnosa deployment selalu jelas) ---
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      databaseConfigured: isDatabaseConfigured(),
      databaseEngine: 'postgresql-supabase',
      timezone: 'Asia/Jakarta',
      nowWIB: getNowWIBISO(),
    });
  });

  // --- Middleware Inisialisasi Database untuk semua route /api/* lainnya ---
  app.use('/api', (req, res, next) => {
    if (req.path === '/health') {
      next();
      return;
    }
    if (!isDatabaseConfigured()) {
      res.status(503).json({ error: getDatabaseConfigError() });
      return;
    }
    ensureDatabaseInitialized()
      .then(() => next())
      .catch((err) => {
        console.error('Database initialization error:', err instanceof Error ? err.message : err);
        res.status(503).json({
          error:
            err instanceof DatabaseConfigError
              ? err.message
              : 'Gagal terhubung ke database Supabase PostgreSQL. Periksa DATABASE_URL pada environment server.',
        });
      });
  });

  // --- PUBLIC AUTH STATUS ---
  app.get(
    '/api/auth/status',
    asyncHandler(async (_req, res) => {
      const envAdmin = getEnvAdminConfig();
      const [dbAdminExists, lecRes, stuRes, appRes] = await Promise.all([
        hasDatabaseAdmin(),
        query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM users WHERE role = 'dosen' AND is_active = 1`
        ),
        query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM users WHERE role = 'mahasiswa' AND is_active = 1`
        ),
        query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM appointments WHERE status IN ('disetujui', 'selesai')`
        ),
      ]);

      res.json({
        adminConfigured: envAdmin.active || dbAdminExists,
        envAdminActive: envAdmin.active,
        summary: {
          lecturersCount: Number(lecRes.rows[0]?.cnt ?? 0),
          studentsCount: Number(stuRes.rows[0]?.cnt ?? 0),
          approvedCount: Number(appRes.rows[0]?.cnt ?? 0),
        },
      });
    })
  );

  // --- FIRST-RUN ADMIN SETUP (ONE-TIME ATOMIC BOOTSTRAP) ---
  app.post(
    '/api/auth/setup-admin',
    asyncHandler(async (req, res) => {
      const envAdmin = getEnvAdminConfig();
      if (envAdmin.active || (await hasDatabaseAdmin())) {
        res.status(403).json({
          error: 'Akun administrator sudah aktif. Gunakan halaman login standar.',
        });
        return;
      }

      const full_name = cleanText(req.body?.full_name, 120);
      const email = cleanText(req.body?.email, 160).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (full_name.length < 2) {
        res.status(400).json({ error: 'Nama administrator minimal 2 karakter.' });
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

      const existingEmail = await query(`SELECT id FROM users WHERE LOWER(email) = LOWER($1)`, [email]);
      if (existingEmail.rows.length > 0) {
        res.status(409).json({ error: 'Email tersebut sudah terdaftar.' });
        return;
      }

      const created = await withTransaction(async (client) => {
        // Kunci transaksi agar tidak ada race condition bootstrap ganda
        await client.query(`LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE`);
        const check = await client.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM users WHERE role = 'admin' AND password_hash != ''`
        );
        if (Number(check.rows[0]?.cnt ?? 0) > 0) {
          return null;
        }

        const nowISO = getNowWIBISO();
        const passwordHash = hashPassword(password);
        const info = await client.query(
          `INSERT INTO users (full_name, email, password_hash, role, identifier, department_or_field, room_or_location, is_active, created_at)
           VALUES ($1, $2, $3, 'admin', 'ADMIN-001', 'Administrasi Akademik', 'Pusat Layanan Akademik', 1, $4)
           RETURNING *`,
          [full_name, email, passwordHash, nowISO]
        );
        const row = info.rows[0] as Record<string, unknown>;
        await logActivity(
          Number(row.id),
          full_name,
          'admin',
          'Aktivasi Administrator',
          `Akun administrator utama (${email}) berhasil diaktifkan.`,
          client
        );
        return row;
      });

      if (!created) {
        res.status(403).json({ error: 'Akun administrator sudah dikonfigurasi.' });
        return;
      }

      const user = serializeUser(created);
      const token = await createSession(user.id);
      setSessionCookie(req, res, token);
      res.status(201).json({ token, user });
    })
  );

  // --- REGISTER (MAHASISWA / DOSEN) ---
  app.post(
    '/api/auth/register',
    asyncHandler(async (req, res) => {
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

      const existing = await query(`SELECT id FROM users WHERE LOWER(email) = LOWER($1)`, [email]);
      if (existing.rows.length > 0) {
        res.status(409).json({
          error: 'Email sudah terdaftar di sistem. Silakan gunakan tab Login untuk masuk.',
        });
        return;
      }

      const nowISO = getNowWIBISO();
      const passwordHash = hashPassword(password);

      let createdRow: Record<string, unknown>;
      try {
        createdRow = await withTransaction(async (client) => {
          const info = await client.query(
            `INSERT INTO users (full_name, email, password_hash, role, identifier, department_or_field, room_or_location, is_active, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, 1, $8)
             RETURNING *`,
            [
              full_name,
              email,
              passwordHash,
              role,
              identifier,
              department_or_field,
              role === 'dosen' ? room_or_location || 'Ruang Konsultasi Akademik' : '',
              nowISO,
            ]
          );

          const row = info.rows[0] as Record<string, unknown>;
          const userId = Number(row.id);

          if (role === 'dosen') {
            for (const [dow, start, end] of [
              [1, '09:00', '12:00'],
              [3, '09:00', '12:00'],
              [5, '13:00', '15:00'],
            ] as const) {
              await client.query(
                `INSERT INTO availability_slots (lecturer_id, day_of_week, start_time, end_time, slot_duration_minutes, is_active, created_at)
                 VALUES ($1, $2, $3, $4, 60, 1, $5)`,
                [userId, dow, start, end, nowISO]
              );
            }
          }

          await logActivity(
            userId,
            full_name,
            role,
            'Registrasi Akun',
            `Pengguna baru mendaftar sebagai ${role === 'mahasiswa' ? 'Mahasiswa/Siswa' : 'Dosen/Guru'} (${email}).`,
            client
          );

          return row;
        });
      } catch (err) {
        if (getPgErrorCode(err) === '23505') {
          res.status(409).json({
            error: 'Email sudah terdaftar di sistem. Silakan gunakan tab Login untuk masuk.',
          });
          return;
        }
        throw err;
      }

      const user = serializeUser(createdRow);
      const token = await createSession(user.id);
      setSessionCookie(req, res, token);
      res.status(201).json({ token, user });
    })
  );

  // --- LOGIN ---
  app.post(
    '/api/auth/login',
    asyncHandler(async (req, res) => {
      await cleanupExpiredSessions();

      const email = cleanText(req.body?.email, 160).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!isValidEmail(email) || !password) {
        res.status(400).json({ error: 'Email dan password wajib diisi.' });
        return;
      }

      // Override admin opsional melalui Environment Variables server (ADMIN_EMAIL + ADMIN_PASSCODE)
      const envAdmin = getEnvAdminConfig();
      if (envAdmin.active && email === envAdmin.email && constantTimeEqual(password, envAdmin.passcode)) {
        const existingAdmin = await query(
          `SELECT * FROM users WHERE LOWER(email) = LOWER($1) AND role = 'admin'`,
          [email]
        );
        let adminRow = existingAdmin.rows[0] as Record<string, unknown> | undefined;
        if (!adminRow) {
          const nowISO = getNowWIBISO();
          const inserted = await query(
            `INSERT INTO users (full_name, email, password_hash, role, identifier, department_or_field, room_or_location, is_active, created_at)
             VALUES ('Administrator Akademik', $1, $2, 'admin', 'ADMIN-ENV', 'Administrasi Akademik', 'Pusat Layanan Akademik', 1, $3)
             RETURNING *`,
            [email, hashPassword(password), nowISO]
          );
          adminRow = inserted.rows[0] as Record<string, unknown>;
        }
        const user = serializeUser(adminRow);
        const token = await createSession(user.id);
        setSessionCookie(req, res, token);
        await logActivity(user.id, user.full_name, user.role, 'Login Sistem', 'Masuk ke panel administrator.');
        res.json({ token, user });
        return;
      }

      const userRes = await query(`SELECT * FROM users WHERE LOWER(email) = LOWER($1)`, [email]);
      const userRow = userRes.rows[0] as Record<string, unknown> | undefined;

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
      const token = await createSession(user.id);
      setSessionCookie(req, res, token);
      await logActivity(user.id, user.full_name, user.role, 'Login Sistem', `Berhasil masuk sebagai ${user.role}.`);
      res.json({ token, user });
    })
  );

  // --- LOGOUT & CURRENT USER ---
  app.post(
    '/api/auth/logout',
    asyncHandler(async (req, res) => {
      const extracted = extractSessionToken(req);
      if (extracted) {
        const tokenHash = hashToken(extracted.token);
        await query(`DELETE FROM sessions WHERE token_hash = $1`, [tokenHash]);
      }
      clearSessionCookie(req, res);
      res.json({ ok: true });
    })
  );

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  // --- DASHBOARD SUMMARY ---
  app.get(
    '/api/dashboard/summary',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const todayWIB = getTodayWIBDate();
      const nowTimeStr = minutesToTime(getCurrentWIBMinutes());

      if (user.role === 'mahasiswa') {
        const [countsRes, nextRes] = await Promise.all([
          query(
            `SELECT
               COUNT(*)::int AS "totalAppointments",
               COALESCE(SUM(CASE WHEN status = 'menunggu' THEN 1 ELSE 0 END), 0)::int AS "pendingAppointments",
               COALESCE(SUM(CASE WHEN status = 'disetujui' THEN 1 ELSE 0 END), 0)::int AS "approvedAppointments",
               COALESCE(SUM(CASE WHEN status = 'selesai' THEN 1 ELSE 0 END), 0)::int AS "completedAppointments",
               COALESCE(SUM(CASE WHEN status IN ('ditolak', 'dibatalkan') THEN 1 ELSE 0 END), 0)::int AS "rejectedOrCancelled"
             FROM appointments
             WHERE student_id = $1`,
            [user.id]
          ),
          query(
            `${APPOINTMENT_SELECT_SQL}
             WHERE a.student_id = $1
               AND a.status = 'disetujui'
               AND (a.consultation_date > $2 OR (a.consultation_date = $2 AND a.end_time >= $3))
             ORDER BY a.consultation_date ASC, a.start_time ASC
             LIMIT 1`,
            [user.id, todayWIB, nowTimeStr]
          ),
        ]);

        const counts = countsRes.rows[0] ?? {};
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
          nextAppointment: nextRes.rows[0] ? serializeAppointment(nextRes.rows[0]) : null,
        });
        return;
      }

      if (user.role === 'dosen') {
        const [countsRes, nextRes] = await Promise.all([
          query(
            `SELECT
               COUNT(*)::int AS "totalAppointments",
               COALESCE(SUM(CASE WHEN status = 'menunggu' THEN 1 ELSE 0 END), 0)::int AS "pendingAppointments",
               COALESCE(SUM(CASE WHEN status = 'disetujui' THEN 1 ELSE 0 END), 0)::int AS "approvedAppointments",
               COALESCE(SUM(CASE WHEN status = 'selesai' THEN 1 ELSE 0 END), 0)::int AS "completedAppointments",
               COALESCE(SUM(CASE WHEN status IN ('ditolak', 'dibatalkan') THEN 1 ELSE 0 END), 0)::int AS "rejectedOrCancelled",
               COALESCE(SUM(CASE WHEN status = 'disetujui' AND consultation_date = $1 THEN 1 ELSE 0 END), 0)::int AS "todayAppointments"
             FROM appointments
             WHERE lecturer_id = $2`,
            [todayWIB, user.id]
          ),
          query(
            `${APPOINTMENT_SELECT_SQL}
             WHERE a.lecturer_id = $1
               AND a.status = 'disetujui'
               AND (a.consultation_date > $2 OR (a.consultation_date = $2 AND a.end_time >= $3))
             ORDER BY a.consultation_date ASC, a.start_time ASC
             LIMIT 1`,
            [user.id, todayWIB, nowTimeStr]
          ),
        ]);

        const counts = countsRes.rows[0] ?? {};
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
          nextAppointment: nextRes.rows[0] ? serializeAppointment(nextRes.rows[0]) : null,
        });
        return;
      }

      // Admin
      const [countsRes, stuRes, lecRes] = await Promise.all([
        query(
          `SELECT
             COUNT(*)::int AS "totalAppointments",
             COALESCE(SUM(CASE WHEN status = 'menunggu' THEN 1 ELSE 0 END), 0)::int AS "pendingAppointments",
             COALESCE(SUM(CASE WHEN status = 'disetujui' THEN 1 ELSE 0 END), 0)::int AS "approvedAppointments",
             COALESCE(SUM(CASE WHEN status = 'selesai' THEN 1 ELSE 0 END), 0)::int AS "completedAppointments",
             COALESCE(SUM(CASE WHEN status IN ('ditolak', 'dibatalkan') THEN 1 ELSE 0 END), 0)::int AS "rejectedOrCancelled",
             COALESCE(SUM(CASE WHEN status = 'disetujui' AND consultation_date = $1 THEN 1 ELSE 0 END), 0)::int AS "todayAppointments"
           FROM appointments`,
          [todayWIB]
        ),
        query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM users WHERE role = 'mahasiswa'`),
        query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM users WHERE role = 'dosen'`),
      ]);

      const counts = countsRes.rows[0] ?? {};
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
          totalStudents: Number(stuRes.rows[0]?.cnt ?? 0),
          totalLecturers: Number(lecRes.rows[0]?.cnt ?? 0),
        },
        nextAppointment: null,
      });
    })
  );

  // --- LECTURERS DIRECTORY & AVAILABLE SLOTS ---
  app.get(
    '/api/lecturers',
    requireAuth,
    asyncHandler(async (_req, res) => {
      const [lecturersRes, slotsRes] = await Promise.all([
        query(
          `SELECT * FROM users
           WHERE role = 'dosen' AND is_active = 1
           ORDER BY full_name ASC`
        ),
        query(
          `SELECT * FROM availability_slots
           WHERE is_active = 1
           ORDER BY day_of_week ASC, start_time ASC`
        ),
      ]);

      const allSlots = slotsRes.rows.map(serializeAvailabilitySlot);
      const result = lecturersRes.rows.map((l) => {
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
    })
  );

  app.get(
    '/api/lecturers/:id/available-slots',
    requireAuth,
    asyncHandler(async (req, res) => {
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

      const lecRes = await query(
        `SELECT id, full_name FROM users WHERE id = $1 AND role = 'dosen' AND is_active = 1`,
        [lecturerId]
      );
      if (lecRes.rows.length === 0) {
        res.status(404).json({ error: 'Dosen/guru tidak ditemukan.' });
        return;
      }

      const slots = await computeAvailableSlotsForDate(lecturerId, dateStr);
      res.json({
        lecturerId,
        date: dateStr,
        dayOfWeek: getDayOfWeekFromDate(dateStr),
        dayName: DAY_NAMES_ID[getDayOfWeekFromDate(dateStr)],
        todayWIB: getTodayWIBDate(),
        slots,
      });
    })
  );

  // --- AVAILABILITY MANAGEMENT (DOSEN / ADMIN) ---
  app.get(
    '/api/availability',
    requireAuth,
    requireRole('dosen', 'admin'),
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const targetLecturerId =
        user.role === 'admin' && req.query.lecturerId ? Number(req.query.lecturerId) : user.id;

      if (!Number.isInteger(targetLecturerId) || targetLecturerId <= 0) {
        res.status(400).json({ error: 'ID dosen/guru tidak valid.' });
        return;
      }

      const slotsRes = await query(
        `SELECT * FROM availability_slots
         WHERE lecturer_id = $1
         ORDER BY day_of_week ASC, start_time ASC`,
        [targetLecturerId]
      );

      res.json({ slots: slotsRes.rows.map(serializeAvailabilitySlot) });
    })
  );

  app.post(
    '/api/availability',
    requireAuth,
    requireRole('dosen', 'admin'),
    asyncHandler(async (req, res) => {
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

      const existingRes = await query(
        `SELECT * FROM availability_slots WHERE lecturer_id = $1 AND day_of_week = $2`,
        [lecturerId, dayOfWeek]
      );
      const existing = existingRes.rows.map(serializeAvailabilitySlot);

      if (existing.some((slot) => timesOverlap(startTime, endTime, slot.start_time, slot.end_time))) {
        res.status(409).json({
          error: `Rentang jam ${startTime}–${endTime} bertabrakan dengan jadwal ketersediaan lain pada hari ${DAY_NAMES_ID[dayOfWeek]}.`,
        });
        return;
      }

      const nowISO = getNowWIBISO();
      const inserted = await query(
        `INSERT INTO availability_slots (lecturer_id, day_of_week, start_time, end_time, slot_duration_minutes, is_active, created_at)
         VALUES ($1, $2, $3, $4, $5, 1, $6)
         RETURNING *`,
        [lecturerId, dayOfWeek, startTime, endTime, duration, nowISO]
      );

      await logActivity(
        user.id,
        user.full_name,
        user.role,
        'Pengaturan Ketersediaan',
        `Menambahkan jadwal ketersediaan hari ${DAY_NAMES_ID[dayOfWeek]} (${startTime}–${endTime} WIB, durasi ${duration} menit).`
      );

      res.status(201).json({ slot: serializeAvailabilitySlot(inserted.rows[0]) });
    })
  );

  app.patch(
    '/api/availability/:id',
    requireAuth,
    requireRole('dosen', 'admin'),
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const slotId = Number(req.params.id);
      if (!Number.isInteger(slotId) || slotId <= 0) {
        res.status(400).json({ error: 'ID ketersediaan tidak valid.' });
        return;
      }

      const existingRes = await query(`SELECT * FROM availability_slots WHERE id = $1`, [slotId]);
      if (existingRes.rows.length === 0) {
        res.status(404).json({ error: 'Jadwal ketersediaan tidak ditemukan.' });
        return;
      }

      const existing = serializeAvailabilitySlot(existingRes.rows[0]);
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

      const updated = await query(
        `UPDATE availability_slots SET is_active = $1 WHERE id = $2 RETURNING *`,
        [isActive, slotId]
      );
      res.json({ slot: serializeAvailabilitySlot(updated.rows[0]) });
    })
  );

  app.delete(
    '/api/availability/:id',
    requireAuth,
    requireRole('dosen', 'admin'),
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const slotId = Number(req.params.id);
      if (!Number.isInteger(slotId) || slotId <= 0) {
        res.status(400).json({ error: 'ID ketersediaan tidak valid.' });
        return;
      }

      const existingRes = await query(`SELECT * FROM availability_slots WHERE id = $1`, [slotId]);
      if (existingRes.rows.length === 0) {
        res.status(404).json({ error: 'Jadwal ketersediaan tidak ditemukan.' });
        return;
      }

      const existing = serializeAvailabilitySlot(existingRes.rows[0]);
      if (user.role !== 'admin' && existing.lecturer_id !== user.id) {
        res.status(403).json({ error: 'Anda tidak dapat menghapus jadwal ketersediaan dosen lain.' });
        return;
      }

      await query(`DELETE FROM availability_slots WHERE id = $1`, [slotId]);
      await logActivity(
        user.id,
        user.full_name,
        user.role,
        'Hapus Ketersediaan',
        `Menghapus jadwal hari ${DAY_NAMES_ID[existing.day_of_week]} (${existing.start_time}–${existing.end_time} WIB).`
      );
      res.json({ ok: true });
    })
  );

  // --- APPOINTMENTS ---
  app.get(
    '/api/appointments',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const statusFilter = cleanText(req.query.status, 30);

      const conditions: string[] = [];
      const params: unknown[] = [];

      if (user.role === 'mahasiswa') {
        params.push(user.id);
        conditions.push(`a.student_id = $${params.length}`);
      } else if (user.role === 'dosen') {
        params.push(user.id);
        conditions.push(`a.lecturer_id = $${params.length}`);
      }

      if (
        statusFilter &&
        ['menunggu', 'disetujui', 'ditolak', 'dibatalkan', 'selesai'].includes(statusFilter)
      ) {
        params.push(statusFilter);
        conditions.push(`a.status = $${params.length}`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = await query(
        `${APPOINTMENT_SELECT_SQL}
         ${whereClause}
         ORDER BY a.consultation_date DESC, a.start_time DESC, a.id DESC`,
        params
      );

      res.json({ appointments: rows.rows.map(serializeAppointment) });
    })
  );

  app.post(
    '/api/appointments',
    requireAuth,
    requireRole('mahasiswa'),
    asyncHandler(async (req, res) => {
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

      const lecRes = await query<{ id: number; full_name: string }>(
        `SELECT id, full_name FROM users WHERE id = $1 AND role = 'dosen' AND is_active = 1`,
        [lecturerId]
      );
      const lecturer = lecRes.rows[0];
      if (!lecturer) {
        res.status(404).json({ error: 'Dosen/guru yang dipilih tidak tersedia.' });
        return;
      }

      const result = await withTransaction(async (client) => {
        const slots = await computeAvailableSlotsForDate(lecturerId, consultationDate, client);
        const matchedSlot = slots.find((s) => s.start_time === startTime && s.end_time === endTime);

        if (!matchedSlot) {
          return {
            error: 'Slot jam yang dipilih tidak termasuk jadwal ketersediaan dosen/guru.',
            status: 400,
          };
        }
        if (matchedSlot.status === 'booked') {
          return {
            error: 'Slot waktu tersebut sudah disetujui dan tidak dapat dipesan kembali.',
            status: 409,
          };
        }
        if (matchedSlot.status === 'past') {
          return {
            error: 'Slot waktu yang dipilih sudah berlalu berdasarkan waktu WIB.',
            status: 400,
          };
        }

        const studentConflictRes = await client.query<{ start_time: string; end_time: string }>(
          `SELECT start_time, end_time FROM appointments
           WHERE student_id = $1 AND consultation_date = $2 AND status IN ('menunggu', 'disetujui')`,
          [student.id, consultationDate]
        );
        if (
          studentConflictRes.rows.some((c) =>
            timesOverlap(startTime, endTime, c.start_time, c.end_time)
          )
        ) {
          return {
            error: 'Anda sudah memiliki jadwal bimbingan atau pengajuan aktif pada tanggal dan jam yang bertabrakan.',
            status: 409,
          };
        }

        if (matchedSlot.status === 'pending') {
          return {
            error: 'Slot waktu ini sedang dalam antrean konfirmasi pengajuan lain. Silakan pilih slot jam lainnya.',
            status: 409,
          };
        }

        const nowISO = getNowWIBISO();
        const insertRes = await client.query<{ id: number }>(
          `INSERT INTO appointments (
             student_id, lecturer_id, topic, consultation_date, start_time, end_time,
             additional_notes, lecturer_notes, status, submitted_at, updated_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, '', 'menunggu', $8, $9)
           RETURNING id`,
          [
            student.id,
            lecturerId,
            topic,
            consultationDate,
            startTime,
            endTime,
            additionalNotes,
            nowISO,
            nowISO,
          ]
        );

        const apptId = Number(insertRes.rows[0].id);
        const readableDate = formatIndonesianDate(consultationDate);

        await createNotification(
          student.id,
          apptId,
          'pengajuan_dikirim',
          'Pengajuan Bimbingan Terkirim',
          `Pengajuan bimbingan "${topic}" kepada ${lecturer.full_name} pada ${readableDate} pukul ${startTime}–${endTime} WIB berhasil dikirim dan menunggu konfirmasi.`,
          client
        );

        await createNotification(
          lecturerId,
          apptId,
          'pengajuan_dikirim',
          'Permintaan Bimbingan Baru',
          `${student.full_name} (${student.identifier || 'Mahasiswa/Siswa'}) mengajukan konsultasi "${topic}" pada ${readableDate} pukul ${startTime}–${endTime} WIB.`,
          client
        );

        await logActivity(
          student.id,
          student.full_name,
          student.role,
          'Pengajuan Bimbingan',
          `Mengajukan jadwal #${apptId} kepada ${lecturer.full_name} (${consultationDate} ${startTime}–${endTime} WIB).`,
          client
        );

        const createdRes = await client.query(`${APPOINTMENT_SELECT_SQL} WHERE a.id = $1`, [apptId]);
        return { appointment: serializeAppointment(createdRes.rows[0]), status: 201 };
      });

      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      res.status(201).json({ appointment: result.appointment });
    })
  );

  // --- APPROVE / REJECT / COMPLETE APPOINTMENT (DOSEN / ADMIN) ---
  app.patch(
    '/api/appointments/:id/decision',
    requireAuth,
    requireRole('dosen', 'admin'),
    asyncHandler(async (req, res) => {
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

      let result: { appointment: Appointment; status: number } | { error: string; status: number };
      try {
        result = await withTransaction(async (client) => {
          const apptRes = await client.query(
            `${APPOINTMENT_SELECT_SQL} WHERE a.id = $1 FOR UPDATE OF a`,
            [apptId]
          );
          if (apptRes.rows.length === 0) {
            return { error: 'Jadwal bimbingan tidak ditemukan.', status: 404 };
          }
          const appt = serializeAppointment(apptRes.rows[0]);

          if (actor.role !== 'admin' && appt.lecturer_id !== actor.id) {
            return {
              error: 'Anda tidak berwenang memproses pengajuan milik dosen/guru lain.',
              status: 403,
            };
          }

          const nowISO = getNowWIBISO();
          const readableDate = formatIndonesianDate(appt.consultation_date);

          if (decision === 'disetujui') {
            if (appt.status !== 'menunggu') {
              return {
                error: 'Hanya pengajuan berstatus Menunggu Konfirmasi yang dapat disetujui.',
                status: 400,
              };
            }

            const approvedSameDayRes = await client.query<{
              id: number;
              start_time: string;
              end_time: string;
            }>(
              `SELECT id, start_time, end_time FROM appointments
               WHERE lecturer_id = $1 AND consultation_date = $2 AND status = 'disetujui' AND id != $3`,
              [appt.lecturer_id, appt.consultation_date, appt.id]
            );

            if (
              approvedSameDayRes.rows.some((other) =>
                timesOverlap(appt.start_time, appt.end_time, other.start_time, other.end_time)
              )
            ) {
              return {
                error: 'Slot waktu ini bertabrakan dengan jadwal yang sudah disetujui sebelumnya.',
                status: 409,
              };
            }

            await client.query(
              `UPDATE appointments
               SET status = 'disetujui', lecturer_notes = $1, updated_at = $2
               WHERE id = $3`,
              [lecturerNotes || appt.lecturer_notes, nowISO, appt.id]
            );

            await createNotification(
              appt.student_id,
              appt.id,
              'jadwal_disetujui',
              'Jadwal Bimbingan Disetujui',
              `${appt.lecturer_name} menyetujui jadwal "${appt.topic}" pada ${readableDate} pukul ${appt.start_time}–${appt.end_time} WIB.${lecturerNotes ? ` Catatan: ${lecturerNotes}` : ''}`,
              client
            );

            const otherPendingRes = await client.query<{
              id: number;
              student_id: number;
              topic: string;
              start_time: string;
              end_time: string;
            }>(
              `SELECT id, student_id, topic, start_time, end_time FROM appointments
               WHERE lecturer_id = $1 AND consultation_date = $2 AND status = 'menunggu' AND id != $3`,
              [appt.lecturer_id, appt.consultation_date, appt.id]
            );

            for (const conflict of otherPendingRes.rows) {
              if (timesOverlap(appt.start_time, appt.end_time, conflict.start_time, conflict.end_time)) {
                const autoReason =
                  'Slot waktu yang diajukan telah disetujui untuk jadwal konsultasi lain.';
                await client.query(
                  `UPDATE appointments
                   SET status = 'ditolak', lecturer_notes = $1, updated_at = $2
                   WHERE id = $3`,
                  [autoReason, nowISO, conflict.id]
                );
                await createNotification(
                  Number(conflict.student_id),
                  Number(conflict.id),
                  'jadwal_ditolak',
                  'Jadwal Bimbingan Tidak Tersedia',
                  `Pengajuan "${conflict.topic}" pada ${readableDate} pukul ${conflict.start_time}–${conflict.end_time} WIB tidak dapat disetujui karena slot telah terisi.`,
                  client
                );
              }
            }

            await logActivity(
              actor.id,
              actor.full_name,
              actor.role,
              'Persetujuan Jadwal',
              `Menyetujui bimbingan #${appt.id} untuk ${appt.student_name} (${appt.consultation_date} ${appt.start_time}–${appt.end_time} WIB).`,
              client
            );
          } else if (decision === 'ditolak') {
            if (appt.status !== 'menunggu') {
              return {
                error: 'Hanya pengajuan berstatus Menunggu Konfirmasi yang dapat ditolak.',
                status: 400,
              };
            }
            await client.query(
              `UPDATE appointments
               SET status = 'ditolak', lecturer_notes = $1, updated_at = $2
               WHERE id = $3`,
              [lecturerNotes || 'Pengajuan belum dapat disetujui pada waktu tersebut.', nowISO, appt.id]
            );

            await createNotification(
              appt.student_id,
              appt.id,
              'jadwal_ditolak',
              'Pengajuan Bimbingan Ditolak',
              `${appt.lecturer_name} menolak pengajuan "${appt.topic}" pada ${readableDate} pukul ${appt.start_time}–${appt.end_time} WIB.${lecturerNotes ? ` Alasan: ${lecturerNotes}` : ''}`,
              client
            );

            await logActivity(
              actor.id,
              actor.full_name,
              actor.role,
              'Penolakan Jadwal',
              `Menolak bimbingan #${appt.id} dari ${appt.student_name}.`,
              client
            );
          } else if (decision === 'selesai') {
            if (appt.status !== 'disetujui') {
              return {
                error: 'Hanya jadwal yang telah disetujui yang dapat ditandai selesai.',
                status: 400,
              };
            }
            await client.query(
              `UPDATE appointments
               SET status = 'selesai', lecturer_notes = $1, updated_at = $2
               WHERE id = $3`,
              [lecturerNotes || appt.lecturer_notes, nowISO, appt.id]
            );

            await createNotification(
              appt.student_id,
              appt.id,
              'jadwal_selesai',
              'Sesi Bimbingan Selesai',
              `Sesi bimbingan "${appt.topic}" bersama ${appt.lecturer_name} telah selesai dan tercatat di riwayat konsultasi.${lecturerNotes ? ` Catatan: ${lecturerNotes}` : ''}`,
              client
            );

            await logActivity(
              actor.id,
              actor.full_name,
              actor.role,
              'Penyelesaian Bimbingan',
              `Menandai jadwal #${appt.id} bersama ${appt.student_name} telah selesai.`,
              client
            );
          }

          const updatedRes = await client.query(`${APPOINTMENT_SELECT_SQL} WHERE a.id = $1`, [
            appt.id,
          ]);
          return { appointment: serializeAppointment(updatedRes.rows[0]), status: 200 };
        });
      } catch (err) {
        if (getPgErrorCode(err) === '23505') {
          res.status(409).json({
            error: 'Slot waktu ini bertabrakan dengan jadwal yang sudah disetujui sebelumnya.',
          });
          return;
        }
        throw err;
      }

      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ appointment: result.appointment });
    })
  );

  // --- UPDATE LECTURER NOTES ---
  app.patch(
    '/api/appointments/:id/notes',
    requireAuth,
    requireRole('dosen', 'admin'),
    asyncHandler(async (req, res) => {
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

      const apptRes = await query(`${APPOINTMENT_SELECT_SQL} WHERE a.id = $1`, [apptId]);
      if (apptRes.rows.length === 0) {
        res.status(404).json({ error: 'Jadwal bimbingan tidak ditemukan.' });
        return;
      }
      const appt = serializeAppointment(apptRes.rows[0]);

      if (actor.role !== 'admin' && appt.lecturer_id !== actor.id) {
        res.status(403).json({ error: 'Anda tidak berwenang menambahkan catatan pada jadwal ini.' });
        return;
      }

      await query(`UPDATE appointments SET lecturer_notes = $1, updated_at = $2 WHERE id = $3`, [
        lecturerNotes,
        getNowWIBISO(),
        appt.id,
      ]);

      await createNotification(
        appt.student_id,
        appt.id,
        'catatan_baru',
        'Catatan Baru dari Dosen/Guru',
        `${appt.lecturer_name} menambahkan catatan untuk bimbingan "${appt.topic}": "${lecturerNotes}"`
      );

      await logActivity(
        actor.id,
        actor.full_name,
        actor.role,
        'Catatan Bimbingan',
        `Memberikan catatan pada jadwal #${appt.id} (${appt.student_name}).`
      );

      const updatedRes = await query(`${APPOINTMENT_SELECT_SQL} WHERE a.id = $1`, [appt.id]);
      res.json({ appointment: serializeAppointment(updatedRes.rows[0]) });
    })
  );

  // --- CANCEL APPOINTMENT ---
  app.patch(
    '/api/appointments/:id/cancel',
    requireAuth,
    asyncHandler(async (req, res) => {
      const actor = req.user!;
      const apptId = Number(req.params.id);
      const reason = cleanText(req.body?.reason, 300);

      if (!Number.isInteger(apptId) || apptId <= 0) {
        res.status(400).json({ error: 'ID jadwal tidak valid.' });
        return;
      }

      const apptRes = await query(`${APPOINTMENT_SELECT_SQL} WHERE a.id = $1`, [apptId]);
      if (apptRes.rows.length === 0) {
        res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
        return;
      }
      const appt = serializeAppointment(apptRes.rows[0]);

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

      await query(
        `UPDATE appointments
         SET status = 'dibatalkan', lecturer_notes = $1, updated_at = $2
         WHERE id = $3`,
        [cancelNote, nowISO, appt.id]
      );

      const readableDate = formatIndonesianDate(appt.consultation_date);

      await createNotification(
        appt.student_id,
        appt.id,
        'jadwal_dibatalkan',
        'Jadwal Bimbingan Dibatalkan',
        `Jadwal "${appt.topic}" pada ${readableDate} pukul ${appt.start_time}–${appt.end_time} WIB telah dibatalkan. ${reason ? `Keterangan: ${reason}` : ''}`
      );

      if (appt.lecturer_id !== actor.id) {
        await createNotification(
          appt.lecturer_id,
          appt.id,
          'jadwal_dibatalkan',
          'Jadwal Bimbingan Dibatalkan',
          `Jadwal "${appt.topic}" bersama ${appt.student_name} pada ${readableDate} pukul ${appt.start_time}–${appt.end_time} WIB dibatalkan. Slot waktu kini tersedia kembali.`
        );
      }

      await logActivity(
        actor.id,
        actor.full_name,
        actor.role,
        'Pembatalan Jadwal',
        `Membatalkan jadwal #${appt.id} (${appt.consultation_date} ${appt.start_time}–${appt.end_time} WIB).`
      );

      const updatedRes = await query(`${APPOINTMENT_SELECT_SQL} WHERE a.id = $1`, [appt.id]);
      res.json({ appointment: serializeAppointment(updatedRes.rows[0]) });
    })
  );

  // --- NOTIFICATIONS ---
  app.get(
    '/api/notifications',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const [notifRes, unreadRes] = await Promise.all([
        query(
          `SELECT * FROM notifications
           WHERE user_id = $1
           ORDER BY id DESC
           LIMIT 80`,
          [user.id]
        ),
        query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM notifications WHERE user_id = $1 AND is_read = 0`,
          [user.id]
        ),
      ]);

      const notifications = notifRes.rows.map((n) => ({
        id: Number(n.id),
        user_id: Number(n.user_id),
        appointment_id: n.appointment_id === null ? null : Number(n.appointment_id),
        type: String(n.type),
        title: String(n.title),
        message: String(n.message),
        is_read: Number(n.is_read ?? 0),
        created_at: String(n.created_at),
      }));

      res.json({
        notifications,
        unreadCount: Number(unreadRes.rows[0]?.cnt ?? 0),
      });
    })
  );

  app.patch(
    '/api/notifications/:id/read',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const notifId = Number(req.params.id);
      if (!Number.isInteger(notifId) || notifId <= 0) {
        res.status(400).json({ error: 'ID notifikasi tidak valid.' });
        return;
      }

      await query(`UPDATE notifications SET is_read = 1 WHERE id = $1 AND user_id = $2`, [
        notifId,
        user.id,
      ]);
      res.json({ ok: true });
    })
  );

  app.post(
    '/api/notifications/read-all',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      await query(`UPDATE notifications SET is_read = 1 WHERE user_id = $1`, [user.id]);
      res.json({ ok: true });
    })
  );

  // --- ADMIN: USER MANAGEMENT & ACTIVITY LOGS ---
  app.get(
    '/api/admin/users',
    requireAuth,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const roleFilter = cleanText(req.query.role, 20);
      const rowsRes =
        roleFilter && ['mahasiswa', 'dosen', 'admin'].includes(roleFilter)
          ? await query(`SELECT * FROM users WHERE role = $1 ORDER BY created_at DESC, id DESC`, [
              roleFilter,
            ])
          : await query(`SELECT * FROM users ORDER BY role ASC, created_at DESC, id DESC`);

      res.json({ users: rowsRes.rows.map(serializeUser) });
    })
  );

  app.post(
    '/api/admin/users',
    requireAuth,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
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

      const existing = await query(`SELECT id FROM users WHERE LOWER(email) = LOWER($1)`, [email]);
      if (existing.rows.length > 0) {
        res.status(409).json({ error: 'Email sudah digunakan oleh akun lain.' });
        return;
      }

      const nowISO = getNowWIBISO();
      const passwordHash = hashPassword(password);

      const created = await withTransaction(async (client) => {
        const info = await client.query(
          `INSERT INTO users (full_name, email, password_hash, role, identifier, department_or_field, room_or_location, is_active, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 1, $8)
           RETURNING *`,
          [
            full_name,
            email,
            passwordHash,
            role,
            identifier,
            department_or_field,
            room_or_location,
            nowISO,
          ]
        );

        const row = info.rows[0] as Record<string, unknown>;
        const newUserId = Number(row.id);

        if (role === 'dosen') {
          for (const dow of [1, 3]) {
            await client.query(
              `INSERT INTO availability_slots (lecturer_id, day_of_week, start_time, end_time, slot_duration_minutes, is_active, created_at)
               VALUES ($1, $2, '09:00', '12:00', 60, 1, $3)`,
              [newUserId, dow, nowISO]
            );
          }
        }

        await logActivity(
          admin.id,
          admin.full_name,
          admin.role,
          'Tambah Pengguna',
          `Menambahkan akun ${role} baru: ${full_name} (${email}).`,
          client
        );

        return row;
      });

      res.status(201).json({ user: serializeUser(created) });
    })
  );

  app.patch(
    '/api/admin/users/:id',
    requireAuth,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const admin = req.user!;
      const targetId = Number(req.params.id);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        res.status(400).json({ error: 'ID pengguna tidak valid.' });
        return;
      }

      const existingRes = await query(`SELECT * FROM users WHERE id = $1`, [targetId]);
      if (existingRes.rows.length === 0) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }
      const existing = existingRes.rows[0] as Record<string, unknown>;

      const full_name =
        req.body?.full_name !== undefined
          ? cleanText(req.body.full_name, 120)
          : String(existing.full_name);
      const identifier =
        req.body?.identifier !== undefined
          ? cleanText(req.body.identifier, 60)
          : String(existing.identifier);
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
        res
          .status(400)
          .json({ error: 'Anda tidak dapat menonaktifkan akun administrator Anda sendiri.' });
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

      const updatedRes = newPassword
        ? await query(
            `UPDATE users
             SET full_name = $1, identifier = $2, department_or_field = $3, room_or_location = $4, is_active = $5, password_hash = $6
             WHERE id = $7
             RETURNING *`,
            [
              full_name,
              identifier,
              department_or_field,
              room_or_location,
              is_active,
              hashPassword(newPassword),
              targetId,
            ]
          )
        : await query(
            `UPDATE users
             SET full_name = $1, identifier = $2, department_or_field = $3, room_or_location = $4, is_active = $5
             WHERE id = $6
             RETURNING *`,
            [full_name, identifier, department_or_field, room_or_location, is_active, targetId]
          );

      if (is_active === 0) {
        await query(`DELETE FROM sessions WHERE user_id = $1`, [targetId]);
      }

      await logActivity(
        admin.id,
        admin.full_name,
        admin.role,
        'Perbarui Pengguna',
        `Memperbarui data akun ${full_name} (${String(existing.email)})${newPassword ? ' termasuk pengaturan kata sandi' : ''}.`
      );

      res.json({ user: serializeUser(updatedRes.rows[0]) });
    })
  );

  app.delete(
    '/api/admin/users/:id',
    requireAuth,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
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

      const existingRes = await query(`SELECT * FROM users WHERE id = $1`, [targetId]);
      if (existingRes.rows.length === 0) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }
      const existing = existingRes.rows[0] as Record<string, unknown>;

      await query(`DELETE FROM users WHERE id = $1`, [targetId]);
      await logActivity(
        admin.id,
        admin.full_name,
        admin.role,
        'Hapus Pengguna',
        `Menghapus akun ${String(existing.full_name)} (${String(existing.email)}).`
      );
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/admin/activity-logs',
    requireAuth,
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      const logsRes = await query(`SELECT * FROM activity_logs ORDER BY id DESC LIMIT 100`);
      const logs = logsRes.rows.map((l) => ({
        id: Number(l.id),
        actor_id: l.actor_id === null ? null : Number(l.actor_id),
        actor_name: String(l.actor_name),
        actor_role: String(l.actor_role),
        action: String(l.action),
        details: String(l.details),
        created_at: String(l.created_at),
      }));
      res.json({ logs });
    })
  );

  // --- Global Error Handler for API routes ---
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('API Error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Terjadi kesalahan pada server saat memproses permintaan.',
      });
    }
  });

  return app;
}
