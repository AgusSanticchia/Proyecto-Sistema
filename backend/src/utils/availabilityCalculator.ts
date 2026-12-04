import { DateTime } from 'luxon';
import { AvailableSlot } from '../types';

export interface TimeIntervalMs {
  startMs: number;
  endMs: number;
}

export interface BusinessHourRule {
  weekday: number; // 0 = Domingo ... 6 = Sábado
  open_time: string; // HH:mm o HH:mm:ss
  close_time: string; // HH:mm o HH:mm:ss
}

export interface AvailabilityInput {
  date: string; // YYYY-MM-DD en zona horaria del negocio
  timezone: string;
  durationMin: number;
  slotIntervalMin: number;
  businessHours: BusinessHourRule[];
  timeBlocks: Array<{ start_at: Date; end_at: Date }>;
  confirmedAppointments: Array<{ start_at: Date; end_at: Date }>;
  now?: Date;
}

export function intervalsOverlap(a: TimeIntervalMs, b: TimeIntervalMs): boolean {
  return a.startMs < b.endMs && a.endMs > b.startMs;
}

/**
 * Resta intervalos bloqueados de una lista de ventanas abiertas.
 * Maneja correctamente bloqueos que empiezan antes o terminan después de la ventana (ej. cruzan medianoche).
 */
export function subtractIntervals(
  windows: TimeIntervalMs[],
  blocks: TimeIntervalMs[]
): TimeIntervalMs[] {
  let result = windows.filter((w) => w.endMs > w.startMs);

  for (const block of blocks) {
    if (block.endMs <= block.startMs) continue;
    const next: TimeIntervalMs[] = [];

    for (const win of result) {
      if (!intervalsOverlap(win, block)) {
        next.push(win);
        continue;
      }

      if (block.startMs > win.startMs) {
        next.push({ startMs: win.startMs, endMs: block.startMs });
      }
      if (block.endMs < win.endMs) {
        next.push({ startMs: block.endMs, endMs: win.endMs });
      }
    }

    result = next;
  }

  return result.sort((a, b) => a.startMs - b.startMs);
}

/**
 * Convierte weekday de Luxon (1=Lunes..7=Domingo) a convención 0=Domingo..6=Sábado.
 */
export function getWeekdaySundayZero(dt: DateTime): number {
  return dt.weekday % 7;
}

/**
 * Construye los intervalos de apertura en UTC (ms) para una fecha YYYY-MM-DD en la zona horaria del negocio.
 */
export function buildOpenWindowsForDate(
  date: string,
  timezone: string,
  businessHours: BusinessHourRule[]
): TimeIntervalMs[] {
  const dayStart = DateTime.fromISO(date, { zone: timezone });
  if (!dayStart.isValid) {
    throw new Error(`Fecha o zona horaria inválida: ${date} (${timezone})`);
  }

  const weekday = getWeekdaySundayZero(dayStart);
  const matchingRules = businessHours.filter((bh) => bh.weekday === weekday);

  const windows: TimeIntervalMs[] = [];
  for (const rule of matchingRules) {
    const openParts = rule.open_time.split(':').map(Number);
    const closeParts = rule.close_time.split(':').map(Number);

    const openDt = dayStart.set({
      hour: openParts[0] || 0,
      minute: openParts[1] || 0,
      second: openParts[2] || 0,
      millisecond: 0,
    });
    const closeDt = dayStart.set({
      hour: closeParts[0] || 0,
      minute: closeParts[1] || 0,
      second: closeParts[2] || 0,
      millisecond: 0,
    });

    if (closeDt.toMillis() > openDt.toMillis()) {
      windows.push({
        startMs: openDt.toMillis(),
        endMs: closeDt.toMillis(),
      });
    }
  }

  return windows.sort((a, b) => a.startMs - b.startMs);
}

/**
 * Calcula los horarios libres disponibles para un servicio y una fecha.
 */
