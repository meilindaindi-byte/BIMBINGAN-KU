import { Pool, type PoolClient, type PoolConfig, type QueryResult, type QueryResultRow } from 'pg';
import { addDaysToDate, getDayOfWeekFromDate, getNowWIBISO, getTodayWIBDate } from './time.ts';

declare global {
  // eslint-disable-next-line no-var
  var __bimbinganPgPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __bimbinganPgPoolKey: string | undefined;
  // eslint-disable-next-line no-var
  var __bimbinganDbInitPromise: Promise<void> | undefined;
}

export interface DbExecutor {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<R>>;
}

export class DatabaseConfigError extends Error {
  public readonly safeDiagnostics?: Record<string, unknown>;

  constructor(message: string, safeDiagnostics?: Record<string, unknown>) {
    super(message);
    this.name = 'DatabaseConfigError';
    this.safeDiagnostics = safeDiagnostics;
  }
}

interface ParsedConnectionResult {
  config: PoolConfig;
  diagnostics: {
    protocol: string;
    host: string;
    port: number;
    userLength: number;
    userHasDot: boolean;
    userHasInvalidChars: boolean;
    userPrefixMatchesPostgres: boolean;
    databaseLength: number;
    databaseHasInvalidChars: boolean;
    databaseIsDefaultPostgres: boolean;
    passwordLength: number;
    passwordHasPlaceholder: boolean;
    passwordHadUnencodedSpecialChars: boolean;
    sslEnabled: boolean;
    sanitizedQuotes: boolean;
    sanitizedEnvPrefix: boolean;
    isSupabasePooler: boolean;
  };
}

