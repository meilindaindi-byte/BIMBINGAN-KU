import { FormEvent, useState } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  MessageSquarePlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  DAY_NAMES_ID,
  formatDateID,
  formatDateTimeWIB,
  getStatusLabel,
  getStatusTextClass,
} from '../lib/time';
import type {
  Appointment,
  AppointmentStatus,
  AvailabilitySlot,
  DashboardSummary,
  User,
} from '../types';

interface LecturerDashboardViewProps {
  user: User;
  summary: DashboardSummary | null;
  appointments: Appointment[];
  loading: boolean;
  onOpenAvailability: () => void;
  onOpenCalendar: () => void;
  onOpenAllRequests: () => void;
  onDecision: (
    id: number,
    decision: 'disetujui' | 'ditolak' | 'selesai',
    notes: string
  ) => Promise<void>;
  onSaveNotes: (id: number, notes: string) => Promise<void>;
}

export function LecturerDashboardView({
  user,
  summary,
  appointments,
  loading,
  onOpenAvailability,
  onOpenCalendar,
  onOpenAllRequests,
  onDecision,
  onSaveNotes,
}: LecturerDashboardViewProps) {
  const [actionModal, setActionModal] = useState<{
    appointment: Appointment;
    mode: 'disetujui' | 'ditolak' | 'selesai' | 'notes';
  } | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const todayWIB = summary?.todayWIB ?? '';
  const todayApproved = appointments
    .filter((a) => a.status === 'disetujui' && a.consultation_date === todayWIB)
    .sort((a, b) => a.start_time.localeCompare(b.start_time));

  const pendingList = appointments.filter((a) => a.status === 'menunggu');

  function openModal(
    appointment: Appointment,
    mode: 'disetujui' | 'ditolak' | 'selesai' | 'notes'
  ) {
    setNoteInput(appointment.lecturer_notes || '');
    setActionModal({ appointment, mode });
  }

  async function handleConfirmModal(e: FormEvent) {
    e.preventDefault();
    if (!actionModal) return;
    setSubmitting(true);
    try {
      if (actionModal.mode === 'notes') {
        await onSaveNotes(actionModal.appointment.id, noteInput);
      } else {
        await onDecision(actionModal.appointment.id, actionModal.mode, noteInput);
      }
      setActionModal(null);
      setNoteInput('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">
            Dosen / Guru
            {user.identifier ? ` · ${user.identifier}` : ''}
            {user.department_or_field ? ` · ${user.department_or_field}` : ''}
          </p>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A] mt-1">
            Selamat Datang, {user.full_name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenCalendar}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Kalender Konsultasi
          </button>
          <button
            type="button"
            onClick={onOpenAvailability}
            className="px-4 py-2 text-sm font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Pengaturan Ketersediaan
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Permintaan Menunggu</p>
          <p className="mt-2 font-display text-2xl font-bold text-amber-700 tabular-nums">
            {summary?.counts.pendingAppointments ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Memerlukan konfirmasi Anda</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Jadwal Disetujui</p>
          <p className="mt-2 font-display text-2xl font-bold text-emerald-700 tabular-nums">
            {summary?.counts.approvedAppointments ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Terkunci di kalender aktif</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Jadwal Hari Ini (WIB)</p>
          <p className="mt-2 font-display text-2xl font-bold text-[#0B1F3A] tabular-nums">
            {summary?.counts.todayAppointments ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {todayWIB ? formatDateID(todayWIB, false) : 'Hari ini'}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Sesi Selesai</p>
          <p className="mt-2 font-display text-2xl font-bold text-sky-800 tabular-nums">
            {summary?.counts.completedAppointments ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Tercatat di riwayat bimbingan</p>
        </div>
      </div>

      {/* Today's Consultation Schedule */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <h2 className="font-display text-base font-bold text-[#0B1F3A]">
            Jadwal Konsultasi Hari Ini
          </h2>
          <span className="text-xs text-slate-500">
            {todayWIB ? formatDateID(todayWIB) : 'Waktu Indonesia Barat'}
          </span>
        </div>

        {todayApproved.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            Tidak ada jadwal bimbingan yang disetujui untuk hari ini.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100">
            {todayApproved.map((appt) => (
              <div
                key={appt.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-sky-800 tabular-nums">
                      {appt.start_time} – {appt.end_time} WIB
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-800">{appt.student_name}</span>
                    {appt.student_identifier && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{appt.student_identifier}</span>
                      </>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-[#0B1F3A] mt-1">{appt.topic}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openModal(appt, 'notes')}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
                  >
                    Catatan
                  </button>
                  <button
                    type="button"
                    onClick={() => openModal(appt, 'selesai')}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg cursor-pointer"
                  >
                    Tandai Selesai
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Pending Requests Requiring Action */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#0B1F3A]">
              Daftar Pengajuan Terbaru (Menunggu Konfirmasi)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Setujui atau tolak permintaan bimbingan yang masuk dari mahasiswa/siswa.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAllRequests}
            className="text-xs font-semibold text-sky-700 hover:underline whitespace-nowrap cursor-pointer"
          >
            Lihat Semua Pengajuan
          </button>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : pendingList.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              Tidak ada pengajuan baru yang menunggu konfirmasi.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Semua permintaan bimbingan telah diproses atau belum ada pengajuan masuk.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Mahasiswa / Siswa</th>
                  <th className="py-3 px-4">Topik Konsultasi</th>
                  <th className="py-3 px-4">Jadwal Diajukan (WIB)</th>
                  <th className="py-3 px-4 text-right">Keputusan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {pendingList.map((appt) => (
                  <tr key={appt.id} className="hover:bg-slate-50/80 align-top">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-900">{appt.student_name}</p>
                      <p className="text-xs text-slate-500">
                        {appt.student_identifier}
                        {appt.student_department ? ` · ${appt.student_department}` : ''}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 max-w-sm">
                      <p className="font-medium text-slate-900">{appt.topic}</p>
                      {appt.additional_notes && (
                        <p className="text-xs text-slate-500 mt-0.5">{appt.additional_notes}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="text-slate-800">{formatDateID(appt.consultation_date, false)}</p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums mt-0.5">
                        {appt.start_time} – {appt.end_time} WIB
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openModal(appt, 'disetujui')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Setujui</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openModal(appt, 'ditolak')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-700 bg-white hover:bg-red-50 border border-red-200 rounded-lg cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Tolak</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Decision / Note Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <h3 className="font-display text-lg font-bold text-[#0B1F3A]">
              {actionModal.mode === 'disetujui'
                ? 'Setujui Jadwal Bimbingan'
                : actionModal.mode === 'ditolak'
                ? 'Tolak Pengajuan Bimbingan'
                : actionModal.mode === 'selesai'
                ? 'Tandai Konsultasi Selesai'
                : 'Berikan Catatan untuk Mahasiswa/Siswa'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {actionModal.appointment.student_name} ·{' '}
              {formatDateID(actionModal.appointment.consultation_date, false)} (
              {actionModal.appointment.start_time}–{actionModal.appointment.end_time} WIB)
            </p>
            <p className="text-sm font-medium text-slate-800 mt-3">
              {actionModal.appointment.topic}
            </p>

            <form onSubmit={handleConfirmModal} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="lecturer-note-input"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  {actionModal.mode === 'ditolak'
                    ? 'Alasan Penolakan / Saran Jadwal Lain'
                    : 'Catatan untuk Mahasiswa / Siswa'}
                </label>
                <textarea
                  id="lecturer-note-input"
                  rows={3}
                  required={actionModal.mode === 'notes' || actionModal.mode === 'ditolak'}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder={
                    actionModal.mode === 'disetujui'
                      ? 'Contoh: Silakan membawa draf revisi terbaru ke ruang dosen.'
                      : actionModal.mode === 'ditolak'
                      ? 'Contoh: Mohon ajukan kembali di hari Kamis karena ada rapat jurusan.'
                      : 'Tulis ringkasan arahan atau tindak lanjut konsultasi...'
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setActionModal(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-4 py-2 text-sm font-semibold text-white rounded-lg cursor-pointer disabled:opacity-60 ${
                    actionModal.mode === 'ditolak'
                      ? 'bg-red-700 hover:bg-red-800'
                      : actionModal.mode === 'disetujui'
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : 'bg-[#0B1F3A] hover:bg-[#132D52]'
                  }`}
                >
                  {submitting
                    ? 'Menyimpan...'
                    : actionModal.mode === 'disetujui'
                    ? 'Konfirmasi Setujui'
                    : actionModal.mode === 'ditolak'
                    ? 'Konfirmasi Tolak'
                    : actionModal.mode === 'selesai'
                    ? 'Simpan & Selesaikan'
                    : 'Kirim Catatan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

interface LecturerRequestsViewProps {
  appointments: Appointment[];
  loading: boolean;
  onDecision: (
    id: number,
    decision: 'disetujui' | 'ditolak' | 'selesai',
    notes: string
  ) => Promise<void>;
  onSaveNotes: (id: number, notes: string) => Promise<void>;
}

export function LecturerRequestsView({
  appointments,
  loading,
  onDecision,
  onSaveNotes,
}: LecturerRequestsViewProps) {
  const [filter, setFilter] = useState<'all' | AppointmentStatus>('all');
  const [search, setSearch] = useState('');
  const [activeAction, setActiveAction] = useState<{
    appointment: Appointment;
    mode: 'disetujui' | 'ditolak' | 'selesai' | 'notes';
  } | null>(null);
  const [noteText, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = appointments.filter((a) => {
    if (filter !== 'all' && a.status !== filter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      a.student_name.toLowerCase().includes(q) ||
      a.student_identifier.toLowerCase().includes(q) ||
      a.topic.toLowerCase().includes(q)
    );
  });

  async function submitModal(e: FormEvent) {
    e.preventDefault();
    if (!activeAction) return;
    setBusy(true);
    try {
      if (activeAction.mode === 'notes') {
        await onSaveNotes(activeAction.appointment.id, noteText);
      } else {
        await onDecision(activeAction.appointment.id, activeAction.mode, noteText);
      }
      setActiveAction(null);
      setNoteText('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
            Daftar Permintaan Bimbingan
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Tinjau identitas mahasiswa/siswa, topik konsultasi, dan kelola persetujuan jadwal.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari mahasiswa, NIM, atau topik..."
            className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-1 bg-slate-50/50">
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
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                filter === val
                  ? 'bg-[#0B1F3A] text-white'
                  : 'text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Tidak ada permintaan bimbingan yang sesuai filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Identitas Mahasiswa / Siswa</th>
                  <th className="py-3 px-4">Topik & Keterangan</th>
                  <th className="py-3 px-4">Jadwal (WIB)</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Catatan Anda</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((appt) => (
                  <tr key={appt.id} className="hover:bg-slate-50/80 align-top">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-900">{appt.student_name}</p>
                      <p className="text-xs text-slate-500">
                        {appt.student_identifier} · {appt.student_department}
                      </p>
                      <p className="text-xs text-slate-400">{appt.student_email}</p>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <p className="font-medium text-slate-900">{appt.topic}</p>
                      {appt.additional_notes && (
                        <p className="text-xs text-slate-500 mt-1">{appt.additional_notes}</p>
                      )}
                      <p className="text-[11px] text-slate-400 mt-1">
                        Diajukan: {formatDateTimeWIB(appt.submitted_at)}
                      </p>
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
                      {appt.lecturer_notes || <span className="text-slate-400">—</span>}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {appt.status === 'menunggu' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setNoteText(appt.lecturer_notes || '');
                                setActiveAction({ appointment: appt, mode: 'disetujui' });
                              }}
                              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                            >
                              Setujui
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setNoteText('');
                                setActiveAction({ appointment: appt, mode: 'ditolak' });
                              }}
                              className="px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-white hover:bg-red-50 border border-red-200 rounded-md cursor-pointer"
                            >
                              Tolak
                            </button>
                          </>
                        )}
                        {appt.status === 'disetujui' && (
                          <button
                            type="button"
                            onClick={() => {
                              setNoteText(appt.lecturer_notes || '');
                              setActiveAction({ appointment: appt, mode: 'selesai' });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Selesai</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setNoteText(appt.lecturer_notes || '');
                            setActiveAction({ appointment: appt, mode: 'notes' });
                          }}
                          title="Tambahkan atau ubah catatan untuk mahasiswa/siswa"
                          className="p-1.5 text-slate-600 hover:text-[#0B1F3A] hover:bg-slate-100 rounded-md cursor-pointer"
                        >
                          <MessageSquarePlus className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {activeAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <h3 className="font-display text-lg font-bold text-[#0B1F3A]">
              {activeAction.mode === 'disetujui'
                ? 'Setujui Pengajuan'
                : activeAction.mode === 'ditolak'
                ? 'Tolak Pengajuan'
                : activeAction.mode === 'selesai'
                ? 'Selesaikan Sesi Bimbingan'
                : 'Catatan Pembimbing'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {activeAction.appointment.student_name} · {activeAction.appointment.topic}
            </p>
            <form onSubmit={submitModal} className="mt-4 space-y-4">
              <textarea
                rows={3}
                required={activeAction.mode === 'notes' || activeAction.mode === 'ditolak'}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Tulis catatan atau arahan untuk mahasiswa/siswa..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-sky-600"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveAction(null)}
                  className="px-4 py-2 text-sm text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

interface AvailabilityManagerViewProps {
  slots: AvailabilitySlot[];
  loading: boolean;
  onAddSlot: (payload: {
    day_of_week: number;
    start_time: string;
    end_time: string;
    slot_duration_minutes: number;
  }) => Promise<void>;
  onToggleSlot: (id: number, isActive: boolean) => Promise<void>;
  onDeleteSlot: (id: number) => Promise<void>;
}

export function AvailabilityManagerView({
  slots,
  loading,
  onAddSlot,
  onToggleSlot,
  onDeleteSlot,
}: AvailabilityManagerViewProps) {
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('12:00');
  const [duration, setDuration] = useState(60);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onAddSlot({
        day_of_week: dayOfWeek,
        start_time: startTime,
        end_time: endTime,
        slot_duration_minutes: duration,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
          Pengaturan Hari & Jam Ketersediaan
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Tentukan jadwal rutin bimbingan Anda dalam WIB. Mahasiswa/siswa hanya dapat memilih slot
          yang aktif di bawah ini.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Tambah Ketersediaan */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-base font-bold text-[#0B1F3A] mb-4">
            Tambah Rentang Ketersediaan
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="avail-day" className="block text-sm font-medium text-slate-700 mb-1.5">
                Hari
              </label>
              <select
                id="avail-day"
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-sky-600"
              >
                {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                  <option key={d} value={d}>
                    {DAY_NAMES_ID[d]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="avail-start"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Jam Mulai (WIB)
                </label>
                <input
                  id="avail-start"
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-sky-600"
                />
              </div>
              <div>
                <label
                  htmlFor="avail-end"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Jam Selesai (WIB)
                </label>
                <input
                  id="avail-end"
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-sky-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="avail-duration"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Durasi Per Sesi Bimbingan
              </label>
              <select
                id="avail-duration"
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-sky-600"
              >
                <option value={30}>30 Menit</option>
                <option value={45}>45 Menit</option>
                <option value={60}>60 Menit (1 Jam)</option>
                <option value={90}>90 Menit</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Ketersediaan'}</span>
            </button>
          </form>
        </section>

        {/* Daftar Ketersediaan */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#0B1F3A]">
              Jadwal Ketersediaan Aktif
            </h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {slots.length} blok waktu
            </span>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : slots.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Belum ada jadwal ketersediaan. Tambahkan hari dan jam konsultasi di formulir samping.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {slots.map((slot) => (
                <div
                  key={slot.id}
                  className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-20 font-display font-semibold text-sm text-[#0B1F3A]">
                      {DAY_NAMES_ID[slot.day_of_week]}
                    </div>
                    <div>
                      <p className="font-mono text-sm font-medium text-slate-900 tabular-nums flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-sky-700" />
                        <span>
                          {slot.start_time} – {slot.end_time} WIB
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Durasi {slot.slot_duration_minutes} menit / sesi ·{' '}
                        <span
                          className={
                            slot.is_active ? 'text-emerald-700 font-medium' : 'text-slate-400'
                          }
                        >
                          {slot.is_active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleSlot(slot.id, !Boolean(slot.is_active))}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer"
                    >
                      {slot.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSlot(slot.id)}
                      aria-label={`Hapus ketersediaan ${DAY_NAMES_ID[slot.day_of_week]}`}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
