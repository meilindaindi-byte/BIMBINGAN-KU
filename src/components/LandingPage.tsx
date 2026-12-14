import { useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  GraduationCap,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { AuthStatusResponse } from '../types';
import { useWIBClock } from '../lib/time';
import { BrandMark } from './BrandMark';

interface LandingPageProps {
  authStatus: AuthStatusResponse | null;
  onNavigateLogin: () => void;
  onNavigateRegister: () => void;
}

const HERO_IMAGE_URL = '/src/assets/images/hero_bimbingan_akademik_1797027464585.jpg';
const ILLUSTRATION_URL = '/src/assets/images/ilustrasi_konsultasi_kampus_1797027463284.jpg';

export function LandingPage({
  authStatus,
  onNavigateLogin,
  onNavigateRegister,
}: LandingPageProps) {
  const clock = useWIBClock();
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [illusImgFailed, setIllusImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Top Bar — 3-Zone Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a href="#beranda" className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 rounded">
            <BrandMark />
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#alur-kerja"
              className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0"
            >
              Alur Kerja
            </a>
            <a
              href="#peran-sistem"
              className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0"
            >
              Peran Sistem
            </a>
            <a
              href="#jadwal-wib"
              className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0"
            >
              Jadwal WIB
            </a>
            <a
              href="#keunggulan"
              className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0"
            >
              Keunggulan
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onNavigateLogin}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              Masuk Sistem
            </button>
          </div>
        </div>
      </header>

      <main id="beranda" className="flex-1">
        {/* Hero Section */}
        <section className="bg-gradient-to-b from-sky-50/70 via-white to-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-sm font-medium text-sky-700 mb-3">
                  Sistem Informasi Penjadwalan Bimbingan & Konsultasi Akademik
                </p>

                <h1
                  className="font-display font-bold tracking-tight text-[#0B1F3A] leading-[1.12] mb-5"
                  style={{
                    fontSize: 'clamp(2.2rem, 3.8vw, 3.35rem)',
                    textWrap: 'balance',
                  }}
                >
                  Atur Janji Bimbingan Akademik Secara Terjadwal Tanpa Bentrok.
                </h1>

                <p className="text-base text-slate-600 leading-relaxed max-w-xl mb-8">
                  BIMBINGAN-KU menggantikan pengaturan jadwal manual melalui pesan singkat menjadi
                  satu sistem terpadu bagi perguruan tinggi dan sekolah. Mahasiswa atau siswa
                  memilih slot waktu yang tersedia, sementara dosen atau guru mengelola ketersediaan
                  dan mengonfirmasi jadwal secara langsung.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 mb-8">
                  <button
                    type="button"
                    onClick={onNavigateLogin}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                  >
                    <span>Login ke Akun</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onNavigateRegister}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-[#0B1F3A] bg-white hover:bg-sky-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                  >
                    <span>Registrasi Pengguna Baru</span>
                  </button>
                </div>

                {/* Live WIB Clock Readout (unboxed clean metadata) */}
                <div className="pt-5 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <Clock className="h-3.5 w-3.5 text-sky-700" />
                    <span className="font-mono tabular-nums">{clock.time} WIB</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{clock.dateFull}</span>
                  <span aria-hidden="true">·</span>
                  <span>Zona Waktu Asia/Jakarta</span>
                </div>
              </div>

              <div className="lg:col-span-6 flex">
                <div className="w-full rounded-xl overflow-hidden border border-slate-200 bg-[#0B1F3A] flex flex-col">
                  {!heroImgFailed ? (
                    <img
                      src={HERO_IMAGE_URL}
                      alt="Kegiatan bimbingan akademik antara dosen dan mahasiswa di ruang perpustakaan kampus"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-72 sm:h-96 lg:h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-72 sm:h-96 lg:h-full bg-gradient-to-br from-[#0B1F3A] to-sky-900 flex flex-col items-center justify-center p-8 text-white text-center">
                      <GraduationCap className="h-14 w-14 text-sky-300 mb-3" />
                      <p className="font-display font-semibold text-lg">
                        Bimbingan & Konsultasi Akademik Terstruktur
                      </p>
                      <p className="text-sm text-sky-100/80 mt-1 max-w-sm">
                        Penjadwalan janji temu dosen/guru dan mahasiswa/siswa berbasis slot waktu WIB.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Full-width Live System Proof Strip */}
            <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
              <div className="p-5">
                <p className="text-xs font-medium text-slate-500">Dosen & Guru Terdaftar</p>
                <p className="mt-1.5 font-display text-2xl font-bold text-[#0B1F3A] tabular-nums">
                  {authStatus ? authStatus.summary.lecturersCount : '—'}
                </p>
                <p className="mt-1 text-xs text-slate-500">Dengan jadwal ketersediaan aktif</p>
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-slate-500">Mahasiswa & Siswa</p>
                <p className="mt-1.5 font-display text-2xl font-bold text-[#0B1F3A] tabular-nums">
                  {authStatus ? authStatus.summary.studentsCount : '—'}
                </p>
                <p className="mt-1 text-xs text-slate-500">Mengakses pengajuan bimbingan daring</p>
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-slate-500">Sesi Disetujui & Selesai</p>
                <p className="mt-1.5 font-display text-2xl font-bold text-[#0B1F3A] tabular-nums">
                  {authStatus ? authStatus.summary.approvedCount : '—'}
                </p>
                <p className="mt-1 text-xs text-slate-500">Tercatat otomatis di kalender & riwayat</p>
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-slate-500">Pencegahan Bentrok</p>
                <p className="mt-1.5 font-display text-2xl font-bold text-sky-700 tabular-nums">
                  100%
                </p>
                <p className="mt-1 text-xs text-slate-500">Slot terisi terkunci otomatis di server</p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 1: Alur Kerja + Ilustrasi */}
        <section id="alur-kerja" className="py-16 lg:py-24 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-12">
              <p className="text-sm font-medium text-sky-700 mb-2">01. Alur Penjadwalan</p>
              <h2
                className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A] tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Dari Pengajuan hingga Catatan Hasil Konsultasi dalam Satu Alur Rapi
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-5">
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-sky-50">
                  {!illusImgFailed ? (
                    <img
                      src={ILLUSTRATION_URL}
                      alt="Ilustrasi penjadwalan bimbingan akademik dengan kalender konsultasi"
                      referrerPolicy="no-referrer"
                      onError={() => setIllusImgFailed(true)}
                      className="w-full h-auto object-cover"
                    />
                  ) : (
                    <div className="aspect-[4/3] bg-sky-50 flex flex-col items-center justify-center p-8 text-center">
                      <CalendarDays className="h-12 w-12 text-[#0B1F3A] mb-3" />
                      <p className="font-display font-semibold text-[#0B1F3A]">
                        Kalender Bimbingan Interaktif
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 divide-y divide-slate-200 border-t border-b border-slate-200">
                <div className="py-5 flex gap-5">
                  <span className="font-mono text-sm font-medium text-sky-700 tabular-nums pt-0.5 shrink-0">
                    01
                  </span>
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#0B1F3A]">
                      Dosen atau Guru Mengatur Hari & Jam Ketersediaan
                    </h3>
                    <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                      Pendidik menentukan hari aktif, rentang jam konsultasi (WIB), serta durasi per
                      sesi. Sistem otomatis membentuk daftar slot waktu yang dapat dipesan.
                    </p>
                  </div>
                </div>

                <div className="py-5 flex gap-5">
                  <span className="font-mono text-sm font-medium text-sky-700 tabular-nums pt-0.5 shrink-0">
                    02
                  </span>
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#0B1F3A]">
                      Mahasiswa atau Siswa Memilih Slot Tersedia
                    </h3>
                    <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                      Identitas pengaju terisi otomatis dari akun. Sistem hanya mengaktifkan slot
                      jam yang masih kosong pada tanggal pilihan sehingga jadwal tidak bertabrakan.
                    </p>
                  </div>
                </div>

                <div className="py-5 flex gap-5">
                  <span className="font-mono text-sm font-medium text-sky-700 tabular-nums pt-0.5 shrink-0">
                    03
                  </span>
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#0B1F3A]">
                      Konfirmasi Cepat & Notifikasi Otomatis
                    </h3>
                    <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                      Dosen atau guru menyetujui atau menolak pengajuan disertai catatan pembimbing.
                      Status jadwal dan notifikasi diperbarui secara langsung.
                    </p>
                  </div>
                </div>

                <div className="py-5 flex gap-5">
                  <span className="font-mono text-sm font-medium text-sky-700 tabular-nums pt-0.5 shrink-0">
                    04
                  </span>
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#0B1F3A]">
                      Kalender Terpadu & Riwayat Konsultasi
                    </h3>
                    <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                      Jadwal yang disetujui otomatis masuk ke kalender interaktif, mengunci slot
                      waktu tersebut, dan tersimpan rapi pada halaman riwayat bimbingan.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Tiga Peran Pengguna */}
        <section id="peran-sistem" className="py-16 lg:py-24 bg-slate-50 border-t border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-12">
              <p className="text-sm font-medium text-sky-700 mb-2">02. Akses Sesuai Peran</p>
              <h2
                className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A] tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Ruang Kerja Khusus untuk Mahasiswa, Dosen, dan Administrator
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <article className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs font-medium text-sky-700">Peran 01</span>
                  <GraduationCap className="h-5 w-5 text-[#0B1F3A]" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#0B1F3A]">Mahasiswa / Siswa</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Ajukan jadwal bimbingan skripsi, tugas akhir, atau konsultasi akademik tanpa harus
                  menunggu balasan pesan satu per satu.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-slate-700 border-t border-slate-100 pt-5 flex-1">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
                    <span>Melihat daftar dosen/guru beserta jadwal aktif</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
                    <span>Memilih tanggal dan slot jam WIB yang masih tersedia</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
                    <span>Memantau status pengajuan, catatan dosen, dan riwayat</span>
                  </li>
                </ul>
              </article>

              <article className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs font-medium text-sky-700">Peran 02</span>
                  <CalendarDays className="h-5 w-5 text-[#0B1F3A]" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#0B1F3A]">Dosen / Guru</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Kelola seluruh permintaan bimbingan pada satu dashboard dengan kontrol penuh atas
                  hari dan jam ketersediaan.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-slate-700 border-t border-slate-100 pt-5 flex-1">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
                    <span>Meninjau identitas pengaju dan topik konsultasi</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
                    <span>Menyetujui, menolak, atau menandai bimbingan selesai</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
                    <span>Mengatur jam ketersediaan & memberi catatan pembimbing</span>
                  </li>
                </ul>
              </article>

              <article className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs font-medium text-sky-700">Peran 03</span>
                  <Users className="h-5 w-5 text-[#0B1F3A]" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#0B1F3A]">Administrator</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Awasi seluruh operasional bimbingan akademik institusi, kelola akun pengguna, dan
                  pantau log aktivitas sistem.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-slate-700 border-t border-slate-100 pt-5 flex-1">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
                    <span>Mengelola akun mahasiswa/siswa serta dosen/guru</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
                    <span>Memantau seluruh jadwal dan kalender institusi</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
                    <span>Melihat catatan aktivitas pengguna secara kronologis</span>
                  </li>
                </ul>
              </article>
            </div>
          </div>
        </section>

        {/* Section 3: Jadwal WIB & Keunggulan */}
        <section id="jadwal-wib" className="py-16 lg:py-24 bg-white">
          <div id="keunggulan" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-2xl bg-[#0B1F3A] text-white p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7">
                <p className="text-sm font-medium text-sky-300 mb-2">
                  Ketepatan Waktu & Perlindungan Data
                </p>
                <h2
                  className="font-display text-2xl sm:text-3xl font-bold tracking-tight"
                  style={{ textWrap: 'balance' }}
                >
                  Terintegrasi Zona Waktu Indonesia Barat (WIB) dan Basis Data Relasional
                </h2>
                <p className="mt-3 text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
                  Setiap waktu pengajuan tercatat otomatis dalam WIB, slot yang sudah disetujui
                  terkunci secara atomik agar tidak pernah terjadi jadwal ganda, dan kata sandi
                  pengguna diamankan dengan enkripsi kriptografis di sisi server.
                </p>
                <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-xs text-sky-100/90">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-sky-300" />
                    Kontrol akses berbasis peran
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-sky-300" />
                    Otomatisasi slot Asia/Jakarta (WIB)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="h-4 w-4 text-sky-300" />
                    Sinkronisasi kalender langsung
                  </span>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col gap-3 lg:items-end">
                <button
                  type="button"
                  onClick={onNavigateRegister}
                  className="px-6 py-3 text-sm font-semibold text-[#0B1F3A] bg-white hover:bg-sky-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Buat Akun Sekarang
                </button>
                <button
                  type="button"
                  onClick={onNavigateLogin}
                  className="px-6 py-3 text-sm font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Sudah Punya Akun? Login
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <div className="flex items-center gap-3">
            <BrandMark size="sm" />
            <span aria-hidden="true">·</span>
            <span>Penjadwalan Bimbingan & Konsultasi Akademik</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onNavigateLogin}
              className="hover:text-[#0B1F3A] transition-colors cursor-pointer"
            >
              Login
            </button>
            <button
              type="button"
              onClick={onNavigateRegister}
              className="hover:text-[#0B1F3A] transition-colors cursor-pointer"
            >
              Registrasi
            </button>
            <span className="font-mono text-xs tabular-nums">WIB (Asia/Jakarta)</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
