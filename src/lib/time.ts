import { useEffect, useState } from 'react';
import type { AppointmentStatus, NotificationType, UserRole } from '../types';

export const WIB_TIMEZONE = 'Asia/Jakarta';

export const DAY_NAMES_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function getTodayWIBDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: WIB_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export function formatWIBClock(date: Date = new Date()): {
  time: string;
  dateFull: string;
  dateShort: string;
  isoDate: string;
} {
  const time = new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
    .format(date)
    .replace(/\./g, ':');

  const dateFull = new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);

  const dateShort = new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);

  return {
    time,
    dateFull,
    dateShort,
    isoDate: getTodayWIBDateString(date),
  };
}

export function useWIBClock() {
  const [now, setNow] = useState(() => formatWIBClock(new Date()));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(formatWIBClock(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return now;
}

export function formatDateID(dateStr: string, includeWeekday = true): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('id-ID', {
    weekday: includeWeekday ? 'long' : undefined,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatDateTimeWIB(isoStr: string): string {
  if (!isoStr) return '-';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return isoStr;
  const datePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
  const timePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(dt)
    .replace(/\./g, ':');
  return `${datePart}, ${timePart} WIB`;
}

export function getStatusLabel(status: AppointmentStatus): string {
  switch (status) {
    case 'menunggu':
      return 'Menunggu Konfirmasi';
    case 'disetujui':
      return 'Disetujui';
    case 'ditolak':
      return 'Ditolak';
    case 'dibatalkan':
      return 'Dibatalkan';
    case 'selesai':
      return 'Selesai';
  }
}

export function getStatusTextClass(status: AppointmentStatus): string {
  switch (status) {
    case 'menunggu':
      return 'text-amber-700';
    case 'disetujui':
      return 'text-emerald-700';
    case 'ditolak':
      return 'text-red-700';
    case 'dibatalkan':
      return 'text-slate-500';
    case 'selesai':
      return 'text-sky-800';
  }
}

export function getCalendarEventClasses(status: AppointmentStatus): string {
  switch (status) {
    case 'menunggu':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    case 'disetujui':
      return 'bg-emerald-50 text-emerald-900 border-emerald-300';
    case 'ditolak':
      return 'bg-red-50 text-red-900 border-red-300';
    case 'dibatalkan':
      return 'bg-slate-100 text-slate-600 border-slate-300 line-through';
    case 'selesai':
      return 'bg-sky-50 text-sky-900 border-sky-300';
  }
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'mahasiswa':
      return 'Mahasiswa / Siswa';
    case 'dosen':
      return 'Dosen / Guru';
    case 'admin':
      return 'Administrator';
  }
}

export function getNotificationTypeLabel(type: NotificationType): string {
  switch (type) {
    case 'pengajuan_dikirim':
      return 'Pengajuan Terkirim';
    case 'jadwal_disetujui':
      return 'Jadwal Disetujui';
    case 'jadwal_ditolak':
      return 'Jadwal Ditolak';
    case 'jadwal_dibatalkan':
      return 'Jadwal Dibatalkan';
    case 'jadwal_selesai':
      return 'Konsultasi Selesai';
    case 'catatan_baru':
      return 'Catatan Pembimbing';
  }
}
