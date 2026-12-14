import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { addDaysToDate, getDayOfWeekFromDate, getNowWIBISO, getTodayWIBDate } from './time.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'bimbingan.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK(role IN ('mahasiswa', 'dosen', 'admin')),
      identifier TEXT NOT NULL DEFAULT '',
      department_or_field TEXT NOT NULL DEFAULT '',
      room_or_location TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS availability_slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lecturer_id INTEGER NOT NULL,
      day_of_week INTEGER NOT NULL CHECK(day_of_week BETWEEN 0 AND 6),
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      slot_duration_minutes INTEGER NOT NULL DEFAULT 60,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY (lecturer_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      lecturer_id INTEGER NOT NULL,
      topic TEXT NOT NULL,
      consultation_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      additional_notes TEXT NOT NULL DEFAULT '',
      lecturer_notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'menunggu' CHECK(status IN ('menunggu', 'disetujui', 'ditolak', 'dibatalkan', 'selesai')),
      submitted_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (lecturer_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_approved_slot
      ON appointments (lecturer_id, consultation_date, start_time)
      WHERE status = 'disetujui';

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      appointment_id INTEGER,
      type TEXT NOT NULL CHECK(type IN ('pengajuan_dikirim', 'jadwal_disetujui', 'jadwal_ditolak', 'jadwal_dibatalkan', 'jadwal_selesai', 'catatan_baru')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  seedInitialAcademicData();
}

function nextWeekdayDate(fromDate: string, targetDow: number, minOffset = 0): string {
  for (let offset = minOffset; offset <= minOffset + 14; offset++) {
    const candidate = addDaysToDate(fromDate, offset);
    if (getDayOfWeekFromDate(candidate) === targetDow) {
      return candidate;
    }
  }
  return addDaysToDate(fromDate, minOffset + 1);
}

function seedInitialAcademicData() {
  const existingCount = db
    .prepare(`SELECT COUNT(*) as cnt FROM users WHERE role IN ('dosen', 'mahasiswa')`)
    .get() as { cnt: number };

  if (existingCount.cnt > 0) {
    return;
  }

  const nowISO = getNowWIBISO();
  const today = getTodayWIBDate();

  const insertUser = db.prepare(`
    INSERT INTO users (full_name, email, password_hash, role, identifier, department_or_field, room_or_location, is_active, created_at)
    VALUES (?, ?, '', ?, ?, ?, ?, 1, ?)
  `);

  const insertSlot = db.prepare(`
    INSERT INTO availability_slots (lecturer_id, day_of_week, start_time, end_time, slot_duration_minutes, is_active, created_at)
    VALUES (?, ?, ?, ?, ?, 1, ?)
  `);

  const insertAppointment = db.prepare(`
    INSERT INTO appointments (student_id, lecturer_id, topic, consultation_date, start_time, end_time, additional_notes, lecturer_notes, status, submitted_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, appointment_id, type, title, message, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertLog = db.prepare(`
    INSERT INTO activity_logs (actor_id, actor_name, actor_role, action, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const seedTx = db.transaction(() => {
    // Seed 4 Dosen/Guru
    const d1 = Number(
      insertUser.run(
        'Dr. Budi Santoso, M.Kom.',
        'budi.santoso@akademik.ac.id',
        'dosen',
        '198204152008011009',
        'Rekayasa Perangkat Lunak & Pembimbing Skripsi',
        'Gedung Informatika Lt. 2, Ruang 204',
        nowISO
      ).lastInsertRowid
    );

    const d2 = Number(
      insertUser.run(
        'Prof. Dr. Siti Rahmawati, M.Pd.',
        'siti.rahmawati@akademik.ac.id',
        'dosen',
        '197609222003122004',
        'Metodologi Penelitian & Kurikulum Akademik',
        'Gedung Pascasarjana, Ruang 108',
        nowISO
      ).lastInsertRowid
    );

    const d3 = Number(
      insertUser.run(
        'Hendra Wijaya, S.T., M.T.',
        'hendra.wijaya@akademik.ac.id',
        'dosen',
        '0014078803',
        'Sistem Informasi & Arsitektur Basis Data',
        'Laboratorium Komputer Terpadu, Ruang 302',
        nowISO
      ).lastInsertRowid
    );

    const d4 = Number(
      insertUser.run(
        'Ratna Dewi Kusuma, S.Pd., M.Si.',
        'ratna.dewi@akademik.ac.id',
        'dosen',
        '198911032015042002',
        'Bimbingan Akademik & Matematika Terapan',
        'Ruang Konsultasi Akademik, Ruang 105',
        nowISO
      ).lastInsertRowid
    );

    // Seed Availability Slots across weekdays (Senin=1 .. Sabtu=6) so students always have real slots
    for (const day of [1, 2, 3, 4, 5]) {
      insertSlot.run(d1, day, '09:00', '12:00', 60, nowISO);
      insertSlot.run(d1, day, '13:30', '15:30', 60, nowISO);
    }
    for (const day of [1, 3, 4, 5]) {
      insertSlot.run(d2, day, '08:30', '11:30', 60, nowISO);
      insertSlot.run(d2, day, '13:00', '15:00', 60, nowISO);
    }
    for (const day of [1, 2, 4, 5, 6]) {
      insertSlot.run(d3, day, '10:00', '12:00', 30, nowISO);
      insertSlot.run(d3, day, '14:00', '16:00', 60, nowISO);
    }
    for (const day of [1, 2, 3, 5]) {
      insertSlot.run(d4, day, '09:00', '11:30', 30, nowISO);
      insertSlot.run(d4, day, '13:00', '15:00', 60, nowISO);
    }

    // Seed 3 Mahasiswa/Siswa records
    const s1 = Number(
      insertUser.run(
        'Nadia Putri Pratama',
        'nadia.pratama@mahasiswa.ac.id',
        'mahasiswa',
        '2104010084',
        'S1 Teknik Informatika',
        '',
        nowISO
      ).lastInsertRowid
    );

    const s2 = Number(
      insertUser.run(
        'Dimas Aditya Nugroho',
        'dimas.nugroho@mahasiswa.ac.id',
        'mahasiswa',
        '2104010112',
        'S1 Sistem Informasi',
        '',
        nowISO
      ).lastInsertRowid
    );

    const s3 = Number(
      insertUser.run(
        'Alya Kartika Sari',
        'alya.sari@siswa.sch.id',
        'mahasiswa',
        '2024120045',
        'XII IPA 1',
        '',
        nowISO
      ).lastInsertRowid
    );

    // Seed realistic appointments (past completed, upcoming approved, pending)
    const pastDate = addDaysToDate(today, -3);
    const nextMon = nextWeekdayDate(today, 1, 1);
    const nextWed = nextWeekdayDate(today, 3, 1);
    const nextThu = nextWeekdayDate(today, 4, 1);
    const nextFri = nextWeekdayDate(today, 5, 1);

    const a1 = Number(
      insertAppointment.run(
        s1,
        d1,
        'Konsultasi Revisi Bab II Tinjauan Pustaka Skripsi',
        pastDate,
        '09:00',
        '10:00',
        'Membawa draf revisi referensi jurnal 5 tahun terakhir.',
        'Struktur tinjauan pustaka sudah rapi. Lanjutkan ke perancangan metodologi pada Bab III.',
        'selesai',
        nowISO,
        nowISO
      ).lastInsertRowid
    );

    const a2 = Number(
      insertAppointment.run(
        s1,
        d1,
        'Review Rancangan Arsitektur Sistem & ERD',
        nextMon,
        '10:00',
        '11:00',
        'Ingin memvalidasi relasi tabel dan skema keamanan autentikasi.',
        'Jadwal disetujui. Silakan bawa diagram ERD dalam format cetak atau PDF.',
        'disetujui',
        nowISO,
        nowISO
      ).lastInsertRowid
    );

    const a3 = Number(
      insertAppointment.run(
        s2,
        d3,
        'Bimbingan Optimasi Query Basis Data Tugas Akhir',
        nextWed,
        '14:00',
        '15:00',
        'Perlu arahan indeks tabel untuk laporan akademik skala besar.',
        'Disetujui, kita bahas di Lab Komputer Terpadu Ruang 302.',
        'disetujui',
        nowISO,
        nowISO
      ).lastInsertRowid
    );

    const a4 = Number(
      insertAppointment.run(
        s3,
        d4,
        'Konsultasi Rencana Studi & Pemilihan Jurusan Perguruan Tinggi',
        nextThu,
        '09:00',
        '09:30',
        'Diskusi perbandingan minat matematika terapan dan teknik informatika.',
        '',
        'menunggu',
        nowISO,
        nowISO
      ).lastInsertRowid
    );

    const a5 = Number(
      insertAppointment.run(
        s2,
        d2,
        'Pengajuan Proposal Metode Penelitian Kuantitatif',
        nextFri,
        '08:30',
        '09:30',
        'Konsultasi instrumen kuesioner responden mahasiswa.',
        '',
        'menunggu',
        nowISO,
        nowISO
      ).lastInsertRowid
    );

    // Seed initial notifications
    insertNotif.run(
      s1,
      a2,
      'jadwal_disetujui',
      'Jadwal Bimbingan Disetujui',
      `Dr. Budi Santoso, M.Kom. menyetujui jadwal "${'Review Rancangan Arsitektur Sistem & ERD'}" pada ${nextMon} pukul 10:00–11:00 WIB.`,
      0,
      nowISO
    );

    insertNotif.run(
      d4,
      a4,
      'pengajuan_dikirim',
      'Pengajuan Bimbingan Baru',
      `Alya Kartika Sari mengajukan bimbingan untuk tanggal ${nextThu} pukul 09:00–09:30 WIB.`,
      0,
      nowISO
    );

    // Seed initial activity logs
    insertLog.run(
      s1,
      'Nadia Putri Pratama',
      'mahasiswa',
      'Pengajuan Bimbingan',
      `Mengajukan bimbingan dengan Dr. Budi Santoso, M.Kom. (${nextMon} 10:00–11:00 WIB)`,
      nowISO
    );
    insertLog.run(
      d1,
      'Dr. Budi Santoso, M.Kom.',
      'dosen',
      'Persetujuan Jadwal',
      `Menyetujui bimbingan Nadia Putri Pratama (#${a2}) dan menyelesaikan sesi sebelumnya (#${a1})`,
      nowISO
    );
    insertLog.run(
      d3,
      'Hendra Wijaya, S.T., M.T.',
      'dosen',
      'Persetujuan Jadwal',
      `Menyetujui bimbingan Dimas Aditya Nugroho (#${a3}) pada ${nextWed} 14:00–15:00 WIB`,
      nowISO
    );
    insertLog.run(
      s3,
      'Alya Kartika Sari',
      'mahasiswa',
      'Pengajuan Bimbingan',
      `Mengajukan konsultasi rencana studi dengan Ratna Dewi Kusuma, S.Pd., M.Si. (#${a5 ? a4 : a4})`,
      nowISO
    );
  });

  seedTx();
}

export function logActivity(
  actorId: number | null,
  actorName: string,
  actorRole: string,
  action: string,
  details: string
) {
  db.prepare(`
    INSERT INTO activity_logs (actor_id, actor_name, actor_role, action, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(actorId, actorName, actorRole, action, details, getNowWIBISO());
}

export function createNotification(
  userId: number,
  appointmentId: number | null,
  type:
    | 'pengajuan_dikirim'
    | 'jadwal_disetujui'
    | 'jadwal_ditolak'
    | 'jadwal_dibatalkan'
    | 'jadwal_selesai'
    | 'catatan_baru',
  title: string,
  message: string
) {
  db.prepare(`
    INSERT INTO notifications (user_id, appointment_id, type, title, message, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `).run(userId, appointmentId, type, title, message, getNowWIBISO());
}