function getRawConnectionString(): string {
  return (process.env.DATABASE_URL || process.env.POSTGRES_URL || '').trim();
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function stripOuterQuotes(value: string): { value: string; stripped: boolean } {
  let out = value.trim();
  let stripped = false;
  while (
    out.length >= 2 &&
    ((out.startsWith('"') && out.endsWith('"')) || (out.startsWith("'") && out.endsWith("'")))
  ) {
    out = out.slice(1, -1).trim();
    stripped = true;
  }
  return { value: out, stripped };
}

function parsePostgresConnectionString(rawInput: string): ParsedConnectionResult {
  let cleaned = rawInput.trim();
  let sanitizedQuotes = false;
  let sanitizedEnvPrefix = false;

  const firstStrip = stripOuterQuotes(cleaned);
  cleaned = firstStrip.value;
  sanitizedQuotes = sanitizedQuotes || firstStrip.stripped;

  // Tangani jika user tidak sengaja menempelkan "DATABASE_URL=postgresql://..." ke dalam nilai secret
  const envPrefixMatch = cleaned.match(
    /^(?:DATABASE_URL|POSTGRES_URL|POSTGRES_PRISMA_URL|POSTGRES_URL_NON_POOLING)\s*=\s*(.+)$/i
  );
  if (envPrefixMatch) {
    cleaned = envPrefixMatch[1].trim();
    sanitizedEnvPrefix = true;
    const secondStrip = stripOuterQuotes(cleaned);
    cleaned = secondStrip.value;
    sanitizedQuotes = sanitizedQuotes || secondStrip.stripped;
  }

  // Tangani jika ada tanda kutip nyasar di ujung atau karakter newline/tab
  cleaned = cleaned.replace(/[\r\n\t]+/g, '');

  const schemeMatch = cleaned.match(/^(postgres(?:ql)?):\/\//i);
  if (!schemeMatch) {
    throw new DatabaseConfigError(
      'Format DATABASE_URL tidak valid. Harus diawali dengan postgresql:// atau postgres://.',
      {
        length: cleaned.length,
        startsWithQuote: /^['"]/.test(rawInput.trim()),
        sanitizedEnvPrefix,
        sanitizedQuotes,
      }
    );
  }

  const protocol = schemeMatch[1].toLowerCase();
  const afterScheme = cleaned.slice(schemeMatch[0].length);

  // Cari karakter '@' TERAKHIR yang bagian setelahnya cocok dengan host(:port)?(/...|\?.*|#.*)?
  // Ini aman meskipun password mengandung karakter '@', '#', ':', '/', atau '?' tanpa encoding.
  let splitAtIdx = -1;
  for (let i = afterScheme.length - 1; i >= 0; i--) {
    if (afterScheme[i] !== '@') continue;
    const candidateRest = afterScheme.slice(i + 1);
    const hostPortCandidate = candidateRest.split(/[/?#]/, 1)[0];
    if (/^(\[[^\]]+\]|[a-zA-Z0-9.-]+)(:\d+)?$/.test(hostPortCandidate)) {
      splitAtIdx = i;
      break;
    }
  }

  if (splitAtIdx === -1) {
    throw new DatabaseConfigError(
      'Format DATABASE_URL tidak lengkap (pemisah "@" antara kredensial dan host tidak ditemukan). Salin ulang connection string dari Supabase.',
      { protocol, sanitizedQuotes, sanitizedEnvPrefix }
    );
  }

  const userinfo = afterScheme.slice(0, splitAtIdx);
  const hostAndRest = afterScheme.slice(splitAtIdx + 1);

  const colonIdx = userinfo.indexOf(':');
  const rawUser = colonIdx === -1 ? userinfo : userinfo.slice(0, colonIdx);
  const rawPassword = colonIdx === -1 ? '' : userinfo.slice(colonIdx + 1);

  const passwordHadUnencodedSpecialChars = /[@:#/?[\]\s]/.test(rawPassword);
  const user = safeDecodeURIComponent(rawUser).trim();
  const password = safeDecodeURIComponent(rawPassword);

  // Pisahkan fragment (#...) dan query (?...) hanya dari bagian setelah host
  const hashIdx = hostAndRest.indexOf('#');
  const beforeHash = hashIdx === -1 ? hostAndRest : hostAndRest.slice(0, hashIdx);
  const queryIdx = beforeHash.indexOf('?');
  const hostPortPath = queryIdx === -1 ? beforeHash : beforeHash.slice(0, queryIdx);
  const queryStr = queryIdx === -1 ? '' : beforeHash.slice(queryIdx + 1);

  const slashIdx = hostPortPath.indexOf('/');
  const hostPort = slashIdx === -1 ? hostPortPath : hostPortPath.slice(0, slashIdx);
  const rawDb = slashIdx === -1 ? '' : hostPortPath.slice(slashIdx + 1);

  let host = '';
  let port = 5432;
  if (hostPort.startsWith('[')) {
    const closeBracket = hostPort.indexOf(']');
    if (closeBracket === -1) {
      throw new DatabaseConfigError('Format host IPv6 pada DATABASE_URL tidak valid.', {
        protocol,
      });
    }
    host = hostPort.slice(1, closeBracket);
    const portPart = hostPort.slice(closeBracket + 1);
    if (portPart.startsWith(':')) {
      const parsedPort = Number(portPart.slice(1));
      if (Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535) {
        port = parsedPort;
      }
    }
  } else {
    const hostColon = hostPort.lastIndexOf(':');
    if (hostColon !== -1) {
      host = hostPort.slice(0, hostColon).trim();
      const parsedPort = Number(hostPort.slice(hostColon + 1));
      if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
        throw new DatabaseConfigError('Port pada DATABASE_URL tidak valid.', { protocol, host });
      }
      port = parsedPort;
    } else {
      host = hostPort.trim();
    }
  }

  if (!host) {
    throw new DatabaseConfigError('Host database pada DATABASE_URL kosong.', { protocol });
  }

  const decodedDb = safeDecodeURIComponent(rawDb).trim().replace(/^\/+|\/+$/g, '');
  const database = decodedDb.length > 0 ? decodedDb : 'postgres';

  const isLocalhost = /^(localhost|127\.0\.0\.1|::1)$/i.test(host);
  const sslDisabled = /(?:^|&)sslmode=disable(?:&|$)/i.test(queryStr);
  const sslEnabled = !isLocalhost && !sslDisabled;
  const isSupabasePooler = /\.pooler\.supabase\.com$/i.test(host);

  const describeInvalidChars = (val: string): string[] => {
    const reasons: string[] = [];
    if (/\s/.test(val)) reasons.push('spasi');
    if (/["']/.test(val)) reasons.push('tanda kutip');
    if (/[/\\]/.test(val)) reasons.push('garis miring ekstra');
    if (/@/.test(val)) reasons.push('simbol @');
    if (/\[|\]/.test(val)) reasons.push('tanda kurung siku [...]');
    if (/:/.test(val)) reasons.push('titik dua (:)');
    if (/[?#]/.test(val)) reasons.push('simbol ? atau #');
    return reasons;
  };

  const userInvalidReasons = !user ? ['kosong'] : describeInvalidChars(user);
  const dbInvalidReasons = describeInvalidChars(database);

  const userHasDot = user.includes('.');
  const userHasInvalidChars = userInvalidReasons.length > 0;
  const userPrefixMatchesPostgres = /^postgres(\.|$)/i.test(user);
  const databaseHasInvalidChars = dbInvalidReasons.length > 0;
  const passwordHasPlaceholder =
    /\[YOUR[-_ ]?PASSWORD\]|\[PASSWORD\]|^YOUR[-_ ]?PASSWORD$/i.test(password.trim());

  const diagnostics = {
    protocol,
    host,
    port,
    userLength: user.length,
    userHasDot,
    userHasInvalidChars,
    userInvalidReasons,
    userPrefixMatchesPostgres,
    databaseLength: database.length,
    databaseHasInvalidChars,
    dbInvalidReasons,
    databaseIsDefaultPostgres: database === 'postgres',
    passwordLength: password.length,
    passwordHasPlaceholder,
    passwordHadUnencodedSpecialChars,
    sslEnabled,
    sanitizedQuotes,
    sanitizedEnvPrefix,
    isSupabasePooler,
  };

  if (passwordHasPlaceholder) {
    throw new DatabaseConfigError(
      'Password pada DATABASE_URL masih berupa placeholder [YOUR-PASSWORD]. Ganti dengan password database Supabase Anda yang asli.',
      diagnostics
    );
  }

  if (userHasInvalidChars) {
    throw new DatabaseConfigError(
      `Format username pada DATABASE_URL tidak valid (terdeteksi: ${userInvalidReasons.join(', ')}). Salin ulang connection string dari Supabase dengan format user "postgres.<PROJECT_REF>".`,
      diagnostics
    );
  }

  if (databaseHasInvalidChars) {
    throw new DatabaseConfigError(
      `Format nama database pada DATABASE_URL tidak valid (terdeteksi: ${dbInvalidReasons.join(', ')}). Nama database Supabase seharusnya "/postgres" tanpa karakter tambahan, spasi, tanda kutip, atau URL lain yang menempel.`,
      diagnostics
    );
  }

  if (isSupabasePooler && !userHasDot) {
    throw new DatabaseConfigError(
      'Format username Supabase Pooler harus menyertakan project ref (contoh: postgres.<PROJECT_REF>), bukan hanya "postgres". Salin ulang Session/Transaction Pooler URI dari Supabase Dashboard.',
      diagnostics
    );
  }

  return {
    config: {
      host,
      port,
      user,
      password,
      database,
      ssl: sslEnabled ? { rejectUnauthorized: false } : false,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    },
    diagnostics,
  };
}

function buildFriendlyDbError(err: unknown, diagnostics?: Record<string, unknown>): Error {
  if (err instanceof DatabaseConfigError) {
    return err;
  }

  const rawMsg = err instanceof Error ? err.message : String(err);
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';

  if (/EINVALIDUSERINFO|Invalid format for user or db_name/i.test(rawMsg) || code === 'EINVALIDUSERINFO') {
    return new DatabaseConfigError(
      'Autentikasi Supabase ditolak (EINVALIDUSERINFO: format username atau nama database tidak valid). Pastikan Anda menyalin URI lengkap dari Supabase → Connect → Session/Transaction Pooler dengan format user "postgres.<PROJECT_REF>" dan nama database "/postgres", tanpa tanda kutip maupun placeholder [YOUR-PASSWORD].',
      diagnostics
    );
  }

  if (/28P01|password authentication failed/i.test(rawMsg) || code === '28P01') {
    return new DatabaseConfigError(
      'Password database Supabase salah (28P01). Periksa kembali password database pada DATABASE_URL atau lakukan Reset Database Password di Supabase.',
      diagnostics
    );
  }

  if (/Tenant or user not found/i.test(rawMsg)) {
    return new DatabaseConfigError(
      'Project/tenant Supabase tidak ditemukan pada region host pooler tersebut. Salin ulang Pooler URI yang sesuai langsung dari dashboard Supabase (host aws-...pooler.supabase.com dan user postgres.<PROJECT_REF>).',
      diagnostics
    );
  }

  if (/ENOTFOUND|EAI_AGAIN/i.test(rawMsg) || code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return new DatabaseConfigError(
      'Host database Supabase tidak dapat dijangkau. Gunakan Connection Pooler URI (Session/Transaction pooler) dari Supabase karena koneksi direct sering menggunakan IPv6.',
      diagnostics
    );
  }

  return err instanceof Error ? err : new Error(rawMsg);
}

export function isDatabaseConfigured(): boolean {
  return getRawConnectionString().length > 0;
}

export function getDatabaseConfigError(): string {
  return 'DATABASE_URL (Supabase PostgreSQL) belum dikonfigurasi pada environment server.';
}

let lastDiagnostics: Record<string, unknown> | undefined;

export function getLastDatabaseDiagnostics(): Record<string, unknown> | undefined {
  return lastDiagnostics;
}

export function getPool(): Pool {
  const rawConnectionString = getRawConnectionString();
  if (!rawConnectionString) {
    throw new DatabaseConfigError(getDatabaseConfigError());
  }

  if (globalThis.__bimbinganPgPool && globalThis.__bimbinganPgPoolKey !== rawConnectionString) {
    const oldPool = globalThis.__bimbinganPgPool;
    globalThis.__bimbinganPgPool = undefined;
    globalThis.__bimbinganPgPoolKey = undefined;
    globalThis.__bimbinganDbInitPromise = undefined;
    oldPool.end().catch(() => {});
  }

  if (!globalThis.__bimbinganPgPool) {
    const parsed = parsePostgresConnectionString(rawConnectionString);
    lastDiagnostics = parsed.diagnostics;

    globalThis.__bimbinganPgPool = new Pool(parsed.config);
    globalThis.__bimbinganPgPoolKey = rawConnectionString;

    globalThis.__bimbinganPgPool.on('error', (err) => {
      console.error('Supabase PostgreSQL pool error:', err.message);
    });
  }

  return globalThis.__bimbinganPgPool;
}

export async function query<R extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<R>> {
  return getPool().query<R>(text, params);
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function ensureDatabaseInitialized(): Promise<void> {
  if (!isDatabaseConfigured()) {
    throw new DatabaseConfigError(getDatabaseConfigError());
  }

  if (!globalThis.__bimbinganDbInitPromise) {
    globalThis.__bimbinganDbInitPromise = runSchemaAndSeed().catch((err) => {
      globalThis.__bimbinganDbInitPromise = undefined;
      const friendly = buildFriendlyDbError(err, lastDiagnostics);
      if (friendly instanceof DatabaseConfigError && friendly.safeDiagnostics) {
        console.error(
          'Database config diagnostics (safe, no secrets):',
          JSON.stringify(friendly.safeDiagnostics)
        );
      }
      throw friendly;
    });
  }

  await globalThis.__bimbinganDbInitPromise;
}

async function runSchemaAndSeed(): Promise<void> {
  const pool = getPool();

  await pool.query(`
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
  `);

  // Kunci akses publik PostgREST/anon Supabase (default-deny); backend server menggunakan koneksi pemilik DB.
  try {
    await pool.query(`
      ALTER TABLE users ENABLE ROW LEVEL SECURITY;
      ALTER TABLE availability_slots ENABLE ROW LEVEL SECURITY;
      ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
      ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
      ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;
      ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
    `);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
    if (code !== '42501') {
      throw err;
    }
  }

  await seedInitialAcademicDataIfEmpty();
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

async function seedInitialAcademicDataIfEmpty(): Promise<void> {
  const countRes = await query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM users WHERE role IN ('dosen', 'mahasiswa')`
  );
  if (Number(countRes.rows[0]?.cnt ?? 0) > 0) {
    return;
  }

  const nowISO = getNowWIBISO();
  const today = getTodayWIBDate();

  await withTransaction(async (client) => {
    const recheck = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM users WHERE role IN ('dosen', 'mahasiswa')`
    );
    if (Number(recheck.rows[0]?.cnt ?? 0) > 0) {
      return;
    }

    const insertUser = async (
      fullName: string,
      email: string,
      role: 'dosen' | 'mahasiswa',
      identifier: string,
      departmentOrField: string,
      roomOrLocation: string
    ): Promise<number> => {
      const res = await client.query<{ id: number }>(
        `INSERT INTO users (full_name, email, password_hash, role, identifier, department_or_field, room_or_location, is_active, created_at)
         VALUES ($1, $2, '', $3, $4, $5, $6, 1, $7)
         RETURNING id`,
        [fullName, email, role, identifier, departmentOrField, roomOrLocation, nowISO]
      );
      return Number(res.rows[0].id);
    };

    const insertSlot = async (
      lecturerId: number,
      dayOfWeek: number,
      startTime: string,
      endTime: string,
      durationMinutes: number
    ) => {
      await client.query(
        `INSERT INTO availability_slots (lecturer_id, day_of_week, start_time, end_time, slot_duration_minutes, is_active, created_at)
         VALUES ($1, $2, $3, $4, $5, 1, $6)`,
        [lecturerId, dayOfWeek, startTime, endTime, durationMinutes, nowISO]
      );
    };

    const insertAppointment = async (
      studentId: number,
      lecturerId: number,
      topic: string,
      consultationDate: string,
      startTime: string,
      endTime: string,
      additionalNotes: string,
      lecturerNotes: string,
      status: string
    ): Promise<number> => {
      const res = await client.query<{ id: number }>(
        `INSERT INTO appointments (student_id, lecturer_id, topic, consultation_date, start_time, end_time, additional_notes, lecturer_notes, status, submitted_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id`,
        [
          studentId,
          lecturerId,
          topic,
          consultationDate,
          startTime,
          endTime,
          additionalNotes,
          lecturerNotes,
          status,
          nowISO,
          nowISO,
        ]
      );
      return Number(res.rows[0].id);
    };

    // 4 Dosen/Guru contoh
    const d1 = await insertUser(
      'Dr. Budi Santoso, M.Kom.',
      'budi.santoso@akademik.ac.id',
      'dosen',
      '198204152008011009',
      'Rekayasa Perangkat Lunak & Pembimbing Skripsi',
      'Gedung Informatika Lt. 2, Ruang 204'
    );
    const d2 = await insertUser(
      'Prof. Dr. Siti Rahmawati, M.Pd.',
      'siti.rahmawati@akademik.ac.id',
      'dosen',
      '197609222003122004',
      'Metodologi Penelitian & Kurikulum Akademik',
      'Gedung Pascasarjana, Ruang 108'
    );
    const d3 = await insertUser(
      'Hendra Wijaya, S.T., M.T.',
      'hendra.wijaya@akademik.ac.id',
      'dosen',
      '0014078803',
      'Sistem Informasi & Arsitektur Basis Data',
      'Laboratorium Komputer Terpadu, Ruang 302'
    );
    const d4 = await insertUser(
      'Ratna Dewi Kusuma, S.Pd., M.Si.',
      'ratna.dewi@akademik.ac.id',
      'dosen',
      '198911032015042002',
      'Bimbingan Akademik & Matematika Terapan',
      'Ruang Konsultasi Akademik, Ruang 105'
    );

    for (const day of [1, 2, 3, 4, 5]) {
      await insertSlot(d1, day, '09:00', '12:00', 60);
      await insertSlot(d1, day, '13:30', '15:30', 60);
    }
    for (const day of [1, 3, 4, 5]) {
      await insertSlot(d2, day, '08:30', '11:30', 60);
      await insertSlot(d2, day, '13:00', '15:00', 60);
    }
    for (const day of [1, 2, 4, 5, 6]) {
      await insertSlot(d3, day, '10:00', '12:00', 30);
      await insertSlot(d3, day, '14:00', '16:00', 60);
    }
    for (const day of [1, 2, 3, 5]) {
      await insertSlot(d4, day, '09:00', '11:30', 30);
      await insertSlot(d4, day, '13:00', '15:00', 60);
    }

    // 3 Mahasiswa/Siswa contoh
    const s1 = await insertUser(
      'Nadia Putri Pratama',
      'nadia.pratama@mahasiswa.ac.id',
      'mahasiswa',
      '2104010084',
      'S1 Teknik Informatika',
      ''
    );
    const s2 = await insertUser(
      'Dimas Aditya Nugroho',
      'dimas.nugroho@mahasiswa.ac.id',
      'mahasiswa',
      '2104010112',
      'S1 Sistem Informasi',
      ''
    );
    const s3 = await insertUser(
      'Alya Kartika Sari',
      'alya.sari@siswa.sch.id',
      'mahasiswa',
      '2024120045',
      'XII IPA 1',
      ''
    );

    const pastDate = addDaysToDate(today, -3);
    const nextMon = nextWeekdayDate(today, 1, 1);
    const nextWed = nextWeekdayDate(today, 3, 1);
    const nextThu = nextWeekdayDate(today, 4, 1);
    const nextFri = nextWeekdayDate(today, 5, 1);

    const a1 = await insertAppointment(
      s1,
      d1,
      'Konsultasi Revisi Bab II Tinjauan Pustaka Skripsi',
      pastDate,
      '09:00',
      '10:00',
      'Membawa draf revisi referensi jurnal 5 tahun terakhir.',
      'Struktur tinjauan pustaka sudah rapi. Lanjutkan ke perancangan metodologi pada Bab III.',
      'selesai'
    );
    const a2 = await insertAppointment(
      s1,
      d1,
      'Review Rancangan Arsitektur Sistem & ERD',
      nextMon,
      '10:00',
      '11:00',
      'Ingin memvalidasi relasi tabel dan skema keamanan autentikasi.',
      'Jadwal disetujui. Silakan bawa diagram ERD dalam format cetak atau PDF.',
      'disetujui'
    );
    const a3 = await insertAppointment(
      s2,
      d3,
      'Bimbingan Optimasi Query Basis Data Tugas Akhir',
      nextWed,
      '14:00',
      '15:00',
      'Perlu arahan indeks tabel untuk laporan akademik skala besar.',
      'Disetujui, kita bahas di Lab Komputer Terpadu Ruang 302.',
      'disetujui'
    );
    const a4 = await insertAppointment(
      s3,
      d4,
      'Konsultasi Rencana Studi & Pemilihan Jurusan Perguruan Tinggi',
      nextThu,
      '09:00',
      '09:30',
      'Diskusi perbandingan minat matematika terapan dan teknik informatika.',
      '',
      'menunggu'
    );
    await insertAppointment(
      s2,
      d2,
      'Pengajuan Proposal Metode Penelitian Kuantitatif',
      nextFri,
      '08:30',
      '09:30',
      'Konsultasi instrumen kuesioner responden mahasiswa.',
      '',
      'menunggu'
    );

    await createNotification(
      s1,
      a2,
      'jadwal_disetujui',
      'Jadwal Bimbingan Disetujui',
      `Dr. Budi Santoso, M.Kom. menyetujui jadwal "Review Rancangan Arsitektur Sistem & ERD" pada ${nextMon} pukul 10:00–11:00 WIB.`,
      client
    );
    await createNotification(
      d4,
      a4,
      'pengajuan_dikirim',
      'Pengajuan Bimbingan Baru',
      `Alya Kartika Sari mengajukan bimbingan untuk tanggal ${nextThu} pukul 09:00–09:30 WIB.`,
      client
    );

    await logActivity(
      s1,
      'Nadia Putri Pratama',
      'mahasiswa',
      'Pengajuan Bimbingan',
      `Mengajukan bimbingan dengan Dr. Budi Santoso, M.Kom. (${nextMon} 10:00–11:00 WIB)`,
      client
    );
    await logActivity(
      d1,
      'Dr. Budi Santoso, M.Kom.',
      'dosen',
      'Persetujuan Jadwal',
      `Menyetujui bimbingan Nadia Putri Pratama (#${a2}) dan menyelesaikan sesi sebelumnya (#${a1})`,
      client
    );
    await logActivity(
      d3,
      'Hendra Wijaya, S.T., M.T.',
      'dosen',
      'Persetujuan Jadwal',
      `Menyetujui bimbingan Dimas Aditya Nugroho (#${a3}) pada ${nextWed} 14:00–15:00 WIB`,
      client
    );
    await logActivity(
      s3,
      'Alya Kartika Sari',
      'mahasiswa',
      'Pengajuan Bimbingan',
      `Mengajukan konsultasi rencana studi dengan Ratna Dewi Kusuma, S.Pd., M.Si. (#${a4})`,
      client
    );
  });
}

export async function logActivity(
  actorId: number | null,
  actorName: string,
  actorRole: string,
  action: string,
  details: string,
  executor?: DbExecutor
): Promise<void> {
  const exec = executor ?? getPool();
  await exec.query(
    `INSERT INTO activity_logs (actor_id, actor_name, actor_role, action, details, created_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [actorId, actorName, actorRole, action, details, getNowWIBISO()]
  );
}

export async function createNotification(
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
  message: string,
  executor?: DbExecutor
): Promise<void> {
  const exec = executor ?? getPool();
  await exec.query(
    `INSERT INTO notifications (user_id, appointment_id, type, title, message, is_read, created_at)
     VALUES ($1, $2, $3, $4, $5, 0, $6)`,
    [userId, appointmentId, type, title, message, getNowWIBISO()]
  );
}
