export type UserRole = 'CLIENT' | 'ADMIN';

export type AppointmentStatus = 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';

export interface User {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  created_at: Date;
}

export interface UserDTO {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface Business {
  id: string;
  owner_id: string;
  name: string;
  timezone: string;
  slot_interval_min: number;
  min_cancel_hours: number;
  created_at: Date;
}

export interface Service {
  id: string;
  business_id: string;
  name: string;
  duration_min: number;
  price: number;
  active: boolean;
  created_at: Date;
}

export interface BusinessHour {
  id: string;
  business_id: string;
  weekday: number; // 0 = Domingo ... 6 = Sábado
  open_time: string; // HH:mm:ss o HH:mm
  close_time: string; // HH:mm:ss o HH:mm
}

export interface TimeBlock {
  id: string;
  business_id: string;
  start_at: Date;
  end_at: Date;
  reason: string;
}

export interface Appointment {
  id: string;
  business_id: string;
  service_id: string;
  customer_id: string;
  start_at: Date;
  end_at: Date;
  status: AppointmentStatus;
  reminder_sent: boolean;
  created_at: Date;
}

export interface AppointmentDetailed extends Appointment {
  service_name: string;
  service_duration_min: number;
  service_price: number;
  customer_name: string;
  customer_email: string;
  business_name: string;
  business_timezone: string;
}

export interface AvailableSlot {
  startAt: string; // UTC ISO string
  endAt: string;   // UTC ISO string
  localTime: string; // HH:mm en la zona horaria del negocio
}

export interface JwtPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface AdminStats {
  summary: {
    total: number;
    confirmed: number;
    completed: number;
    cancelled: number;
    noShow: number;
    cancellationRate: number;
  };
  appointmentsPerDay: Array<{
    date: string;
    total: number;
    confirmed: number;
    completed: number;
    cancelled: number;
  }>;
  topServices: Array<{
    serviceId: string;
    serviceName: string;
    count: number;
    revenue: number;
  }>;
}