export function calculateAvailableSlots(input: AvailabilityInput): AvailableSlot[] {
  const {
    date,
    timezone,
    durationMin,
    slotIntervalMin,
    businessHours,
    timeBlocks,
    confirmedAppointments,
    now = new Date(),
  } = input;

  if (durationMin <= 0 || slotIntervalMin <= 0) {
    return [];
  }

  const openWindows = buildOpenWindowsForDate(date, timezone, businessHours);
  if (openWindows.length === 0) {
    return [];
  }

  const blockIntervals: TimeIntervalMs[] = timeBlocks.map((b) => ({
    startMs: b.start_at.getTime(),
    endMs: b.end_at.getTime(),
  }));

  const freeWindows = subtractIntervals(openWindows, blockIntervals);

  const appointmentIntervals: TimeIntervalMs[] = confirmedAppointments.map((a) => ({
    startMs: a.start_at.getTime(),
    endMs: a.end_at.getTime(),
  }));

  const durationMs = durationMin * 60 * 1000;
  const stepMs = slotIntervalMin * 60 * 1000;
  const nowMs = now.getTime();
  const slots: AvailableSlot[] = [];

  for (const win of freeWindows) {
    for (let startMs = win.startMs; startMs + durationMs <= win.endMs; startMs += stepMs) {
      if (startMs <= nowMs) {
        continue;
      }

      const candidate: TimeIntervalMs = {
        startMs,
        endMs: startMs + durationMs,
      };

      const overlapsAppointment = appointmentIntervals.some((appt) =>
        intervalsOverlap(candidate, appt)
      );

      if (!overlapsAppointment) {
        const startDt = DateTime.fromMillis(candidate.startMs, { zone: 'utc' });
        const endDt = DateTime.fromMillis(candidate.endMs, { zone: 'utc' });
        const localDt = startDt.setZone(timezone);

        slots.push({
          startAt: startDt.toISO()!,
          endAt: endDt.toISO()!,
          localTime: localDt.toFormat('HH:mm'),
        });
      }
    }
  }

  return slots;
}

/**
 * Verifica si un intervalo [startAt, endAt] está completamente contenido en alguna franja de atención del negocio
 * y no se superpone con bloqueos.
 */
export function isIntervalWithinBusinessSchedule(params: {
  startAt: Date;
  endAt: Date;
  timezone: string;
  businessHours: BusinessHourRule[];
  timeBlocks: Array<{ start_at: Date; end_at: Date }>;
}): { valid: boolean; reason?: string } {
  const { startAt, endAt, timezone, businessHours, timeBlocks } = params;

  const localStart = DateTime.fromJSDate(startAt, { zone: 'utc' }).setZone(timezone);
  const localEnd = DateTime.fromJSDate(endAt, { zone: 'utc' }).setZone(timezone);

  const dateStr = localStart.toFormat('yyyy-MM-dd');
  if (localEnd.toFormat('yyyy-MM-dd') !== dateStr) {
    // Un turno no puede cruzar fuera del día de apertura si el horario es por día
    const windows = buildOpenWindowsForDate(dateStr, timezone, businessHours);
    const fitsWindow = windows.some(
      (w) => startAt.getTime() >= w.startMs && endAt.getTime() <= w.endMs
    );
    if (!fitsWindow) {
      return { valid: false, reason: 'El turno excede el horario de atención del día' };
    }
  }

  const openWindows = buildOpenWindowsForDate(dateStr, timezone, businessHours);
  const candidate: TimeIntervalMs = {
    startMs: startAt.getTime(),
    endMs: endAt.getTime(),
  };

  const withinOpenWindow = openWindows.some(
    (w) => candidate.startMs >= w.startMs && candidate.endMs <= w.endMs
  );
  if (!withinOpenWindow) {
    return { valid: false, reason: 'El horario elegido está fuera del horario de atención' };
  }

  const overlapsBlock = timeBlocks.some((b) =>
    intervalsOverlap(candidate, {
      startMs: b.start_at.getTime(),
      endMs: b.end_at.getTime(),
    })
  );
  if (overlapsBlock) {
    return { valid: false, reason: 'El horario elegido coincide con un bloqueo o feriado' };
  }

  return { valid: true };
}
