import { DateTime } from 'luxon';
import { appointmentRepository } from '../repositories/appointmentRepository';
import { businessRepository } from '../repositories/businessRepository';
import { scheduleRepository } from '../repositories/scheduleRepository';
import { serviceRepository } from '../repositories/serviceRepository';
import { calculateAvailableSlots } from '../utils/availabilityCalculator';
import { BadRequestError, NotFoundError } from '../utils/errors';

export const availabilityService = {
  async getAvailability(serviceId: string, date: string, now: Date = new Date()) {
    const service = await serviceRepository.findById(serviceId);
    if (!service || !service.active) {
      throw new NotFoundError('Servicio no encontrado o inactivo');
    }

    const business = await businessRepository.findById(service.business_id);
    if (!business) {
      throw new NotFoundError('Negocio no encontrado');
    }

    const localDay = DateTime.fromISO(date, { zone: business.timezone });
    if (!localDay.isValid || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestError('Formato de fecha inválido. Se esperaba YYYY-MM-DD');
    }

    const dayStartUtc = localDay.startOf('day').toUTC().toJSDate();
    const dayEndUtc = localDay.endOf('day').toUTC().toJSDate();

    const [businessHours, timeBlocks, confirmedAppointments] = await Promise.all([
      scheduleRepository.listBusinessHours(business.id),
      scheduleRepository.listTimeBlocks(business.id, dayStartUtc, dayEndUtc),
      appointmentRepository.listConfirmedInRange(business.id, dayStartUtc, dayEndUtc),
    ]);

    const slots = calculateAvailableSlots({
      date,
      timezone: business.timezone,
      durationMin: service.duration_min,
      slotIntervalMin: business.slot_interval_min,
      businessHours,
      timeBlocks,
      confirmedAppointments,
      now,
    });

    return {
      date,
      timezone: business.timezone,
      businessName: business.name,
      service,
      slots,
    };
  },
};
