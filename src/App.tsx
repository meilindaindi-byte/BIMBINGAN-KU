import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { AdminActivityView, AdminDashboardView, AdminSchedulesView, AdminUsersView } from './components/AdminViews';
import { AuthPage } from './components/AuthPage';
import { BookingFormView } from './components/BookingFormView';
import { CalendarView } from './components/CalendarView';
import { DashboardShell, type NavPageId } from './components/DashboardShell';
import { LandingPage } from './components/LandingPage';
import {
  AvailabilityManagerView,
  LecturerDashboardView,
  LecturerRequestsView,
} from './components/LecturerViews';
import { NotificationsHistoryView } from './components/NotificationsHistoryView';
import { LecturerDirectoryView, StudentDashboardView } from './components/StudentViews';
import { apiRequest, ApiError, setAuthToken } from './lib/api';
import type {
  ActivityLog,
  Appointment,
  AuthStatusResponse,
  AvailabilitySlot,
  DashboardSummary,
  LecturerProfile,
  NotificationItem,
  User,
  UserRole,
} from './types';

type PublicScreen = 'landing' | 'login' | 'register';

export function App() {
  const [publicScreen, setPublicScreen] = useState<PublicScreen>('landing');
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activePage, setActivePage] = useState<NavPageId>('dashboard');

  // Workspace data
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [lecturers, setLecturers] = useState<LecturerProfile[]>([]);
  const [availabilitySlots, setAvailabilitySlots] = useState<AvailabilitySlot[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [adminUsers, setAdminUsers] = useState<User[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [preselectedLecturerId, setPreselectedLecturerId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const loadPublicStatus = useCallback(async () => {
    try {
      const status = await apiRequest<AuthStatusResponse>('/api/auth/status');
      setAuthStatus(status);
    } catch {
      // Abaikan jika gagal memuat ringkasan publik
    }
  }, []);

  useEffect(() => {
    loadPublicStatus();
  }, [loadPublicStatus]);

  const loadWorkspaceData = useCallback(
    async (currentUser: User) => {
      setLoadingData(true);
      try {
        const [summaryRes, apptRes, notifRes] = await Promise.all([
          apiRequest<DashboardSummary>('/api/dashboard/summary'),
          apiRequest<{ appointments: Appointment[] }>('/api/appointments'),
          apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>(
            '/api/notifications'
          ),
        ]);

        setSummary(summaryRes);
        setAppointments(apptRes.appointments);
        setNotifications(notifRes.notifications);
        setUnreadCount(notifRes.unreadCount);

        if (currentUser.role === 'mahasiswa') {
          const lecRes = await apiRequest<{ lecturers: LecturerProfile[] }>('/api/lecturers');
          setLecturers(lecRes.lecturers);
        } else if (currentUser.role === 'dosen') {
          const availRes = await apiRequest<{ slots: AvailabilitySlot[] }>('/api/availability');
          setAvailabilitySlots(availRes.slots);
        } else if (currentUser.role === 'admin') {
          const [usersRes, logsRes] = await Promise.all([
            apiRequest<{ users: User[] }>('/api/admin/users'),
            apiRequest<{ logs: ActivityLog[] }>('/api/admin/activity-logs'),
          ]);
          setAdminUsers(usersRes.users);
          setActivityLogs(logsRes.logs);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setAuthToken(null);
          setUser(null);
          setPublicScreen('login');
          showToast('error', 'Sesi Anda telah berakhir. Silakan login kembali.');
        } else {
          showToast(
            'error',
            err instanceof ApiError ? err.message : 'Gagal memuat data dari server.'
          );
        }
      } finally {
        setLoadingData(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        const res = await apiRequest<{ user: User }>('/api/auth/me');
        if (!active) return;
        setUser(res.user);
        setActivePage('dashboard');
        await loadWorkspaceData(res.user);
      } catch {
        if (!active) return;
        setAuthToken(null);
        setUser(null);
      } finally {
        if (active) {
          setAuthChecking(false);
        }
      }
    }

    restoreSession();
    return () => {
      active = false;
    };
  }, [loadWorkspaceData]);

  function handleAuthenticated(token: string, loggedInUser: User) {
    setAuthToken(token || null);
    setUser(loggedInUser);
    setActivePage('dashboard');
    loadWorkspaceData(loggedInUser);
    loadPublicStatus();
    showToast('success', `Selamat datang, ${loggedInUser.full_name}.`);
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Tetap bersihkan state lokal
    }
    setAuthToken(null);
    setUser(null);
    setSummary(null);
    setAppointments([]);
    setLecturers([]);
    setAvailabilitySlots([]);
    setNotifications([]);
    setUnreadCount(0);
    setAdminUsers([]);
    setActivityLogs([]);
    setPreselectedLecturerId(null);
    setActivePage('dashboard');
    setPublicScreen('landing');
    loadPublicStatus();
  }

  // --- MUTATION HANDLERS ---
  async function handleCancelAppointment(id: number, reason: string) {
    if (!user) return;
    try {
      await apiRequest(`/api/appointments/${id}/cancel`, {
        method: 'PATCH',
        body: { reason },
      });
      showToast('success', 'Jadwal bimbingan berhasil dibatalkan.');
      await loadWorkspaceData(user);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Gagal membatalkan jadwal.');
    }
  }

  async function handleLecturerDecision(
    id: number,
    decision: 'disetujui' | 'ditolak' | 'selesai',
    notes: string
  ) {
    if (!user) return;
    try {
      await apiRequest(`/api/appointments/${id}/decision`, {
        method: 'PATCH',
        body: { decision, lecturer_notes: notes },
      });
      const label =
        decision === 'disetujui'
          ? 'Jadwal disetujui dan masuk ke kalender.'
          : decision === 'ditolak'
          ? 'Pengajuan bimbingan telah ditolak.'
          : 'Sesi bimbingan ditandai selesai.';
      showToast('success', label);
      await loadWorkspaceData(user);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Gagal memproses keputusan.');
    }
  }

  async function handleSaveLecturerNotes(id: number, notes: string) {
    if (!user) return;
    try {
      await apiRequest(`/api/appointments/${id}/notes`, {
        method: 'PATCH',
        body: { lecturer_notes: notes },
      });
      showToast('success', 'Catatan pembimbing berhasil dikirim ke mahasiswa/siswa.');
      await loadWorkspaceData(user);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Gagal menyimpan catatan.');
    }
  }

  async function handleAddAvailability(payload: {
    day_of_week: number;
    start_time: string;
    end_time: string;
    slot_duration_minutes: number;
  }) {
    if (!user) return;
    try {
      await apiRequest('/api/availability', { method: 'POST', body: payload });
      showToast('success', 'Jadwal ketersediaan berhasil ditambahkan.');
      await loadWorkspaceData(user);
    } catch (err) {
      showToast(
        'error',
        err instanceof ApiError ? err.message : 'Gagal menambahkan jadwal ketersediaan.'
      );
    }
  }

  async function handleToggleAvailability(id: number, isActive: boolean) {
    if (!user) return;
    try {
      await apiRequest(`/api/availability/${id}`, {
        method: 'PATCH',
        body: { is_active: isActive },
      });
      showToast(
        'success',
        isActive ? 'Jadwal ketersediaan diaktifkan.' : 'Jadwal ketersediaan dinonaktifkan.'
      );
      await loadWorkspaceData(user);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Gagal mengubah status jadwal.');
    }
  }

  async function handleDeleteAvailability(id: number) {
    if (!user) return;
    try {
      await apiRequest(`/api/availability/${id}`, { method: 'DELETE' });
      showToast('success', 'Jadwal ketersediaan berhasil dihapus.');
      await loadWorkspaceData(user);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Gagal menghapus jadwal.');
    }
  }

  async function handleMarkNotifRead(id: number) {
    if (!user) return;
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // Abaikan
    }
  }

  async function handleMarkAllNotifRead() {
    if (!user) return;
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      setUnreadCount(0);
      showToast('success', 'Semua notifikasi ditandai telah dibaca.');
    } catch {
      // Abaikan
    }
  }

  async function handleAdminCreateUser(payload: {
    full_name: string;
    email: string;
    password: string;
    role: UserRole;
    identifier: string;
    department_or_field: string;
    room_or_location: string;
  }) {
    if (!user) return;
    try {
      await apiRequest('/api/admin/users', { method: 'POST', body: payload });
      showToast('success', `Akun ${payload.full_name} berhasil ditambahkan.`);
      await loadWorkspaceData(user);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Gagal membuat akun pengguna.');
      throw err;
    }
  }

  async function handleAdminUpdateUser(
    id: number,
    payload: {
      full_name?: string;
      identifier?: string;
      department_or_field?: string;
      room_or_location?: string;
      is_active?: boolean;
      new_password?: string;
    }
  ) {
    if (!user) return;
    try {
      await apiRequest(`/api/admin/users/${id}`, { method: 'PATCH', body: payload });
      showToast('success', 'Data pengguna berhasil diperbarui.');
      await loadWorkspaceData(user);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Gagal memperbarui pengguna.');
      throw err;
    }
  }

  async function handleAdminDeleteUser(id: number) {
    if (!user) return;
    try {
      await apiRequest(`/api/admin/users/${id}`, { method: 'DELETE' });
      showToast('success', 'Akun pengguna berhasil dihapus.');
      await loadWorkspaceData(user);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Gagal menghapus pengguna.');
    }
  }

  // --- RENDER ---
  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <div
          className="h-8 w-8 rounded-full border-2 border-slate-300 border-t-[#0B1F3A] animate-spin"
          aria-hidden="true"
        />
        <p className="mt-4 text-sm font-medium text-[#0B1F3A]">Memeriksa sesi BIMBINGAN-KU...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        {publicScreen === 'landing' ? (
          <LandingPage
            authStatus={authStatus}
            onNavigateLogin={() => setPublicScreen('login')}
            onNavigateRegister={() => setPublicScreen('register')}
          />
        ) : (
          <AuthPage
            initialMode={publicScreen}
            authStatus={authStatus}
            onBackHome={() => setPublicScreen('landing')}
            onAuthenticated={handleAuthenticated}
          />
        )}
      </>
    );
  }

  return (
    <>
      <DashboardShell
        user={user}
        activePage={activePage}
        unreadCount={unreadCount}
        pendingCount={summary?.counts.pendingAppointments ?? 0}
        onSelectPage={(page) => setActivePage(page)}
        onLogout={handleLogout}
      >
        {/* MAHASISWA / SISWA PAGES */}
        {user.role === 'mahasiswa' && activePage === 'dashboard' && (
          <StudentDashboardView
            user={user}
            summary={summary}
            appointments={appointments}
            loading={loadingData}
            onStartBooking={() => setActivePage('book')}
            onOpenHistory={() => setActivePage('notifications')}
            onOpenCalendar={() => setActivePage('calendar')}
            onCancelAppointment={handleCancelAppointment}
          />
        )}

        {user.role === 'mahasiswa' && activePage === 'book' && (
          <BookingFormView
            user={user}
            lecturers={lecturers}
            preselectedLecturerId={preselectedLecturerId}
            onSuccess={() => loadWorkspaceData(user)}
            onGoToDashboard={() => setActivePage('dashboard')}
          />
        )}

        {user.role === 'mahasiswa' && activePage === 'lecturers' && (
          <LecturerDirectoryView
            lecturers={lecturers}
            loading={loadingData}
            onSelectLecturerToBook={(id) => {
              setPreselectedLecturerId(id);
              setActivePage('book');
            }}
          />
        )}

        {/* DOSEN / GURU PAGES */}
        {user.role === 'dosen' && activePage === 'dashboard' && (
          <LecturerDashboardView
            user={user}
            summary={summary}
            appointments={appointments}
            loading={loadingData}
            onOpenAvailability={() => setActivePage('availability')}
            onOpenCalendar={() => setActivePage('calendar')}
            onOpenAllRequests={() => setActivePage('requests')}
            onDecision={handleLecturerDecision}
            onSaveNotes={handleSaveLecturerNotes}
          />
        )}

        {user.role === 'dosen' && activePage === 'requests' && (
          <LecturerRequestsView
            appointments={appointments}
            loading={loadingData}
            onDecision={handleLecturerDecision}
            onSaveNotes={handleSaveLecturerNotes}
          />
        )}

        {user.role === 'dosen' && activePage === 'availability' && (
          <AvailabilityManagerView
            slots={availabilitySlots}
            loading={loadingData}
            onAddSlot={handleAddAvailability}
            onToggleSlot={handleToggleAvailability}
            onDeleteSlot={handleDeleteAvailability}
          />
        )}

        {/* ADMIN PAGES */}
        {user.role === 'admin' && activePage === 'dashboard' && (
          <AdminDashboardView
            summary={summary}
            appointments={appointments}
            logs={activityLogs}
            onOpenUsers={() => setActivePage('admin-users')}
            onOpenSchedules={() => setActivePage('admin-schedules')}
            onOpenLogs={() => setActivePage('admin-logs')}
          />
        )}

        {user.role === 'admin' && activePage === 'admin-users' && (
          <AdminUsersView
            currentAdminId={user.id}
            users={adminUsers}
            loading={loadingData}
            onCreateUser={handleAdminCreateUser}
            onUpdateUser={handleAdminUpdateUser}
            onDeleteUser={handleAdminDeleteUser}
          />
        )}

        {user.role === 'admin' && activePage === 'admin-schedules' && (
          <AdminSchedulesView
            appointments={appointments}
            loading={loadingData}
            onCancelAppointment={handleCancelAppointment}
          />
        )}

        {user.role === 'admin' && activePage === 'admin-logs' && (
          <AdminActivityView logs={activityLogs} loading={loadingData} />
        )}

        {/* SHARED PAGES: CALENDAR & NOTIFICATIONS */}
        {activePage === 'calendar' && (
          <CalendarView role={user.role} appointments={appointments} />
        )}

        {activePage === 'notifications' && (
          <NotificationsHistoryView
            role={user.role}
            notifications={notifications}
            appointments={appointments}
            onMarkRead={handleMarkNotifRead}
            onMarkAllRead={handleMarkAllNotifRead}
          />
        )}
      </DashboardShell>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm w-[calc(100%-2.5rem)]">
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 shadow-lg flex items-start gap-3 text-sm ${
              toast.type === 'success'
                ? 'bg-white border-emerald-200 text-slate-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            )}
            <p className="flex-1">{toast.text}</p>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Tutup pemberitahuan"
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default App;
