import { DateTime } from 'luxon';
import { withTransaction } from '../config/db';
import { appointmentRepository } from '../repositories/appointmentRepository';
import { businessRepository } from '../repositories/businessRepository';
import { scheduleRepository } from '../repositories/scheduleRepository';
import { AppointmentStatus } from '../types';
import { BadRequestError, NotFoundError } from '../utils/errors';

async function getAdminBusiness(adminId: string) {
  const business = await businessRepository.findByOwnerId(adminId);
  if (!business) {
    throw new NotFoundError('No se encontró un negocio asociado al administrador');
  }
  return business;
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export const adminService = {
  async getAgenda(adminId: string, fromStr?: string, toStr?: string) {
    const business = await getAdminBusiness(adminId);

    const nowLocal = DateTime.now().setZone(business.timezone);
    const fromDt = fromStr
      ? DateTime.fromISO(fromStr, { zone: business.timezone }).startOf('day')
      : nowLocal.startOf('day');
    const toDt = toStr
      ? DateTime.fromISO(toStr, { zone: business.timezone }).endOf('day')
      : fromDt.plus({ days: 6 }).endOf('day');

    if (!fromDt.isValid || !toDt.isValid || toDt < fromDt) {
      throw new BadRequestError('Rango de fechas inválido (from / to)');
    }

    const appointments = await appointmentRepository.listAgenda(
      business.id,
      fromDt.toUTC().toJSDate(),
      toDt.toUTC().toJSDate()
    );

    return {
      business,
      from: fromDt.toISODate(),
      to: toDt.toISODate(),
      appointments,
    };
  },

  async getBusinessHours(adminId: string) {
    const business = await getAdminBusiness(adminId);
    const hours = await scheduleRepository.listBusinessHours(business.id);
    return { business, hours };
  },

  async updateBusinessHours(
    adminId: string,
    hours: Array<{ weekday: number; openTime: string; closeTime: string }>
  ) {
    const business = await getAdminBusiness(adminId);

    // Validar que cada franja sea válida y no se superponga en el mismo día
    const byDay = new Map<number, Array<{ start: number; end: number }>>();
    for (const h of hours) {
      const start = parseTimeToMinutes(h.openTime);
      const end = parseTimeToMinutes(h.closeTime);
      if (end <= start) {
        throw new BadRequestError(
          `La hora de cierre (${h.closeTime}) debe ser posterior a la apertura (${h.openTime})`
        );
      }

      const existing = byDay.get(h.weekday) ?? [];
      for (const prev of existing) {
        if (start < prev.end && end > prev.start) {
          throw new BadRequestError(
            `Hay franjas horarias superpuestas para el día ${h.weekday}`
          );
        }
      }
      existing.push({ start, end });
      byDay.set(h.weekday, existing);
    }

    return withTransaction(async (client) => {
      return scheduleRepository.replaceBusinessHours(business.id, hours, client);
    });
  },

  async listTimeBlocks(adminId: string) {
    const business = await getAdminBusiness(adminId);
    return scheduleRepository.listTimeBlocks(business.id);
  },

  async createTimeBlock(
    adminId: string,
    input: { startAt: string; endAt: string; reason: string }
  ) {
    const business = await getAdminBusiness(adminId);
    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);

    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
      throw new BadRequestError('Fechas de bloqueo inválidas');
    }
    if (endAt <= startAt) {
      throw new BadRequestError('La fecha/hora de fin debe ser posterior al inicio');
    }

    return scheduleRepository.createTimeBlock({
      businessId: business.id,
      startAt,
      endAt,
      reason: input.reason.trim(),
    });
  },

  async deleteTimeBlock(adminId: string, blockId: string) {
    const business = await getAdminBusiness(adminId);
    const deleted = await scheduleRepository.deleteTimeBlock(blockId, business.id);
    if (!deleted) {
      throw new NotFoundError('Bloqueo no encontrado');
    }
  },

  async getStats(adminId: string, fromStr?: string, toStr?: string) {
    const business = await getAdminBusiness(adminId);
    const nowLocal = DateTime.now().setZone(business.timezone);
    const fromDt = fromStr
      ? DateTime.fromISO(fromStr, { zone: business.timezone }).startOf('day')
      : nowLocal.minus({ days: 29 }).startOf('day');
    const toDt = toStr
      ? DateTime.fromISO(toStr, { zone: business.timezone }).endOf('day')
      : nowLocal.plus({ days: 30 }).endOf('day');

    if (!fromDt.isValid || !toDt.isValid || toDt < fromDt) {
      throw new BadRequestError('Rango de fechas inválido para estadísticas');
    }

    return appointmentRepository.getStats(
      business.id,
      business.timezone,
      fromDt.toUTC().toJSDate(),
      toDt.toUTC().toJSDate()
    );
  },

  async updateAppointmentStatus(
    adminId: string,
    appointmentId: string,
    status: Extract<AppointmentStatus, 'COMPLETED' | 'NO_SHOW'>
  ) {
    const business = await getAdminBusiness(adminId);
    const existing = await appointmentRepository.findById(appointmentId);
    if (!existing || existing.business_id !== business.id) {
      throw new NotFoundError('Turno no encontrado');
    }
    await appointmentRepository.updateStatus(appointmentId, status);
    return appointmentRepository.findDetailedById(appointmentId);
  },
};
