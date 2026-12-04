export type UserRole = 'CLIENT' | 'ADMIN';

export type AppointmentStatus = 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';

export interface User {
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
}

export interface Service {
  id: string;
  business_id: string;
  name: string;
  duration_min: number;
  price: number;
  active: boolean;
}

export interface AvailableSlot {
  startAt: string;
  endAt: string;
  localTime: string;
}

export interface Appointment {
  id: string;
  business_id: string;
  service_id: string;
  customer_id: string;
  start_at: string;
  end_at: string;
  status: AppointmentStatus;
  created_at: string;
  service_name: string;
  service_duration_min: number;
  service_price: number;
  customer_name: string;
  customer_email: string;
  business_name: string;
  business_timezone: string;
}

export interface BusinessHour {
  id?: string;
  weekday: number;
  open_time: string;
  close_time: string;
}

export interface TimeBlock {
  id: string;
  business_id: string;
  start_at: string;
  end_at: string;
  reason: string;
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
