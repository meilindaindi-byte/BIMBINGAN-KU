import { useState } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  Clock,
  MapPin,
  Search,
  XCircle,
} from 'lucide-react';
import {
  DAY_NAMES_ID,
  formatDateID,
  getStatusLabel,
  getStatusTextClass,
} from '../lib/time';
import type {
  Appointment,
  AppointmentStatus,
  DashboardSummary,
  LecturerProfile,
  User,
} from '../types';

interface StudentDashboardViewProps {
  user: User;
  summary: DashboardSummary | null;
  appointments: Appointment[];
  loading: boolean;
  onStartBooking: () => void;
  onOpenHistory: () => void;
  onOpenCalendar: () => void;
  onCancelAppointment: (id: number, reason: string) => Promise<void>;
}

export function StudentDashboardView({
  user,
  summary,
  appointments,
  loading,
  onStartBooking,
  onOpenHistory,
  onOpenCalendar,
  onCancelAppointment,
}: StudentDashboardViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | AppointmentStatus>('all');
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const filtered = appointments.filter((a) =>
    statusFilter === 'all' ? true : a.status === statusFilter
  );

  async function submitCancel(id: number) {
    setBusyId(id);
    try {
      await onCancelAppointment(id, cancelReason);
      setCancellingId(null);
      setCancelReason('');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">
            Mahasiswa / Siswa
            {user.identifier ? ` · ${user.identifier}` : ''}
            {user.department_or_field ? ` · ${user.department_or_field}` : ''}
          </p>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A] mt-1">
            Halo, {user.full_name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenHistory}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Riwayat Konsultasi
          </button>
          <button
            type="button"
            onClick={onStartBooking}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <CalendarPlus className="h-4 w-4" />
            <span>Buat Janji Bimbingan</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Pengajuan</p>
          <p className="mt-2 font-display text-2xl font-bold text-[#0B1F3A] tabular-nums">
            {summary?.counts.totalAppointments ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Seluruh pengajuan Anda</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Menunggu Konfirmasi</p>
          <p className="mt-2 font-display text-2xl font-bold text-amber-700 tabular-nums">
            {summary?.counts.pendingAppointments ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Sedang ditinjau dosen/guru</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Jadwal Disetujui</p>
          <p className="mt-2 font-display text-2xl font-bold text-emerald-700 tabular-nums">
            {summary?.counts.approvedAppointments ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Tercatat di kalender aktif</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Konsultasi Selesai</p>
          <p className="mt-2 font-display text-2xl font-bold text-sky-800 tabular-nums">
            {summary?.counts.completedAppointments ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Tersimpan di riwayat</p>
        </div>
      </div>

      {/* Next Approved Consultation Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <h2 className="font-display text-base font-bold text-[#0B1F3A]">
            Jadwal Konsultasi Berikutnya
          </h2>
          <button
            type="button"
            onClick={onOpenCalendar}
            className="text-xs font-semibold text-sky-700 hover:underline self-start sm:self-auto cursor-pointer"
          >
            Lihat di Kalender Interaktif
          </button>
        </div>

        {summary?.nextAppointment ? (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            <div className="md:col-span-8 space-y-1.5">
              <p className="text-xs font-medium text-emerald-700">Disetujui</p>
              <h3 className="font-display text-lg font-semibold text-[#0B1F3A]">
                {summary.nextAppointment.topic}
              </h3>
              <p className="text-sm text-slate-600">
                Pembimbing:{' '}
                <span className="font-medium text-slate-900">
                  {summary.nextAppointment.lecturer_name}
                </span>
                {summary.nextAppointment.lecturer_room
                  ? ` · ${summary.nextAppointment.lecturer_room}`
                  : ''}
              </p>
              {summary.nextAppointment.lecturer_notes && (
                <p className="text-sm text-slate-600 pt-2">
                  Catatan dosen/guru: “{summary.nextAppointment.lecturer_notes}”
                </p>
              )}
            </div>
            <div className="md:col-span-4 bg-sky-50/70 border border-sky-100 rounded-lg p-4 space-y-1.5">
              <p className="text-xs font-medium text-sky-900 flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5" />
                <span>{formatDateID(summary.nextAppointment.consultation_date)}</span>
              </p>
              <p className="font-mono text-sm font-semibold text-[#0B1F3A] tabular-nums flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-sky-700" />
                <span>
                  {summary.nextAppointment.start_time} – {summary.nextAppointment.end_time} WIB
                </span>
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-2">
            <div>
              <p className="text-sm font-medium text-slate-800">
                Belum ada jadwal konsultasi yang disetujui mendatang.
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih dosen atau guru pembimbing lalu tentukan slot waktu WIB yang masih tersedia.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartBooking}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-lg transition-colors whitespace-nowrap self-start cursor-pointer"
            >
              Ajukan Sekarang
            </button>
          </div>
        )}
      </section>

      {/* Latest Submissions Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#0B1F3A]">
              Daftar Pengajuan Bimbingan Anda
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pantau status konfirmasi dan catatan dari dosen atau guru pembimbing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', 'Semua'],
                ['menunggu', 'Menunggu'],
                ['disetujui', 'Disetujui'],
                ['selesai', 'Selesai'],
                ['ditolak', 'Ditolak'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === val
                    ? 'bg-white text-[#0B1F3A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              Belum ada data pengajuan untuk filter ini.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Klik tombol Buat Janji Bimbingan untuk mengajukan konsultasi baru.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Dosen / Guru</th>
                  <th className="py-3 px-4">Topik Bimbingan</th>
                  <th className="py-3 px-4">Tanggal & Jam (WIB)</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Catatan Pembimbing</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((appt) => (
                  <tr key={appt.id} className="hover:bg-slate-50/80 align-top">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-900">{appt.lecturer_name}</p>
                      <p className="text-xs text-slate-500">{appt.lecturer_field}</p>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <p className="font-medium text-slate-900">{appt.topic}</p>
                      {appt.additional_notes && (
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                          {appt.additional_notes}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="text-slate-800">{formatDateID(appt.consultation_date, false)}</p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums mt-0.5">
                        {appt.start_time} – {appt.end_time} WIB
                      </p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`text-xs font-semibold ${getStatusTextClass(appt.status)}`}>
                        {getStatusLabel(appt.status)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs text-xs text-slate-600">
                      {appt.lecturer_notes || <span className="text-slate-400">Belum ada catatan</span>}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {(appt.status === 'menunggu' || appt.status === 'disetujui') && (
                        <>
                          {cancellingId === appt.id ? (
                            <div className="flex flex-col items-end gap-1.5 min-w-[190px]">
                              <input
                                type="text"
                                value={cancelReason}
                                onChange={(e) => setCancelReason(e.target.value)}
                                placeholder="Alasan pembatalan (opsional)"
                                className="w-full text-xs border border-slate-300 rounded px-2 py-1 focus:outline-none focus:border-sky-600"
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setCancellingId(null)}
                                  className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                                >
                                  Batal
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === appt.id}
                                  onClick={() => submitCancel(appt.id)}
                                  className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer disabled:opacity-60"
                                >
                                  Konfirmasi Batal
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setCancellingId(appt.id)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:text-red-800 cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Batalkan</span>
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

interface LecturerDirectoryViewProps {
  lecturers: LecturerProfile[];
  loading: boolean;
  onSelectLecturerToBook: (lecturerId: number) => void;
}

export function LecturerDirectoryView({
  lecturers,
  loading,
  onSelectLecturerToBook,
}: LecturerDirectoryViewProps) {
  const [query, setQuery] = useState('');

  const filtered = lecturers.filter((l) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      l.full_name.toLowerCase().includes(q) ||
      l.department_or_field.toLowerCase().includes(q) ||
      l.identifier.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
            Daftar Dosen & Guru Pembimbing
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Lihat jadwal ketersediaan setiap dosen atau guru lalu langsung ajukan bimbingan.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama atau bidang keahlian..."
            className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20"
          />
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-44 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            Tidak ditemukan dosen/guru yang sesuai dengan pencarian.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((lecturer) => (
            <article
              key={lecturer.id}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4"
            >
              <div>
                <p className="text-xs text-slate-500">
                  {lecturer.identifier ? `NIP/NIDN ${lecturer.identifier}` : 'Tenaga Pendidik'}
                </p>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A] mt-1">
                  {lecturer.full_name}
                </h2>
                <p className="text-sm text-sky-800 font-medium mt-0.5">
                  {lecturer.department_or_field}
                </p>
                {lecturer.room_or_location && (
                  <p className="text-xs text-slate-500 mt-2 flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{lecturer.room_or_location}</span>
                  </p>
                )}

                <div className="mt-4 pt-4 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-700 mb-2">
                    Jadwal Ketersediaan (WIB)
                  </p>
                  {lecturer.availability_slots.length === 0 ? (
                    <p className="text-xs text-slate-400">Belum mengatur jadwal ketersediaan.</p>
                  ) : (
                    <div className="space-y-1 text-xs text-slate-600">
                      {lecturer.active_days.map((dow) => {
                        const daySlots = lecturer.availability_slots.filter(
                          (s) => s.day_of_week === dow
                        );
                        return (
                          <div key={dow} className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-700">{DAY_NAMES_ID[dow]}</span>
                            <span className="font-mono tabular-nums text-slate-600">
                              {daySlots.map((s) => `${s.start_time}–${s.end_time}`).join(', ')}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onSelectLecturerToBook(lecturer.id)}
                  disabled={lecturer.availability_slots.length === 0}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                >
                  {lecturer.availability_slots.length > 0
                    ? 'Ajukan Bimbingan'
                    : 'Jadwal Belum Tersedia'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
