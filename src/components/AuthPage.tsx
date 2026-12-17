import { FormEvent, useState } from 'react';
import { ArrowLeft, Clock, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { useWIBClock } from '../lib/time';
import type { AuthStatusResponse, User } from '../types';
import { BrandMark } from './BrandMark';

type AuthMode = 'login' | 'register' | 'setup-admin';

interface AuthPageProps {
  initialMode: 'login' | 'register';
  authStatus: AuthStatusResponse | null;
  onBackHome: () => void;
  onAuthenticated: (token: string, user: User) => void;
}

export function AuthPage({
  initialMode,
  authStatus,
  onBackHome,
  onAuthenticated,
}: AuthPageProps) {
  const clock = useWIBClock();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register state
  const [regRole, setRegRole] = useState<'mahasiswa' | 'dosen'>('mahasiswa');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regIdentifier, setRegIdentifier] = useState('');
  const [regDepartment, setRegDepartment] = useState('');
  const [regRoom, setRegRoom] = useState('');

  // First-run Admin Setup state
  const [adminName, setAdminName] = useState('Administrator Akademik');
  const [adminEmail, setAdminEmail] = useState('admin@bimbinganku.ac.id');
  const [adminPassword, setAdminPassword] = useState('');

  const canSetupAdmin = authStatus ? !authStatus.adminConfigured : false;

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanedEmail = loginEmail.trim().toLowerCase();
    if (!cleanedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanedEmail)) {
      setError('Masukkan alamat email yang valid (contoh: nama@kampus.ac.id).');
      return;
    }
    if (!loginPassword) {
      setError('Password wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: { email: cleanedEmail, password: loginPassword },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanedName = regName.trim();
    const cleanedEmail = regEmail.trim().toLowerCase();
    const cleanedIdentifier = regIdentifier.trim();
    const cleanedDepartment = regDepartment.trim();
    const cleanedRoom = regRoom.trim();

    if (cleanedName.length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (!cleanedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanedEmail)) {
      setError('Format email tidak valid. Pastikan tidak ada spasi atau kesalahan ketik.');
      return;
    }
    if (regPassword.length < 6) {
      setError('Password minimal 6 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: {
          full_name: cleanedName,
          email: cleanedEmail,
          password: regPassword,
          role: regRole,
          identifier: cleanedIdentifier,
          department_or_field: cleanedDepartment,
          room_or_location: cleanedRoom,
        },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mendaftarkan akun.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSetupAdmin(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanedName = adminName.trim();
    const cleanedEmail = adminEmail.trim().toLowerCase();
    if (cleanedName.length < 2) {
      setError('Nama administrator minimal 2 karakter.');
      return;
    }
    if (!cleanedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanedEmail)) {
      setError('Format email administrator tidak valid.');
      return;
    }
    if (adminPassword.length < 8) {
      setError('Kata sandi administrator minimal 8 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/setup-admin', {
        method: 'POST',
        body: {
          full_name: cleanedName,
          email: cleanedEmail,
          password: adminPassword,
        },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengaktifkan akun administrator.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 grid grid-cols-1 lg:grid-cols-12">
      {/* Left Institutional Navy Panel */}
      <aside className="lg:col-span-5 bg-[#0B1F3A] text-white p-8 sm:p-12 flex flex-col justify-between">
        <div>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm text-sky-200 hover:text-white transition-colors mb-10 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Beranda</span>
          </button>

          <BrandMark inverted />

          <h1 className="mt-8 font-display text-2xl sm:text-3xl font-bold leading-snug tracking-tight">
            Sistem Informasi Penjadwalan Bimbingan & Konsultasi Akademik
          </h1>

          <p className="mt-4 text-sm text-slate-300 leading-relaxed max-w-md">
            Masuk untuk mengajukan jadwal konsultasi, mengatur jam ketersediaan, atau memantau
            seluruh aktivitas bimbingan dalam satu basis data terpadu.
          </p>

          <div className="mt-10 pt-8 border-t border-white/15 space-y-4 text-sm text-slate-200">
            <div>
              <p className="font-semibold text-white">Mahasiswa / Siswa</p>
              <p className="text-xs text-slate-300 mt-0.5">
                Daftar akun baru untuk langsung memilih dosen/guru dan mengajukan jadwal bimbingan.
              </p>
            </div>
            <div>
              <p className="font-semibold text-white">Dosen / Guru</p>
              <p className="text-xs text-slate-300 mt-0.5">
                Atur hari dan jam ketersediaan, konfirmasi pengajuan, serta berikan catatan akademik.
              </p>
            </div>
            <div>
              <p className="font-semibold text-white">Administrator</p>
              <p className="text-xs text-slate-300 mt-0.5">
                Kelola akun pengguna, pantau seluruh jadwal bimbingan, dan audit aktivitas sistem.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/15 flex items-center justify-between text-xs text-sky-200/90">
          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
            <Clock className="h-3.5 w-3.5" />
            {clock.time} WIB
          </span>
          <span>{clock.dateShort}</span>
        </div>
      </aside>

      {/* Right Form Area */}
      <main className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          {/* Segmented Mode Switcher */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-7">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-[#0B1F3A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-[#0B1F3A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Registrasi
            </button>
            {canSetupAdmin && (
              <button
                type="button"
                onClick={() => {
                  setMode('setup-admin');
                  setError(null);
                }}
                className={`flex-1 py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'setup-admin'
                    ? 'bg-white text-[#0B1F3A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Aktivasi Admin
              </button>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {error}
            </div>
          )}

          {/* LOGIN FORM */}
          {mode === 'login' && (
            <form onSubmit={handleLogin} noValidate className="space-y-4">
              <div className="mb-5">
                <h2 className="font-display text-xl font-bold text-[#0B1F3A]">Masuk ke BIMBINGAN-KU</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Gunakan email dan password akun Mahasiswa/Siswa, Dosen/Guru, atau Admin Anda.
                </p>
              </div>

              <div>
                <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  required
                  autoComplete="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="nama@kampus.ac.id"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Masukkan password Anda"
                    className="w-full rounded-lg border border-slate-300 bg-white pl-3.5 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {submitting ? 'Memverifikasi...' : 'Login'}
              </button>

              <p className="pt-2 text-center text-xs text-slate-600">
                Belum punya akun?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className="font-semibold text-sky-700 hover:underline cursor-pointer"
                >
                  Daftar akun baru di sini
                </button>
              </p>

              {canSetupAdmin && (
                <div className="pt-4 mt-4 border-t border-slate-200 text-xs text-slate-600 flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
                  <p>
                    Belum ada akun Administrator yang diaktifkan. Pilih tab{' '}
                    <button
                      type="button"
                      onClick={() => setMode('setup-admin')}
                      className="font-semibold text-sky-700 hover:underline cursor-pointer"
                    >
                      Aktivasi Admin
                    </button>{' '}
                    untuk menetapkan kata sandi administrator pertama secara aman.
                  </p>
                </div>
              )}
            </form>
          )}

          {/* REGISTER FORM */}
          {mode === 'register' && (
            <form onSubmit={handleRegister} noValidate className="space-y-4">
              <div className="mb-4">
                <h2 className="font-display text-xl font-bold text-[#0B1F3A]">Registrasi Akun Baru</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Pilih jenis akun Anda dan lengkapi data untuk langsung masuk ke sistem.
                </p>
              </div>

              <div>
                <span className="block text-sm font-medium text-slate-700 mb-1.5">Jenis Akun</span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRegRole('mahasiswa')}
                    className={`py-2.5 px-3 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                      regRole === 'mahasiswa'
                        ? 'border-sky-600 bg-sky-50 text-[#0B1F3A]'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    Mahasiswa / Siswa
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegRole('dosen')}
                    className={`py-2.5 px-3 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                      regRole === 'dosen'
                        ? 'border-sky-600 bg-sky-50 text-[#0B1F3A]'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    Dosen / Guru
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Nama Lengkap
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder={
                    regRole === 'mahasiswa' ? 'Contoh: Raka Pratama Putra' : 'Contoh: Dr. Andi Wijaya, M.Kom.'
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="reg-id" className="block text-sm font-medium text-slate-700 mb-1.5">
                    {regRole === 'mahasiswa' ? 'NIM / NIS (Opsional)' : 'NIP / NIDN (Opsional)'}
                  </label>
                  <input
                    id="reg-id"
                    type="text"
                    value={regIdentifier}
                    onChange={(e) => setRegIdentifier(e.target.value)}
                    placeholder={regRole === 'mahasiswa' ? '2204010015' : '198501012010121001'}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                  />
                </div>

                <div>
                  <label htmlFor="reg-dept" className="block text-sm font-medium text-slate-700 mb-1.5">
                    {regRole === 'mahasiswa' ? 'Prodi / Kelas (Opsional)' : 'Bidang / Mapel (Opsional)'}
                  </label>
                  <input
                    id="reg-dept"
                    type="text"
                    value={regDepartment}
                    onChange={(e) => setRegDepartment(e.target.value)}
                    placeholder={regRole === 'mahasiswa' ? 'S1 Informatika / XII IPA 2' : 'Sistem Informasi / Matematika'}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                  />
                </div>
              </div>

              {regRole === 'dosen' && (
                <div>
                  <label htmlFor="reg-room" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Ruang / Lokasi Konsultasi (Opsional)
                  </label>
                  <input
                    id="reg-room"
                    type="text"
                    value={regRoom}
                    onChange={(e) => setRegRoom(e.target.value)}
                    placeholder="Contoh: Gedung Fakultas Lt. 2, Ruang 201"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                  />
                </div>
              )}

              <div>
                <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Email
                </label>
                <input
                  id="reg-email"
                  type="email"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  required
                  autoComplete="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="nama@institusi.ac.id"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                />
              </div>

              <div>
                <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Password (minimal 6 karakter)
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Buat password yang aman"
                    className="w-full rounded-lg border border-slate-300 bg-white pl-3.5 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {submitting ? 'Mendaftarkan Akun...' : 'Daftar & Masuk'}
              </button>

              <p className="pt-2 text-center text-xs text-slate-600">
                Sudah punya akun?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className="font-semibold text-sky-700 hover:underline cursor-pointer"
                >
                  Login di sini
                </button>
              </p>
            </form>
          )}

          {/* FIRST-RUN ADMIN SETUP */}
          {mode === 'setup-admin' && canSetupAdmin && (
            <form onSubmit={handleSetupAdmin} noValidate className="space-y-4">
              <div className="mb-4">
                <h2 className="font-display text-xl font-bold text-[#0B1F3A]">
                  Aktivasi Administrator Pertama
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  Tetapkan email dan kata sandi administrator utama. Formulir ini hanya tersedia
                  satu kali dan otomatis terkunci setelah akun admin dibuat.
                </p>
              </div>

              <div>
                <label htmlFor="admin-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Nama Administrator
                </label>
                <input
                  id="admin-name"
                  type="text"
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                />
              </div>

              <div>
                <label htmlFor="admin-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Email Administrator
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                />
              </div>

              <div>
                <label htmlFor="admin-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Kata Sandi Administrator (minimal 8 karakter)
                </label>
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Buat kata sandi administrator yang kuat"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 py-2.5 px-4 text-sm font-semibold text-white bg-sky-700 hover:bg-sky-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {submitting ? 'Mengaktifkan Administrator...' : 'Aktifkan Akun Administrator'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
