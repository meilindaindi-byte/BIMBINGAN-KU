import { useState } from 'react';
import { Bell, CheckCheck, History } from 'lucide-react';
import {
  formatDateID,
  formatDateTimeWIB,
  getNotificationTypeLabel,
  getStatusLabel,
  getStatusTextClass,
} from '../lib/time';
import type { Appointment, NotificationItem, UserRole } from '../types';

interface NotificationsHistoryViewProps {
  role: UserRole;
  notifications: NotificationItem[];
  appointments: Appointment[];
  onMarkRead: (id: number) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
}

export function NotificationsHistoryView({
  role,
  notifications,
  appointments,
  onMarkRead,
  onMarkAllRead,
}: NotificationsHistoryViewProps) {
  const [tab, setTab] = useState<'notifications' | 'history'>('notifications');
  const unreadCount = notifications.filter((n) => n.is_read === 0).length;

  const historyAppointments = appointments.filter((a) =>
    ['selesai', 'ditolak', 'dibatalkan', 'disetujui'].includes(a.status)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
            Notifikasi & Riwayat Konsultasi
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Pembaruan status pengajuan, persetujuan, penolakan, pembatalan, serta arsip konsultasi
            akademik Anda.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('notifications')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'notifications'
                ? 'bg-white text-[#0B1F3A] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bell className="h-3.5 w-3.5" />
            <span>Notifikasi ({unreadCount} belum dibaca)</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'history'
                ? 'bg-white text-[#0B1F3A] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Riwayat Konsultasi ({historyAppointments.length})</span>
          </button>
        </div>
      </div>

      {tab === 'notifications' ? (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 sm:px-5 border-b border-slate-200 flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-[#0B1F3A]">
              Daftar Notifikasi Sistem
            </h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
              >
                <CheckCheck className="h-4 w-4" />
                <span>Tandai Semua Dibaca</span>
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Belum ada notifikasi. Aktivitas pengajuan dan konfirmasi jadwal akan muncul di sini.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {notifications.map((notif) => (
                <div
                  key={notif.id}
                  className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                    notif.is_read === 0 ? 'bg-sky-50/60' : 'bg-white'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-sky-800">
                        {getNotificationTypeLabel(notif.type)}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {formatDateTimeWIB(notif.created_at)}
                      </span>
                      {notif.is_read === 0 && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-semibold text-[#0B1F3A]">Baru</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-semibold text-[#0B1F3A]">{notif.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{notif.message}</p>
                  </div>

                  {notif.is_read === 0 && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(notif.id)}
                      className="text-xs font-medium text-sky-700 hover:underline whitespace-nowrap self-start cursor-pointer"
                    >
                      Tandai Dibaca
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 sm:px-5 border-b border-slate-200">
            <h2 className="font-display text-base font-bold text-[#0B1F3A]">
              Riwayat Bimbingan & Konsultasi
            </h2>
          </div>

          {historyAppointments.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Belum ada riwayat konsultasi yang tercatat.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Tanggal & Jam (WIB)</th>
                    <th className="py-3 px-4">
                      {role === 'mahasiswa' ? 'Dosen / Guru' : 'Mahasiswa / Siswa'}
                    </th>
                    <th className="py-3 px-4">Topik Konsultasi</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Catatan Hasil / Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {historyAppointments.map((appt) => (
                    <tr key={appt.id} className="hover:bg-slate-50/80 align-top">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="text-slate-800">{formatDateID(appt.consultation_date, false)}</p>
                        <p className="font-mono text-xs text-slate-500 tabular-nums mt-0.5">
                          {appt.start_time} – {appt.end_time} WIB
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">
                          {role === 'mahasiswa' ? appt.lecturer_name : appt.student_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {role === 'mahasiswa' ? appt.lecturer_field : appt.student_department}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs font-medium text-slate-900">
                        {appt.topic}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`text-xs font-semibold ${getStatusTextClass(appt.status)}`}>
                          {getStatusLabel(appt.status)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-sm text-xs text-slate-600">
                        {appt.lecturer_notes || <span className="text-slate-400">Tidak ada catatan</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
