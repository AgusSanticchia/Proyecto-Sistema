import { appointmentService, canCancelWithAdvanceNotice } from '../../src/services/appointmentService';
import * as dbModule from '../../src/config/db';
import { appointmentRepository } from '../../src/repositories/appointmentRepository';
import { businessRepository } from '../../src/repositories/businessRepository';
import { scheduleRepository } from '../../src/repositories/scheduleRepository';
import { serviceRepository } from '../../src/repositories/serviceRepository';
import { emailService } from '../../src/services/emailService';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
} from '../../src/utils/errors';

jest.mock('../../src/config/db', () => ({
  pool: { query: jest.fn(), connect: jest.fn(), end: jest.fn() },
  withTransaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn({})),
  closePool: jest.fn(),
}));

describe('canCancelWithAdvanceNotice', () => {
  it('permite cancelar exactamente con las horas mínimas de anticipación', () => {
    const start = new Date('2026-11-10T15:00:00.000Z');
    const nowExact = new Date('2026-11-10T13:00:00.000Z');
    const nowTooLate = new Date('2026-11-10T13:01:00.000Z');

    expect(canCancelWithAdvanceNotice(start, 2, nowExact)).toBe(true);
    expect(canCancelWithAdvanceNotice(start, 2, nowTooLate)).toBe(false);
  });
});

describe('appointmentService rules', () => {
  const now = new Date('2026-11-09T11:00:00.000Z'); // 08:00 ART (UTC-3)
  const business = {
    id: 'biz-1',
    owner_id: 'admin-1',
    name: 'Barbería Norte',
    timezone: 'America/Argentina/Buenos_Aires',
    slot_interval_min: 30,
    min_cancel_hours: 2,
    created_at: now,
  };
  const service = {
    id: 'srv-1',
    business_id: 'biz-1',
    name: 'Corte',
    duration_min: 30,
    price: 10000,
    active: true,
    created_at: now,
  };

  beforeEach(() => {
    jest.restoreAllMocks();
    (dbModule.withTransaction as jest.Mock).mockImplementation(
      async (fn: (client: unknown) => Promise<unknown>) => fn({})
    );
    jest.spyOn(emailService, 'sendAppointmentConfirmation').mockResolvedValue();
    jest.spyOn(emailService, 'sendAppointmentCancelled').mockResolvedValue();
    jest.spyOn(emailService, 'sendAppointmentRescheduled').mockResolvedValue();
  });

  it('rechaza reservas en el pasado', async () => {
    await expect(
      appointmentService.book(
        'cust-1',
        { serviceId: 'srv-1', startAt: '2026-11-09T10:30:00.000Z' },
        now
      )
    ).rejects.toThrow(BadRequestError);
  });

  it('traduce la violación de exclusión 23P01 de PostgreSQL a ConflictError (409)', async () => {
    jest.spyOn(serviceRepository, 'findById').mockResolvedValue(service);
    jest.spyOn(businessRepository, 'findById').mockResolvedValue(business);
    jest.spyOn(scheduleRepository, 'listBusinessHours').mockResolvedValue([
      { id: 'bh-1', business_id: 'biz-1', weekday: 1, open_time: '09:00', close_time: '18:00' },
    ]);
    jest.spyOn(scheduleRepository, 'listTimeBlocks').mockResolvedValue([]);
    jest
      .spyOn(appointmentRepository, 'create')
      .mockRejectedValue({ code: '23P01', message: 'exclusion_violation' });

    await expect(
      appointmentService.book(
        'cust-1',
        { serviceId: 'srv-1', startAt: '2026-11-09T13:00:00.000Z' }, // 10:00 ART
        now
      )
    ).rejects.toThrow(ConflictError);
  });

  it('impide que un cliente cancele el turno de otro usuario', async () => {
    jest.spyOn(appointmentRepository, 'findById').mockResolvedValue({
      id: 'appt-1',
      business_id: 'biz-1',
      service_id: 'srv-1',
      customer_id: 'cust-owner',
      start_at: new Date('2026-11-09T16:00:00.000Z'),
      end_at: new Date('2026-11-09T16:30:00.000Z'),
      status: 'CONFIRMED',
      reminder_sent: false,
      created_at: now,
    });

    await expect(
      appointmentService.cancel(
        { userId: 'other-client', email: 'x@x.com', name: 'X', role: 'CLIENT' },
        'appt-1',
        now
      )
    ).rejects.toThrow(ForbiddenError);
  });

  it('impide cancelar sin la anticipación mínima para CLIENT', async () => {
    jest.spyOn(appointmentRepository, 'findById').mockResolvedValue({
      id: 'appt-1',
      business_id: 'biz-1',
      service_id: 'srv-1',
      customer_id: 'cust-1',
      start_at: new Date('2026-11-09T12:00:00.000Z'), // Solo 1h después de now
      end_at: new Date('2026-11-09T12:30:00.000Z'),
      status: 'CONFIRMED',
      reminder_sent: false,
      created_at: now,
    });
    jest.spyOn(businessRepository, 'findById').mockResolvedValue(business);

    await expect(
      appointmentService.cancel(
        { userId: 'cust-1', email: 'c@c.com', name: 'C', role: 'CLIENT' },
        'appt-1',
        now
      )
    ).rejects.toThrow(BadRequestError);
  });
});
