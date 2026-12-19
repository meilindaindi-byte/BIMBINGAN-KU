import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { ensureDatabaseInitialized, getPool, isDatabaseConfigured, withTransaction } from '../server/db.ts';

async function main() {
  if (!isDatabaseConfigured()) {
    console.error('ERROR: DATABASE_URL belum diatur. Isi DATABASE_URL Supabase PostgreSQL terlebih dahulu.');
    process.exit(1);
  }

  const sqlitePath = path.resolve(process.cwd(), 'data', 'bimbingan.db');
  if (!fs.existsSync(sqlitePath)) {
    console.error(`ERROR: File SQLite tidak ditemukan di ${sqlitePath}`);
    process.exit(1);
  }

  console.log('1. Membuka data lama SQLite (mode read-only)...');
  const sqlite = new Database(sqlitePath, { readonly: true });

  const users = sqlite.prepare(`SELECT * FROM users ORDER BY id ASC`).all() as Array<Record<string, unknown>>;
  const slots = sqlite.prepare(`SELECT * FROM availability_slots ORDER BY id ASC`).all() as Array<Record<string, unknown>>;
  const appointments = sqlite.prepare(`SELECT * FROM appointments ORDER BY id ASC`).all() as Array<Record<string, unknown>>;
  const notifications = sqlite.prepare(`SELECT * FROM notifications ORDER BY id ASC`).all() as Array<Record<string, unknown>>;
  const logs = sqlite.prepare(`SELECT * FROM activity_logs ORDER BY id ASC`).all() as Array<Record<string, unknown>>;

  console.log(
    `   Ditemukan: ${users.length} users, ${slots.length} availability_slots, ${appointments.length} appointments, ${notifications.length} notifications, ${logs.length} activity_logs.`
  );

  console.log('2. Memastikan skema Supabase PostgreSQL sudah siap...');
  await ensureDatabaseInitialized();

  console.log('3. Menyalin data lama ke Supabase PostgreSQL (tanpa menghapus data yang ada)...');
  await withTransaction(async (client) => {
    for (const u of users) {
      await client.query(
        `INSERT INTO users (id, full_name, email, password_hash, role, identifier, department_or_field, room_or_location, is_active, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (id) DO NOTHING`,
        [
          u.id,
          u.full_name,
          String(u.email).toLowerCase(),
          u.password_hash ?? '',
          u.role,
          u.identifier ?? '',
          u.department_or_field ?? '',
          u.room_or_location ?? '',
          u.is_active ?? 1,
          u.created_at,
        ]
      );
    }

    for (const s of slots) {
      await client.query(
        `INSERT INTO availability_slots (id, lecturer_id, day_of_week, start_time, end_time, slot_duration_minutes, is_active, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO NOTHING`,
        [s.id, s.lecturer_id, s.day_of_week, s.start_time, s.end_time, s.slot_duration_minutes ?? 60, s.is_active ?? 1, s.created_at]
      );
    }

    for (const a of appointments) {
      await client.query(
        `INSERT INTO appointments (id, student_id, lecturer_id, topic, consultation_date, start_time, end_time, additional_notes, lecturer_notes, status, submitted_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (id) DO NOTHING`,
        [
          a.id,
          a.student_id,
          a.lecturer_id,
          a.topic,
          a.consultation_date,
          a.start_time,
          a.end_time,
          a.additional_notes ?? '',
          a.lecturer_notes ?? '',
          a.status,
          a.submitted_at,
          a.updated_at,
        ]
      );
    }

    for (const n of notifications) {
      await client.query(
        `INSERT INTO notifications (id, user_id, appointment_id, type, title, message, is_read, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO NOTHING`,
        [n.id, n.user_id, n.appointment_id ?? null, n.type, n.title, n.message, n.is_read ?? 0, n.created_at]
      );
    }

    for (const l of logs) {
      await client.query(
        `INSERT INTO activity_logs (id, actor_id, actor_name, actor_role, action, details, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO NOTHING`,
        [l.id, l.actor_id ?? null, l.actor_name, l.actor_role, l.action, l.details, l.created_at]
      );
    }

    // Sinkronkan semua sequence ID PostgreSQL agar INSERT baru tidak bentrok
    for (const table of ['users', 'availability_slots', 'appointments', 'notifications', 'activity_logs']) {
      await client.query(
        `SELECT setval(pg_get_serial_sequence($1, 'id'), COALESCE((SELECT MAX(id) FROM ${table}), 1), true)`,
        [table]
      );
    }
  });

  sqlite.close();
  await getPool().end();
  console.log('SELESAI: Seluruh data SQLite (termasuk akun admin) berhasil dimigrasikan ke Supabase PostgreSQL.');
  console.log('File lama data/bimbingan.db tetap utuh dan tidak dihapus.');
}

main().catch((err) => {
  console.error('Migrasi gagal:', err);
  process.exit(1);
});
