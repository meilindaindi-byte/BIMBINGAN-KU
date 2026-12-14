import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, MapPin } from 'lucide-react';
import {
  formatDateID,
  getCalendarEventClasses,
  getStatusLabel,
  getStatusTextClass,
  getTodayWIBDateString,
  MONTH_NAMES_ID,
} from '../lib/time';
import type { Appointment, AppointmentStatus, UserRole } from '../types';

interface CalendarViewProps {
  role: UserRole;
  appointments: Appointment[];
}

const WEEKDAY_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function CalendarView({ role, appointments }: CalendarViewProps) {
  const todayWIB = getTodayWIBDateString();
  const [initY, initM] = todayWIB.split('-').map(Number);

  const [viewYear, setViewYear] = useState(initY);
  const [viewMonth, setViewMonth] = useState(initM - 1); // 0-indexed
  const [selectedDate, setSelectedDate] = useState(todayWIB);
  const [statusFilter, setStatusFilter] = useState<'all' | AppointmentStatus>('all');

  const filteredAppointments = useMemo(
    () =>
      appointments.filter((a) => (statusFilter === 'all' ? true : a.status === statusFilter)),
    [appointments, statusFilter]
  );

  const appointmentsByDate = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    for (const appt of filteredAppointments) {
      const list = map.get(appt.consultation_date) ?? [];
      list.push(appt);
      map.set(appt.consultation_date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.start_time.localeCompare(b.start_time));
    }
    return map;
  }, [filteredAppointments]);

  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(Date.UTC(viewYear, viewMonth, 1));
    const startWeekday = firstDayOfMonth.getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();

    const cells: Array<{ dateStr: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateStr: null, dayNum: null });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const mm = String(viewMonth + 1).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      cells.push({ dateStr: `${viewYear}-${mm}-${dd}`, dayNum: day });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ dateStr: null, dayNum: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  function handlePrevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function handleJumpToday() {
    const [ty, tm] = todayWIB.split('-').map(Number);
    setViewYear(ty);
    setViewMonth(tm - 1);
    setSelectedDate(todayWIB);
  }

  const selectedDayAppointments = appointmentsByDate.get(selectedDate) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
            Kalender Jadwal Bimbingan
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Jadwal yang disetujui masuk otomatis ke kalender. Klik tanggal untuk melihat rincian
            konsultasi (WIB).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(
            [
              ['all', 'Semua'],
              ['disetujui', 'Disetujui'],
              ['menunggu', 'Menunggu'],
              ['selesai', 'Selesai'],
              ['ditolak', 'Ditolak'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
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

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" aria-hidden="true" />
          <span>Disetujui</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" aria-hidden="true" />
          <span>Menunggu Konfirmasi</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-sky-600" aria-hidden="true" />
          <span>Selesai</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-red-500" aria-hidden="true" />
          <span>Ditolak</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-slate-400" aria-hidden="true" />
          <span>Dibatalkan</span>
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Monthly Calendar Grid */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 sm:px-6 border-b border-slate-200 flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
              {MONTH_NAMES_ID[viewMonth]} {viewYear}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleJumpToday}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Bulan sebelumnya"
                className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Bulan berikutnya"
                className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-xs font-semibold text-slate-600">
            {WEEKDAY_SHORT.map((day) => (
              <div key={day} className="py-2.5">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
            {calendarDays.map((cell, idx) => {
              if (!cell.dateStr || cell.dayNum === null) {
                return <div key={`empty-${idx}`} className="min-h-[84px] sm:min-h-[104px] bg-slate-50/40" />;
              }

              const dayAppts = appointmentsByDate.get(cell.dateStr) ?? [];
              const isToday = cell.dateStr === todayWIB;
              const isSelected = cell.dateStr === selectedDate;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr!)}
                  className={`min-h-[84px] sm:min-h-[104px] p-1.5 sm:p-2 text-left flex flex-col justify-start transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-sky-50/90 ring-2 ring-inset ring-sky-600'
                      : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between w-full mb-1">
                    <span
                      className={`font-mono text-xs tabular-nums inline-flex items-center justify-center h-6 w-6 rounded-md ${
                        isToday
                          ? 'bg-[#0B1F3A] text-white font-semibold'
                          : 'text-slate-700 font-medium'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {dayAppts.length > 0 && (
                      <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                        {dayAppts.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 w-full overflow-hidden">
                    {dayAppts.slice(0, 2).map((appt) => (
                      <div
                        key={appt.id}
                        className={`px-1.5 py-0.5 text-[10px] leading-tight rounded border truncate ${getCalendarEventClasses(
                          appt.status
                        )}`}
                      >
                        <span className="font-mono tabular-nums">{appt.start_time}</span>{' '}
                        <span>
                          {role === 'mahasiswa' ? appt.lecturer_name : appt.student_name}
                        </span>
                      </div>
                    ))}
                    {dayAppts.length > 2 && (
                      <p className="text-[10px] font-medium text-sky-700 pl-1">
                        +{dayAppts.length - 2} lainnya
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected Date Detail Panel */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
          <div className="pb-3 border-b border-slate-200">
            <p className="text-xs font-medium text-sky-700">Detail Jadwal Tanggal</p>
            <h2 className="font-display text-base font-bold text-[#0B1F3A] mt-0.5">
              {formatDateID(selectedDate, true)}
            </h2>
          </div>

          {selectedDayAppointments.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              Tidak ada jadwal bimbingan pada tanggal ini.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-200">
              {selectedDayAppointments.map((appt) => (
                <article key={appt.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-sky-700" />
                      {appt.start_time} – {appt.end_time} WIB
                    </span>
                    <span className={`font-semibold ${getStatusTextClass(appt.status)}`}>
                      {getStatusLabel(appt.status)}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{appt.topic}</h3>
                  <p className="text-xs text-slate-600">
                    {role === 'mahasiswa'
                      ? `Pembimbing: ${appt.lecturer_name}`
                      : role === 'dosen'
                      ? `Mahasiswa/Siswa: ${appt.student_name} (${appt.student_identifier})`
                      : `${appt.student_name} → ${appt.lecturer_name}`}
                  </p>
                  {appt.lecturer_room && (
                    <p className="text-xs text-slate-500 flex items-center gap-1">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span>{appt.lecturer_room}</span>
                    </p>
                  )}
                  {appt.lecturer_notes && (
                    <p className="text-xs text-slate-600 bg-slate-50 rounded-md p-2 border border-slate-100 mt-1">
                      Catatan: {appt.lecturer_notes}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
