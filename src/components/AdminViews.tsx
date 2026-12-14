import { FormEvent, useState } from 'react';
import { Edit3, Plus, Search, Trash2, UserCheck, UserX } from 'lucide-react';
import {
  formatDateID,
  formatDateTimeWIB,
  getRoleLabel,
  getStatusLabel,
  getStatusTextClass,
} from '../lib/time';
import type {
  ActivityLog,
  Appointment,
  AppointmentStatus,
  DashboardSummary,
  User,
  UserRole,
} from '../types';

interface AdminDashboardViewProps {
  summary: DashboardSummary | null;
  appointments: Appointment[];
  logs: ActivityLog[];
  onOpenUsers: () => void;
  onOpenSchedules: () => void;
  onOpenLogs: () => void;
}

export function AdminDashboardView({
  summary,
  appointments,
  logs,
  onOpenUsers,
  onOpenSchedules,
  onOpenLogs,
}: AdminDashboardViewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">Panel Administrator BIMBINGAN-KU</p>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A] mt-1">
            Ringkasan Sistem & Pengawasan Akademik
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenSchedules}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
          >
            Pantau Jadwal
          </button>
          <button
            type="button"
            onClick={onOpenUsers}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-lg cursor-pointer"
          >
            Kelola Pengguna
          </button>
        </div>
      </div>

      {/* 4 Required KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Jumlah Mahasiswa / Siswa</p>
          <p className="mt-2 font-display text-2xl font-bold text-[#0B1F3A] tabular-nums">
            {summary?.counts.totalStudents ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Akun peserta didik terdaftar</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Jumlah Dosen / Guru</p>
          <p className="mt-2 font-display text-2xl font-bold text-sky-800 tabular-nums">
            {summary?.counts.totalLecturers ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Tenaga pendidik & pembimbing</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Jumlah Pengajuan Bimbingan</p>
          <p className="mt-2 font-display text-2xl font-bold text-[#0B1F3A] tabular-nums">
            {summary?.counts.totalAppointments ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary?.counts.pendingAppointments ?? 0} menunggu konfirmasi
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Jadwal Telah Disetujui</p>
          <p className="mt-2 font-display text-2xl font-bold text-emerald-700 tabular-nums">
            {summary?.counts.approvedAppointments ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary?.counts.completedAppointments ?? 0} sesi telah selesai
          </p>
        </div>
      </div>

      {/* Two-Column Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#0B1F3A]">
              Jadwal Bimbingan Terbaru
            </h2>
            <button
              type="button"
              onClick={onOpenSchedules}
              className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
            >
              Lihat Semua
            </button>
          </div>
          <div className="divide-y divide-slate-200">
            {appointments.slice(0, 6).map((a) => (
              <div key={a.id} className="p-4 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{a.topic}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {a.student_name} → {a.lecturer_name}
                  </p>
                  <p className="font-mono text-xs text-slate-500 tabular-nums mt-0.5">
                    {formatDateID(a.consultation_date, false)} · {a.start_time}–{a.end_time} WIB
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold whitespace-nowrap shrink-0 ${getStatusTextClass(
                    a.status
                  )}`}
                >
                  {getStatusLabel(a.status)}
                </span>
              </div>
            ))}
            {appointments.length === 0 && (
              <p className="p-6 text-sm text-slate-500 text-center">Belum ada jadwal bimbingan.</p>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#0B1F3A]">
              Aktivitas Aplikasi Terkini
            </h2>
            <button
              type="button"
              onClick={onOpenLogs}
              className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
            >
              Log Lengkap
            </button>
          </div>
          <div className="divide-y divide-slate-200">
            {logs.slice(0, 7).map((log) => (
              <div key={log.id} className="p-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#0B1F3A]">{log.action}</span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {formatDateTimeWIB(log.created_at)}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">{log.details}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Oleh: {log.actor_name} ({log.actor_role})
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

interface AdminUsersViewProps {
  currentAdminId: number;
  users: User[];
  loading: boolean;
  onCreateUser: (payload: {
    full_name: string;
    email: string;
    password: string;
    role: UserRole;
    identifier: string;
    department_or_field: string;
    room_or_location: string;
  }) => Promise<void>;
  onUpdateUser: (
    id: number,
    payload: {
      full_name?: string;
      identifier?: string;
      department_or_field?: string;
      room_or_location?: string;
      is_active?: boolean;
      new_password?: string;
    }
  ) => Promise<void>;
  onDeleteUser: (id: number) => Promise<void>;
}

export function AdminUsersView({
  currentAdminId,
  users,
  loading,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
}: AdminUsersViewProps) {
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  // Form state for create/edit
  const [formRole, setFormRole] = useState<UserRole>('mahasiswa');
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formIdentifier, setFormIdentifier] = useState('');
  const [formDepartment, setFormDepartment] = useState('');
  const [formRoom, setFormRoom] = useState('');

  const filtered = users.filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.full_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.identifier.toLowerCase().includes(q) ||
      u.department_or_field.toLowerCase().includes(q)
    );
  });

  function openCreateModal() {
    setEditingUser(null);
    setFormRole('mahasiswa');
    setFormName('');
    setFormEmail('');
    setFormPassword('');
    setFormIdentifier('');
    setFormDepartment('');
    setFormRoom('');
    setShowCreate(true);
  }

  function openEditModal(u: User) {
    setShowCreate(false);
    setEditingUser(u);
    setFormRole(u.role);
    setFormName(u.full_name);
    setFormEmail(u.email);
    setFormPassword('');
    setFormIdentifier(u.identifier);
    setFormDepartment(u.department_or_field);
    setFormRoom(u.room_or_location);
  }

  async function handleSaveUser(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingUser) {
        await onUpdateUser(editingUser.id, {
          full_name: formName,
          identifier: formIdentifier,
          department_or_field: formDepartment,
          room_or_location: formRoom,
          new_password: formPassword.trim() ? formPassword : undefined,
        });
        setEditingUser(null);
      } else {
        await onCreateUser({
          full_name: formName,
          email: formEmail,
          password: formPassword,
          role: formRole,
          identifier: formIdentifier,
          department_or_field: formDepartment,
          room_or_location: formRoom,
        });
        setShowCreate(false);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Pengelolaan Pengguna</h1>
          <p className="text-sm text-slate-500 mt-1">
            Kelola akun mahasiswa/siswa, dosen/guru, status aktivasi, serta pengaturan kata sandi.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-lg whitespace-nowrap self-start md:self-auto cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Pengguna</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ['all', 'Semua'],
                ['mahasiswa', 'Mahasiswa / Siswa'],
                ['dosen', 'Dosen / Guru'],
                ['admin', 'Admin'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setRoleFilter(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  roleFilter === val
                    ? 'bg-[#0B1F3A] text-white'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, email, NIM/NIP..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nama & Email</th>
                  <th className="py-3 px-4">Peran</th>
                  <th className="py-3 px-4">NIM / NIP & Bidang</th>
                  <th className="py-3 px-4">Status Akun</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-900">{u.full_name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs font-medium text-slate-700">
                      {getRoleLabel(u.role)}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-mono text-xs text-slate-700">{u.identifier || '—'}</p>
                      <p className="text-xs text-slate-500">{u.department_or_field || '—'}</p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          u.is_active ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {u.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                      {!u.has_password && (
                        <p className="text-[11px] text-amber-700 mt-0.5">
                          Kata sandi belum diatur
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          title="Edit pengguna atau atur kata sandi"
                          className="p-1.5 text-slate-600 hover:text-[#0B1F3A] hover:bg-slate-100 rounded-md cursor-pointer"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        {u.id !== currentAdminId && (
                          <>
                            <button
                              type="button"
                              onClick={() => onUpdateUser(u.id, { is_active: !Boolean(u.is_active) })}
                              title={u.is_active ? 'Nonaktifkan akun' : 'Aktifkan akun'}
                              className="p-1.5 text-slate-600 hover:text-sky-700 hover:bg-slate-100 rounded-md cursor-pointer"
                            >
                              {u.is_active ? (
                                <UserX className="h-4 w-4" />
                              ) : (
                                <UserCheck className="h-4 w-4" />
                              )}
                            </button>
                            {confirmDeleteId === u.id ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteUser(u.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                              >
                                Hapus?
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(u.id)}
                                title="Hapus pengguna"
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {(showCreate || editingUser) && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="font-display text-lg font-bold text-[#0B1F3A]">
              {editingUser ? `Edit Pengguna — ${editingUser.full_name}` : 'Tambah Pengguna Baru'}
            </h3>
            <form onSubmit={handleSaveUser} className="mt-4 space-y-4">
              {!editingUser && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Peran</label>
                  <select
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="mahasiswa">Mahasiswa / Siswa</option>
                    <option value="dosen">Dosen / Guru</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {!editingUser && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    {formRole === 'mahasiswa' ? 'NIM / NIS' : 'NIP / NIDN'}
                  </label>
                  <input
                    type="text"
                    value={formIdentifier}
                    onChange={(e) => setFormIdentifier(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    {formRole === 'mahasiswa' ? 'Program Studi / Kelas' : 'Bidang Keahlian / Mapel'}
                  </label>
                  <input
                    type="text"
                    value={formDepartment}
                    onChange={(e) => setFormDepartment(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {formRole === 'dosen' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Ruang / Lokasi Bimbingan
                  </label>
                  <input
                    type="text"
                    value={formRoom}
                    onChange={(e) => setFormRoom(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {editingUser
                    ? 'Atur Kata Sandi Baru (kosongkan jika tidak diubah)'
                    : 'Password (minimal 6 karakter)'}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  minLength={editingUser ? undefined : 6}
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  placeholder={editingUser ? 'Isi untuk mengatur/reset password' : 'Minimal 6 karakter'}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreate(false);
                    setEditingUser(null);
                  }}
                  className="px-4 py-2 text-sm text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

interface AdminSchedulesViewProps {
  appointments: Appointment[];
  loading: boolean;
  onCancelAppointment: (id: number, reason: string) => Promise<void>;
}

export function AdminSchedulesView({
  appointments,
  loading,
  onCancelAppointment,
}: AdminSchedulesViewProps) {
  const [filter, setFilter] = useState<'all' | AppointmentStatus>('all');
  const [search, setSearch] = useState('');

  const filtered = appointments.filter((a) => {
    if (filter !== 'all' && a.status !== filter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      a.student_name.toLowerCase().includes(q) ||
      a.lecturer_name.toLowerCase().includes(q) ||
      a.topic.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
          Pemantauan Seluruh Jadwal Bimbingan
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Pantau seluruh pengajuan, jadwal disetujui, serta riwayat konsultasi lintas dosen dan
          mahasiswa.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ['all', 'Semua'],
                ['menunggu', 'Menunggu'],
                ['disetujui', 'Disetujui'],
                ['selesai', 'Selesai'],
                ['ditolak', 'Ditolak'],
                ['dibatalkan', 'Dibatalkan'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilter(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  filter === val
                    ? 'bg-[#0B1F3A] text-white'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari mahasiswa, dosen, topik..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Mahasiswa / Siswa</th>
                  <th className="py-3 px-4">Dosen / Guru</th>
                  <th className="py-3 px-4">Topik</th>
                  <th className="py-3 px-4">Jadwal (WIB)</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/80 align-top">
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-500 tabular-nums">
                      #{a.id}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-900">{a.student_name}</p>
                      <p className="text-xs text-slate-500">{a.student_identifier}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-900">{a.lecturer_name}</p>
                      <p className="text-xs text-slate-500">{a.lecturer_field}</p>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <p className="text-slate-800">{a.topic}</p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="text-slate-800">{formatDateID(a.consultation_date, false)}</p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums">
                        {a.start_time}–{a.end_time} WIB
                      </p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`text-xs font-semibold ${getStatusTextClass(a.status)}`}>
                        {getStatusLabel(a.status)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {(a.status === 'menunggu' || a.status === 'disetujui') && (
                        <button
                          type="button"
                          onClick={() => onCancelAppointment(a.id, 'Dibatalkan oleh Administrator')}
                          className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                        >
                          Batalkan
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminActivityView({
  logs,
  loading,
}: {
  logs: ActivityLog[];
  loading: boolean;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
          Pemantauan Aktivitas Aplikasi
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Catatan kronologis setiap aksi login, registrasi, pengajuan, persetujuan, dan perubahan
          data pengguna (WIB).
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Waktu (WIB)</th>
                  <th className="py-3 px-4">Pengguna</th>
                  <th className="py-3 px-4">Aktivitas</th>
                  <th className="py-3 px-4">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {formatDateTimeWIB(log.created_at)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-medium text-slate-900">{log.actor_name}</span>
                      <span className="text-xs text-slate-500 ml-1.5">({log.actor_role})</span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-medium text-[#0B1F3A]">
                      {log.action}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
