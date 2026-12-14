import { FormEvent, useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock, MapPin } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import {
  DAY_NAMES_ID,
  formatDateID,
  getTodayWIBDateString,
  useWIBClock,
} from '../lib/time';
import type { LecturerProfile, TimeSlotOption, User } from '../types';

interface BookingFormViewProps {
  user: User;
  lecturers: LecturerProfile[];
  preselectedLecturerId: number | null;
  onSuccess: () => Promise<void>;
  onGoToDashboard: () => void;
}

function getUpcomingActiveDates(activeDays: number[], startDateStr: string, limit = 5): string[] {
  if (activeDays.length === 0) return [];
  const [y, m, d] = startDateStr.split('-').map(Number);
  const results: string[] = [];
  for (let offset = 0; offset <= 21 && results.length < limit; offset++) {
    const dt = new Date(Date.UTC(y, m - 1, d + offset, 12, 0, 0));
    if (activeDays.includes(dt.getUTCDay())) {
      const yy = dt.getUTCFullYear();
      const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(dt.getUTCDate()).padStart(2, '0');
      results.push(`${yy}-${mm}-${dd}`);
    }
  }
  return results;
}

export function BookingFormView({
  user,
  lecturers,
  preselectedLecturerId,
  onSuccess,
  onGoToDashboard,
}: BookingFormViewProps) {
  const clock = useWIBClock();
  const todayWIB = getTodayWIBDateString();

  const [lecturerId, setLecturerId] = useState<number>(
    preselectedLecturerId ?? lecturers[0]?.id ?? 0
  );
  const [consultationDate, setConsultationDate] = useState<string>(todayWIB);
  const [slots, setSlots] = useState<TimeSlotOption[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlotOption | null>(null);
  const [topic, setTopic] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedLecturerId) {
      setLecturerId(preselectedLecturerId);
    } else if (!lecturerId && lecturers.length > 0) {
      setLecturerId(lecturers[0].id);
    }
  }, [preselectedLecturerId, lecturers, lecturerId]);

  const selectedLecturer = useMemo(
    () => lecturers.find((l) => l.id === lecturerId) ?? null,
    [lecturers, lecturerId]
  );

  const suggestedDates = useMemo(
    () =>
      selectedLecturer
        ? getUpcomingActiveDates(selectedLecturer.active_days, todayWIB, 5)
        : [],
    [selectedLecturer, todayWIB]
  );

  // Jika tanggal saat ini bukan hari aktif dosen dan pertama kali ganti dosen, otomatis arahkan ke tanggal tersedia terdekat
  useEffect(() => {
    if (selectedLecturer && suggestedDates.length > 0) {
      const [y, m, d] = consultationDate.split('-').map(Number);
      const currentDow = new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
      if (!selectedLecturer.active_days.includes(currentDow)) {
        setConsultationDate(suggestedDates[0]);
      }
    }
  }, [lecturerId]);

  useEffect(() => {
    if (!lecturerId || !consultationDate) {
      setSlots([]);
      return;
    }
    let cancelled = false;
    setSlotsLoading(true);
    setSelectedSlot(null);
    setError(null);

    apiRequest<{ slots: TimeSlotOption[] }>(
      `/api/lecturers/${lecturerId}/available-slots?date=${encodeURIComponent(consultationDate)}`
    )
      .then((res) => {
        if (!cancelled) {
          setSlots(res.slots);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSlots([]);
          setError(err instanceof ApiError ? err.message : 'Gagal memuat slot jam tersedia.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSlotsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [lecturerId, consultationDate]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!lecturerId) {
      setError('Silakan pilih dosen/guru terlebih dahulu.');
      return;
    }
    if (!selectedSlot) {
      setError('Silakan pilih salah satu slot jam WIB yang tersedia.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/api/appointments', {
        method: 'POST',
        body: {
          lecturer_id: lecturerId,
          topic,
          consultation_date: consultationDate,
          start_time: selectedSlot.start_time,
          end_time: selectedSlot.end_time,
          additional_notes: additionalNotes,
        },
      });

      setSuccessMessage(
        `Pengajuan bimbingan kepada ${selectedLecturer?.full_name} pada ${formatDateID(
          consultationDate
        )} pukul ${selectedSlot.start_time}–${selectedSlot.end_time} WIB berhasil dikirim dan menunggu konfirmasi.`
      );
      setTopic('');
      setAdditionalNotes('');
      setSelectedSlot(null);
      await onSuccess();

      // Muat ulang slot setelah pengiriman agar status slot langsung diperbarui
      const refreshed = await apiRequest<{ slots: TimeSlotOption[] }>(
        `/api/lecturers/${lecturerId}/available-slots?date=${encodeURIComponent(consultationDate)}`
      );
      setSlots(refreshed.slots);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengirim pengajuan bimbingan.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
          Formulir Pengajuan Bimbingan
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Pilih dosen atau guru, tanggal konsultasi, serta jam WIB yang tersedia. Waktu pengajuan
          tercatat secara otomatis.
        </p>
      </div>

      {successMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-sm text-emerald-900">
            <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
            <p>{successMessage}</p>
          </div>
          <button
            type="button"
            onClick={onGoToDashboard}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            Lihat Dashboard
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          {/* Nama Mahasiswa/Siswa Terisi Otomatis */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Nama Mahasiswa / Siswa (Terisi Otomatis)
              </label>
              <input
                type="text"
                readOnly
                value={user.full_name}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                NIM / NIS · Program Studi / Kelas
              </label>
              <input
                type="text"
                readOnly
                value={`${user.identifier || '-'} · ${user.department_or_field || '-'}`}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700"
              />
            </div>
          </div>

          {/* Pilih Dosen / Guru */}
          <div>
            <label
              htmlFor="booking-lecturer"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Pilih Dosen / Guru
            </label>
            <select
              id="booking-lecturer"
              required
              value={lecturerId}
              onChange={(e) => setLecturerId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20"
            >
              {lecturers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.full_name} — {l.department_or_field}
                </option>
              ))}
            </select>
          </div>

          {/* Topik Bimbingan */}
          <div>
            <label
              htmlFor="booking-topic"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Topik atau Keperluan Bimbingan
            </label>
            <input
              id="booking-topic"
              type="text"
              required
              minLength={5}
              maxLength={240}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Contoh: Bimbingan Proposal Bab I dan Perumusan Masalah Skripsi"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20"
            />
          </div>

          {/* Pilih Tanggal */}
          <div>
            <label
              htmlFor="booking-date"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Pilih Tanggal Konsultasi
            </label>
            <input
              id="booking-date"
              type="date"
              required
              min={todayWIB}
              value={consultationDate}
              onChange={(e) => setConsultationDate(e.target.value)}
              className="w-full sm:w-64 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20"
            />

            {suggestedDates.length > 0 && (
              <div className="mt-2.5">
                <p className="text-xs text-slate-500 mb-1.5">
                  Tanggal tersedia terdekat untuk dosen/guru ini:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {suggestedDates.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setConsultationDate(d)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                        consultationDate === d
                          ? 'border-sky-600 bg-sky-50 text-[#0B1F3A]'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {formatDateID(d, true)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Pilih Jam Tersedia (WIB) */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-700">
                Pilih Jam Tersedia (WIB)
              </span>
              <span className="text-xs text-slate-500">
                {formatDateID(consultationDate, true)}
              </span>
            </div>

            {slotsLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : slots.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                Tidak ada jadwal ketersediaan dosen/guru pada tanggal ini.
                {selectedLecturer && selectedLecturer.active_days.length > 0 && (
                  <span className="block text-xs text-slate-500 mt-1">
                    Hari aktif {selectedLecturer.full_name}:{' '}
                    {selectedLecturer.active_days.map((d) => DAY_NAMES_ID[d]).join(', ')}.
                  </span>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {slots.map((slot) => {
                  const isAvailable = slot.status === 'available';
                  const isSelected =
                    selectedSlot?.start_time === slot.start_time &&
                    selectedSlot?.end_time === slot.end_time;

                  return (
                    <button
                      key={`${slot.start_time}-${slot.end_time}`}
                      type="button"
                      disabled={!isAvailable}
                      onClick={() => setSelectedSlot(slot)}
                      className={`p-3 rounded-lg border text-left transition-colors ${
                        isSelected
                          ? 'border-sky-700 bg-[#0B1F3A] text-white cursor-pointer'
                          : isAvailable
                          ? 'border-slate-300 bg-white hover:border-sky-600 hover:bg-sky-50/50 text-slate-900 cursor-pointer'
                          : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <p className="font-mono text-sm font-semibold tabular-nums">
                        {slot.start_time} – {slot.end_time}
                      </p>
                      <p
                        className={`text-[11px] mt-0.5 ${
                          isSelected
                            ? 'text-sky-200'
                            : isAvailable
                            ? 'text-emerald-700 font-medium'
                            : 'text-slate-500'
                        }`}
                      >
                        {slot.status === 'available'
                          ? 'Tersedia (WIB)'
                          : slot.status === 'booked'
                          ? 'Sudah Disetujui'
                          : slot.status === 'pending'
                          ? 'Menunggu Konfirmasi'
                          : 'Waktu Berlalu'}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Keterangan Tambahan */}
          <div>
            <label
              htmlFor="booking-notes"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Keterangan Tambahan (Opsional)
            </label>
            <textarea
              id="booking-notes"
              rows={3}
              maxLength={600}
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
              placeholder="Tuliskan berkas yang akan dibawa atau pertanyaan singkat untuk pembimbing..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20"
            />
          </div>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100">
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-sky-700" />
              <span>Waktu saat ini: </span>
              <span className="font-mono tabular-nums font-medium text-slate-700">
                {clock.time} WIB
              </span>
            </p>
            <button
              type="submit"
              disabled={submitting || !selectedSlot}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {submitting ? 'Mengirim Pengajuan...' : 'Kirim Pengajuan'}
            </button>
          </div>
        </form>

        {/* Info Panel Dosen Terpilih */}
        <aside className="lg:col-span-4 space-y-4">
          {selectedLecturer && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-sky-700">Ringkasan Pembimbing</p>
              <h2 className="font-display text-base font-bold text-[#0B1F3A] mt-1">
                {selectedLecturer.full_name}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {selectedLecturer.department_or_field}
              </p>
              {selectedLecturer.room_or_location && (
                <p className="text-xs text-slate-500 mt-2.5 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span>{selectedLecturer.room_or_location}</span>
                </p>
              )}

              <div className="mt-4 pt-4 border-t border-slate-100 space-y-1.5 text-xs">
                <p className="font-semibold text-slate-700 mb-2">Hari Ketersediaan Rutin</p>
                {selectedLecturer.active_days.map((dow) => {
                  const dayRules = selectedLecturer.availability_slots.filter(
                    (s) => s.day_of_week === dow
                  );
                  return (
                    <div key={dow} className="flex items-center justify-between text-slate-600">
                      <span>{DAY_NAMES_ID[dow]}</span>
                      <span className="font-mono tabular-nums">
                        {dayRules.map((r) => `${r.start_time}–${r.end_time}`).join(', ')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-sky-50/70 border border-sky-100 rounded-xl p-5 text-xs text-slate-700 space-y-2">
            <p className="font-display font-semibold text-sm text-[#0B1F3A] flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-sky-700" />
              <span>Aturan Penjadwalan Otomatis</span>
            </p>
            <p>1. Setiap pengajuan berstatus Menunggu Konfirmasi hingga disetujui dosen/guru.</p>
            <p>2. Slot waktu yang telah disetujui terkunci otomatis agar tidak terjadi bentrok.</p>
            <p>3. Seluruh tanggal dan jam menggunakan zona waktu Asia/Jakarta (WIB).</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
