import { DateTime } from 'luxon';
import {
  calculateAvailableSlots,
  intervalsOverlap,
  isIntervalWithinBusinessSchedule,
  subtractIntervals,
} from '../../src/utils/availabilityCalculator';

const TZ = 'America/Argentina/Buenos_Aires'; // UTC-3 (sin DST)

function utcFromLocal(isoLocal: string, zone = TZ): Date {
  return DateTime.fromISO(isoLocal, { zone }).toUTC().toJSDate();
}

describe('intervalsOverlap', () => {
  it('detecta solapamiento parcial y total', () => {
    const a = { startMs: 1000, endMs: 2000 };
    expect(intervalsOverlap(a, { startMs: 1500, endMs: 2500 })).toBe(true);
    expect(intervalsOverlap(a, { startMs: 500, endMs: 1500 })).toBe(true);
    expect(intervalsOverlap(a, { startMs: 1200, endMs: 1800 })).toBe(true);
    expect(intervalsOverlap(a, { startMs: 500, endMs: 2500 })).toBe(true);
  });

  it('permite turnos consecutivos sin hueco (borde exacto)', () => {
    const a = { startMs: 1000, endMs: 2000 };
    expect(intervalsOverlap(a, { startMs: 2000, endMs: 3000 })).toBe(false);
    expect(intervalsOverlap(a, { startMs: 0, endMs: 1000 })).toBe(false);
  });
});

describe('subtractIntervals', () => {
  it('resta bloqueos que cruzan medianoche sobre la ventana del día', () => {
    const win = {
      startMs: utcFromLocal('2026-11-10T09:00').getTime(),
      endMs: utcFromLocal('2026-11-10T18:00').getTime(),
    };
    const midnightBlock = {
      startMs: utcFromLocal('2026-11-09T22:00').getTime(),
      endMs: utcFromLocal('2026-11-10T11:00').getTime(),
    };

    const result = subtractIntervals([win], [midnightBlock]);
    expect(result).toHaveLength(1);
    expect(result[0].startMs).toBe(utcFromLocal('2026-11-10T11:00').getTime());
    expect(result[0].endMs).toBe(utcFromLocal('2026-11-10T18:00').getTime());
  });
});

describe('calculateAvailableSlots', () => {
  const mondayHours = [{ weekday: 1, open_time: '09:00', close_time: '13:00' }];
  const mondayDate = '2026-11-09'; // Lunes
  const earlyNow = utcFromLocal('2026-11-09T07:00');

  it('incluye un turno que termina justo en el horario de cierre y descarta el que lo excede', () => {
    const slots = calculateAvailableSlots({
      date: mondayDate,
      timezone: TZ,
      durationMin: 60,
      slotIntervalMin: 30,
      businessHours: mondayHours,
      timeBlocks: [],
      confirmedAppointments: [],
      now: earlyNow,
    });

    const localTimes = slots.map((s) => s.localTime);
    expect(localTimes).toEqual([
      '09:00',
      '09:30',
      '10:00',
      '10:30',
      '11:00',
      '11:30',
      '12:00', // 12:00 + 60m = 13:00 exacto
    ]);
    expect(localTimes).not.toContain('12:30');
  });

  it('permite turnos consecutivos sin hueco alrededor de un turno confirmado', () => {
    const slots = calculateAvailableSlots({
      date: mondayDate,
      timezone: TZ,
      durationMin: 30,
      slotIntervalMin: 30,
      businessHours: mondayHours,
      timeBlocks: [],
      confirmedAppointments: [
        {
          start_at: utcFromLocal('2026-11-09T10:00'),
          end_at: utcFromLocal('2026-11-09T11:00'),
        },
      ],
      now: earlyNow,
    });

    const localTimes = slots.map((s) => s.localTime);
    expect(localTimes).toContain('09:30'); // 09:30-10:00 consecutivo antes
    expect(localTimes).not.toContain('10:00');
    expect(localTimes).not.toContain('10:30');
    expect(localTimes).toContain('11:00'); // 11:00-11:30 consecutivo después
  });

  it('descarta horarios en el pasado según now', () => {
    const slots = calculateAvailableSlots({
      date: mondayDate,
      timezone: TZ,
      durationMin: 30,
      slotIntervalMin: 30,
      businessHours: mondayHours,
      timeBlocks: [],
      confirmedAppointments: [],
      now: utcFromLocal('2026-11-09T11:30'),
    });

    expect(slots.map((s) => s.localTime)).toEqual(['12:00', '12:30']);
  });

  it('respeta bloqueos que cruzan medianoche', () => {
    const slots = calculateAvailableSlots({
      date: mondayDate,
      timezone: TZ,
      durationMin: 30,
      slotIntervalMin: 30,
      businessHours: mondayHours,
      timeBlocks: [
        {
          start_at: utcFromLocal('2026-11-08T23:00'),
          end_at: utcFromLocal('2026-11-09T11:30'),
        },
      ],
      confirmedAppointments: [],
      now: earlyNow,
    });

    expect(slots.map((s) => s.localTime)).toEqual(['11:30', '12:00', '12:30']);
  });

  it('maneja cambios de horario de verano (DST) correctamente', () => {
    // 2026-11-01 en America/New_York: el reloj retrocede de 02:00 EDT a 01:00 EST (día de 25h)
    const dstZone = 'America/New_York';
    const slots = calculateAvailableSlots({
      date: '2026-11-01',
      timezone: dstZone,
      durationMin: 60,
      slotIntervalMin: 60,
      businessHours: [{ weekday: 0, open_time: '09:00', close_time: '12:00' }],
      timeBlocks: [],
      confirmedAppointments: [],
      now: DateTime.fromISO('2026-11-01T07:00', { zone: dstZone }).toUTC().toJSDate(),
    });

    expect(slots.map((s) => s.localTime)).toEqual(['09:00', '10:00', '11:00']);
    // En EST (después del cambio DST), 09:00 local equivale a 14:00 UTC
    expect(slots[0].startAt).toBe('2026-11-01T14:00:00.000Z');
  });
});

describe('isIntervalWithinBusinessSchedule', () => {
  const hours = [{ weekday: 1, open_time: '09:00', close_time: '18:00' }];

  it('acepta turno dentro del horario sin bloqueos', () => {
    const res = isIntervalWithinBusinessSchedule({
      startAt: utcFromLocal('2026-11-09T17:30'),
      endAt: utcFromLocal('2026-11-09T18:00'),
      timezone: TZ,
      businessHours: hours,
      timeBlocks: [],
    });
    expect(res.valid).toBe(true);
  });

  it('rechaza turno que excede el cierre', () => {
    const res = isIntervalWithinBusinessSchedule({
      startAt: utcFromLocal('2026-11-09T17:30'),
      endAt: utcFromLocal('2026-11-09T18:30'),
      timezone: TZ,
      businessHours: hours,
      timeBlocks: [],
    });
    expect(res.valid).toBe(false);
  });

  it('rechaza turno superpuesto con un bloqueo', () => {
    const res = isIntervalWithinBusinessSchedule({
      startAt: utcFromLocal('2026-11-09T12:00'),
      endAt: utcFromLocal('2026-11-09T12:30'),
      timezone: TZ,
      businessHours: hours,
      timeBlocks: [
        {
          start_at: utcFromLocal('2026-11-09T12:15'),
          end_at: utcFromLocal('2026-11-09T13:00'),
        },
      ],
    });
    expect(res.valid).toBe(false);
    expect(res.reason).toContain('bloqueo');
  });
});
