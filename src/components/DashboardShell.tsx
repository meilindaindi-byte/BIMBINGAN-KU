import { ReactNode, useState } from 'react';
import {
  Activity,
  Bell,
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  Clock,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import { getRoleLabel, useWIBClock } from '../lib/time';
import type { User } from '../types';
import { BrandMark } from './BrandMark';

export type NavPageId =
  | 'dashboard'
  | 'book'
  | 'lecturers'
  | 'requests'
  | 'availability'
  | 'calendar'
  | 'notifications'
  | 'admin-users'
  | 'admin-schedules'
  | 'admin-logs';

interface NavItem {
  id: NavPageId;
  label: string;
  icon: typeof LayoutDashboard;
  badgeCount?: number;
}

interface DashboardShellProps {
  user: User;
  activePage: NavPageId;
  unreadCount: number;
  pendingCount?: number;
  onSelectPage: (page: NavPageId) => void;
  onLogout: () => void;
  children: ReactNode;
}

export function DashboardShell({
  user,
  activePage,
  unreadCount,
  pendingCount = 0,
  onSelectPage,
  onLogout,
  children,
}: DashboardShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const clock = useWIBClock();

  const navItems: NavItem[] =
    user.role === 'mahasiswa'
      ? [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'book', label: 'Buat Janji Bimbingan', icon: CalendarPlus },
          { id: 'lecturers', label: 'Daftar Dosen / Guru', icon: GraduationCap },
          { id: 'calendar', label: 'Kalender Jadwal', icon: CalendarDays },
          {
            id: 'notifications',
            label: 'Notifikasi & Riwayat',
            icon: Bell,
            badgeCount: unreadCount,
          },
        ]
      : user.role === 'dosen'
      ? [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          {
            id: 'requests',
            label: 'Permintaan Bimbingan',
            icon: ClipboardList,
            badgeCount: pendingCount,
          },
          { id: 'availability', label: 'Atur Ketersediaan', icon: SlidersHorizontal },
          { id: 'calendar', label: 'Kalender Konsultasi', icon: CalendarDays },
          {
            id: 'notifications',
            label: 'Notifikasi & Riwayat',
            icon: Bell,
            badgeCount: unreadCount,
          },
        ]
      : [
          { id: 'dashboard', label: 'Dashboard Admin', icon: LayoutDashboard },
          { id: 'admin-users', label: 'Kelola Pengguna', icon: Users },
          { id: 'admin-schedules', label: 'Pemantauan Jadwal', icon: ClipboardList },
          { id: 'calendar', label: 'Kalender Institusi', icon: CalendarDays },
          { id: 'admin-logs', label: 'Aktivitas Aplikasi', icon: Activity },
        ];

  const currentNav = navItems.find((item) => item.id === activePage) ?? navItems[0];

  function handleNavClick(id: NavPageId) {
    onSelectPage(id);
    setMobileMenuOpen(false);
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B1F3A] text-white">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <BrandMark inverted size="sm" />
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Tutup menu navigasi"
          className="lg:hidden p-1.5 text-slate-300 hover:text-white rounded-md cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-4 py-5 border-b border-white/10">
        <p className="text-sm font-semibold text-white truncate">{user.full_name}</p>
        <p className="text-xs text-sky-200/80 mt-0.5 truncate">
          {getRoleLabel(user.role)}
          {user.identifier ? ` · ${user.identifier}` : ''}
        </p>
        {user.department_or_field && (
          <p className="text-xs text-slate-400 mt-0.5 truncate">{user.department_or_field}</p>
        )}
      </div>

      <nav aria-label="Menu dashboard" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activePage;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badgeCount !== undefined && item.badgeCount > 0 && (
                <span
                  className={`font-mono text-xs tabular-nums px-1.5 py-0.5 rounded ${
                    isActive ? 'bg-white/20 text-white' : 'bg-sky-500/25 text-sky-200'
                  }`}
                >
                  {item.badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 shrink-0">
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 text-sm font-medium text-slate-200 hover:text-white bg-white/5 hover:bg-white/15 border border-white/10 rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          <span>Keluar Akun</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Workspace Header */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm">
                <span className="hidden sm:inline text-slate-400">BIMBINGAN-KU</span>
                <span className="hidden sm:inline text-slate-300">/</span>
                <span className="font-display font-semibold text-[#0B1F3A] truncate">
                  {currentNav.label}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-600">
              <Clock className="h-3.5 w-3.5 text-sky-700" />
              <span className="font-mono font-medium tabular-nums text-[#0B1F3A]">
                {clock.time} WIB
              </span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span>{clock.dateShort}</span>
            </div>

            {user.role === 'mahasiswa' && activePage !== 'book' && (
              <button
                type="button"
                onClick={() => onSelectPage('book')}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CalendarPlus className="h-4 w-4" />
                <span>Buat Janji</span>
              </button>
            )}

            {user.role === 'dosen' && activePage !== 'availability' && (
              <button
                type="button"
                onClick={() => onSelectPage('availability')}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span>Atur Jadwal</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
