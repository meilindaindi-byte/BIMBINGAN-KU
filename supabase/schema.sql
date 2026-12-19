-- =============================================================================
-- BIMBINGAN-KU — Skema Database Supabase PostgreSQL
-- Jalankan file ini di Supabase Dashboard -> SQL Editor (aman dijalankan ulang)
-- =============================================================================

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('mahasiswa', 'dosen', 'admin')),
  identifier TEXT NOT NULL DEFAULT '',
  department_or_field TEXT NOT NULL DEFAULT '',
  room_or_location TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower
  ON users (LOWER(email));

CREATE TABLE IF NOT EXISTS availability_slots (
  id SERIAL PRIMARY KEY,
  lecturer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  slot_duration_minutes INTEGER NOT NULL DEFAULT 60,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_availability_lecturer_day
  ON availability_slots (lecturer_id, day_of_week);

CREATE TABLE IF NOT EXISTS appointments (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lecturer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  consultation_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  additional_notes TEXT NOT NULL DEFAULT '',
  lecturer_notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'menunggu'
    CHECK (status IN ('menunggu', 'disetujui', 'ditolak', 'dibatalkan', 'selesai')),
  submitted_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Mencegah jadwal ganda yang disetujui pada dosen, tanggal, dan jam mulai yang sama
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_approved_slot
  ON appointments (lecturer_id, consultation_date, start_time)
  WHERE status = 'disetujui';

CREATE INDEX IF NOT EXISTS idx_appointments_student
  ON appointments (student_id, consultation_date DESC);

CREATE INDEX IF NOT EXISTS idx_appointments_lecturer
  ON appointments (lecturer_id, consultation_date DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  appointment_id INTEGER REFERENCES appointments(id) ON DELETE SET NULL,
  type TEXT NOT NULL
    CHECK (type IN (
      'pengajuan_dikirim',
      'jadwal_disetujui',
      'jadwal_ditolak',
      'jadwal_dibatalkan',
      'jadwal_selesai',
      'catatan_baru'
    )),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_user
  ON notifications (user_id, id DESC);

CREATE TABLE IF NOT EXISTS activity_logs (
  id SERIAL PRIMARY KEY,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_id
  ON activity_logs (id DESC);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user
  ON sessions (user_id);

CREATE INDEX IF NOT EXISTS idx_sessions_expires
  ON sessions (expires_at);

-- Amankan akses PostgREST publik Supabase (semua akses melalui Backend API / Serverless Function)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE availability_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
