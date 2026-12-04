import {
  AdminStats,
  Appointment,
  AvailableSlot,
  Business,
  BusinessHour,
  Service,
  TimeBlock,
  User,
} from '../types';
import { apiRequest } from './client';

export const authApi = {
  register(payload: { name: string; email: string; password: string }) {
    return apiRequest<{ token: string; user: User }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }) {
    return apiRequest<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  me() {
    return apiRequest<{ user: User; business: Business | null }>('/auth/me');
  },
};

export const servicesApi = {
  listPublic() {
    return apiRequest<{ business: Business | null; services: Service[] }>('/services');
  },

  listAdmin() {
    return apiRequest<{ business: Business; services: Service[] }>('/admin/services');
  },

  create(payload: { name: string; durationMin: number; price: number }) {
    return apiRequest<{ service: Service }>('/services', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  update(
    id: string,
    payload: { name?: string; durationMin?: number; price?: number; active?: boolean }
  ) {
    return apiRequest<{ service: Service }>(`/services/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deactivate(id: string) {
    return apiRequest<{ service: Service }>(`/services/${id}`, {
      method: 'DELETE',
    });
  },
};

export const availabilityApi = {
  get(serviceId: string, date: string) {
    const params = new URLSearchParams({ serviceId, date });
    return apiRequest<{
      date: string;
      timezone: string;
      businessName: string;
      service: Service;
      slots: AvailableSlot[];
    }>(`/availability?${params.toString()}`);
  },
};

export const appointmentsApi = {
  book(payload: { serviceId: string; startAt: string }) {
    return apiRequest<{ appointment: Appointment }>('/appointments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listMine() {
    return apiRequest<{ appointments: Appointment[] }>('/appointments/me');
  },

  reschedule(id: string, startAt: string) {
    return apiRequest<{ appointment: Appointment }>(`/appointments/${id}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({ startAt }),
    });
  },

  cancel(id: string) {
    return apiRequest<{ appointment: Appointment }>(`/appointments/${id}`, {
      method: 'DELETE',
    });
  },
};

export const adminApi = {
  getAgenda(from: string, to: string) {
    const params = new URLSearchParams({ from, to });
    return apiRequest<{
      business: Business;
      from: string;
      to: string;
      appointments: Appointment[];
    }>(`/admin/agenda?${params.toString()}`);
  },

  getBusinessHours() {
    return apiRequest<{ business: Business; hours: BusinessHour[] }>(
      '/admin/business-hours'
    );
  },

  updateBusinessHours(
    hours: Array<{ weekday: number; openTime: string; closeTime: string }>
  ) {
    return apiRequest<{ hours: BusinessHour[] }>('/admin/business-hours', {
      method: 'PUT',
      body: JSON.stringify({ hours }),
    });
  },

  listTimeBlocks() {
    return apiRequest<{ timeBlocks: TimeBlock[] }>('/admin/time-blocks');
  },

  createTimeBlock(payload: { startAt: string; endAt: string; reason: string }) {
    return apiRequest<{ timeBlock: TimeBlock }>('/admin/time-blocks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteTimeBlock(id: string) {
    return apiRequest<{ deleted: boolean }>(`/admin/time-blocks/${id}`, {
      method: 'DELETE',
    });
  },

  getStats(from?: string, to?: string) {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const qs = params.toString();
    return apiRequest<AdminStats>(`/admin/stats${qs ? `?${qs}` : ''}`);
  },

  updateAppointmentStatus(id: string, status: 'COMPLETED' | 'NO_SHOW') {
    return apiRequest<{ appointment: Appointment }>(
      `/admin/appointments/${id}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    );
  },
};
