import { withTransaction } from '../config/db';
import { appointmentRepository } from '../repositories/appointmentRepository';
import { businessRepository } from '../repositories/businessRepository';
import { scheduleRepository } from '../repositories/scheduleRepository';
import { serviceRepository } from '../repositories/serviceRepository';
import { AppointmentDetailed, JwtPayload } from '../types';
import { isIntervalWithinBusinessSchedule } from '../utils/availabilityCalculator';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/errors';
import { emailService } from './emailService';

function isPgExclusionViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === '23P01'
  );
}

export function canCancelWithAdvanceNotice(
  appointmentStart: Date,
  minCancelHours: number,
  now: Date
): boolean {
  const diffMs = appointmentStart.getTime() - now.getTime();
  return diffMs >= minCancelHours * 60 * 60 * 1000;
}

export const appointmentService = {
  async book(
    customerId: string,
    input: { serviceId: string; startAt: string },
    now: Date = new Date()
  ): Promise<AppointmentDetailed> {
    const startAt = new Date(input.startAt);
    if (Number.isNaN(startAt.getTime())) {
      throw new BadRequestError('Fecha/hora de inicio inválida');
    }
    if (startAt.getTime() <= now.getTime()) {
      throw new BadRequestError('No se puede reservar un turno en el pasado');
    }

    const detailed = await withTransaction(async (client) => {
      const service = await serviceRepository.findById(input.serviceId, client);
      if (!service || !service.active) {
        throw new NotFoundError('Servicio no encontrado o inactivo');
      }

      const business = await businessRepository.findById(service.business_id, client);
      if (!business) {
        throw new NotFoundError('Negocio no encontrado');
      }

      const endAt = new Date(startAt.getTime() + service.duration_min * 60 * 1000);

      const [businessHours, timeBlocks] = await Promise.all([
        scheduleRepository.listBusinessHours(business.id, client),
        scheduleRepository.listTimeBlocks(business.id, startAt, endAt, client),
      ]);

      const scheduleCheck = isIntervalWithinBusinessSchedule({
        startAt,
        endAt,
        timezone: business.timezone,
        businessHours,
        timeBlocks,
      });

      if (!scheduleCheck.valid) {
        if (scheduleCheck.reason?.includes('bloqueo')) {
          throw new ConflictError(scheduleCheck.reason);
        }
        throw new BadRequestError(scheduleCheck.reason);
      }

      try {
        const created = await appointmentRepository.create(
          {
            businessId: business.id,
            serviceId: service.id,
            customerId,
            startAt,
            endAt,
          },
          client
        );
        const full = await appointmentRepository.findDetailedById(created.id, client);
        return full!;
      } catch (err) {
        if (isPgExclusionViolation(err)) {
          throw new ConflictError('El horario solicitado ya se encuentra ocupado');
        }
        throw err;
      }
    });

    emailService.sendAppointmentConfirmation(detailed).catch((err) => {
      console.error('Error enviando email de confirmación:', err);
    });

    return detailed;
  },

  async listMyAppointments(customerId: string): Promise<AppointmentDetailed[]> {
    return appointmentRepository.listByCustomer(customerId);
  },

  async cancel(
    actor: JwtPayload,
    appointmentId: string,
    now: Date = new Date()
  ): Promise<AppointmentDetailed> {
    const detailed = await withTransaction(async (client) => {
      const existing = await appointmentRepository.findById(appointmentId, client);
      if (!existing) {
        throw new NotFoundError('Turno no encontrado');
      }

      if (actor.role !== 'ADMIN' && existing.customer_id !== actor.userId) {
        throw new ForbiddenError('No tienes permiso para cancelar este turno');
      }

      if (existing.status !== 'CONFIRMED') {
        throw new BadRequestError('Solo se pueden cancelar turnos confirmados');
      }

      if (actor.role === 'CLIENT') {
        const business = await businessRepository.findById(existing.business_id, client);
        const minHours = business?.min_cancel_hours ?? 2;
        if (!canCancelWithAdvanceNotice(existing.start_at, minHours, now)) {
          throw new BadRequestError(
            `La cancelación requiere al menos ${minHours} horas de anticipación`
          );
        }
      }

      await appointmentRepository.updateStatus(appointmentId, 'CANCELLED', client);
      return (await appointmentRepository.findDetailedById(appointmentId, client))!;
    });

    emailService.sendAppointmentCancelled(detailed).catch((err) => {
      console.error('Error enviando email de cancelación:', err);
    });

    return detailed;
  },

  async reschedule(
    customerId: string,
    appointmentId: string,
    newStartAtIso: string,
    now: Date = new Date()
  ): Promise<AppointmentDetailed> {
    const newStartAt = new Date(newStartAtIso);
    if (Number.isNaN(newStartAt.getTime())) {
      throw new BadRequestError('Fecha/hora nueva inválida');
    }
    if (newStartAt.getTime() <= now.getTime()) {
      throw new BadRequestError('No se puede reprogramar un turno al pasado');
    }

    const detailed = await withTransaction(async (client) => {
      const existing = await appointmentRepository.findById(appointmentId, client);
      if (!existing) {
        throw new NotFoundError('Turno no encontrado');
      }

      if (existing.customer_id !== customerId) {
        throw new ForbiddenError('No tienes permiso para reprogramar este turno');
      }

      if (existing.status !== 'CONFIRMED') {
        throw new BadRequestError('Solo se pueden reprogramar turnos confirmados');
      }

      const business = await businessRepository.findById(existing.business_id, client);
      if (!business) {
        throw new NotFoundError('Negocio no encontrado');
      }

      if (!canCancelWithAdvanceNotice(existing.start_at, business.min_cancel_hours, now)) {
        throw new BadRequestError(
          `La reprogramación requiere al menos ${business.min_cancel_hours} horas de anticipación`
        );
      }

      const service = await serviceRepository.findById(existing.service_id, client);
      if (!service || !service.active) {
        throw new BadRequestError('El servicio del turno ya no está disponible');
      }

      // Cancelar el turno anterior y crear el nuevo atómicamente
      await appointmentRepository.updateStatus(existing.id, 'CANCELLED', client);

      const newEndAt = new Date(newStartAt.getTime() + service.duration_min * 60 * 1000);
      const [businessHours, timeBlocks] = await Promise.all([
        scheduleRepository.listBusinessHours(business.id, client),
        scheduleRepository.listTimeBlocks(business.id, newStartAt, newEndAt, client),
      ]);

      const scheduleCheck = isIntervalWithinBusinessSchedule({
        startAt: newStartAt,
        endAt: newEndAt,
        timezone: business.timezone,
        businessHours,
        timeBlocks,
      });

      if (!scheduleCheck.valid) {
        if (scheduleCheck.reason?.includes('bloqueo')) {
          throw new ConflictError(scheduleCheck.reason);
        }
        throw new BadRequestError(scheduleCheck.reason);
      }

      try {
        const created = await appointmentRepository.create(
          {
            businessId: business.id,
            serviceId: service.id,
            customerId,
            startAt: newStartAt,
            endAt: newEndAt,
          },
          client
        );
        return (await appointmentRepository.findDetailedById(created.id, client))!;
      } catch (err) {
        if (isPgExclusionViolation(err)) {
          throw new ConflictError('El nuevo horario solicitado ya se encuentra ocupado');
        }
        throw err;
      }
    });

    emailService.sendAppointmentRescheduled(detailed).catch((err) => {
      console.error('Error enviando email de reprogramación:', err);
    });

    return detailed;
  },
};
