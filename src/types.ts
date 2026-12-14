export type UserRole = 'mahasiswa' | 'dosen' | 'admin';

export type AppointmentStatus =
  | 'menunggu'
  | 'disetujui'
  | 'ditolak'
  | 'dibatalkan'
  | 'selesai';

export type NotificationType =
  | 'pengajuan_dikirim'
  | 'jadwal_disetujui'
  | 'jadwal_ditolak'
  | 'jadwal_dibatalkan'
  | 'jadwal_selesai'
  | 'catatan_baru';

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  identifier: string;
  department_or_field: string;
  room_or_location: string;
  is_active: number;
  has_password?: boolean;
  created_at: string;
}

export interface AvailabilitySlot {
  id: number;
  lecturer_id: number;
  day_of_week: number; // 0 = Minggu, 1 = Senin, ..., 6 = Sabtu
  start_time: string; // HH:MM
  end_time: string; // HH:MM
  slot_duration_minutes: number;
  is_active: number;
  created_at: string;
}

export interface LecturerProfile extends User {
  availability_slots: AvailabilitySlot[];
  active_days: number[];
}

export interface TimeSlotOption {
  start_time: string;
  end_time: string;
  status: 'available' | 'booked' | 'pending' | 'past';
  reason?: string;
}

export interface Appointment {
  id: number;
  student_id: number;
  lecturer_id: number;
  student_name: string;
  student_identifier: string;
  student_department: string;
  student_email: string;
  lecturer_name: string;
  lecturer_identifier: string;
  lecturer_field: string;
  lecturer_room: string;
  topic: string;
  consultation_date: string; // YYYY-MM-DD
  start_time: string; // HH:MM
  end_time: string; // HH:MM
  additional_notes: string;
  lecturer_notes: string;
  status: AppointmentStatus;
  submitted_at: string;
  updated_at: string;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  appointment_id: number | null;
  type: NotificationType;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface ActivityLog {
  id: number;
  actor_id: number | null;
  actor_name: string;
  actor_role: string;
  action: string;
  details: string;
  created_at: string;
}

export interface AuthStatusResponse {
  adminConfigured: boolean;
  envAdminActive: boolean;
  summary: {
    lecturersCount: number;
    studentsCount: number;
    approvedCount: number;
  };
}

export interface DashboardSummary {
  role: UserRole;
  todayWIB: string;
  counts: {
    totalAppointments: number;
    pendingAppointments: number;
    approvedAppointments: number;
    completedAppointments: number;
    rejectedOrCancelled: number;
    todayAppointments?: number;
    totalStudents?: number;
    totalLecturers?: number;
  };
  nextAppointment: Appointment | null;
}
