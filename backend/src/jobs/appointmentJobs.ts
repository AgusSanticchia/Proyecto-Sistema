import cron from 'node-cron';
import { env } from '../config/env';
import { appointmentRepository } from '../repositories/appointmentRepository';
import { emailService } from '../services/emailService';

export async function runReminderJob(now: Date = new Date()): Promise<number> {
  const windowStart = new Date(now.getTime() + 15 * 60 * 1000);
  const windowEnd = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const upcoming = await appointmentRepository.findUpcomingForReminder(
    windowStart,
    windowEnd
  );

  let sentCount = 0;
  for (const appt of upcoming) {
    try {
      await emailService.sendAppointmentReminder(appt);
      await appointmentRepository.markReminderSent(appt.id);
      sentCount += 1;
    } catch (err) {
      console.error(`Error enviando recordatorio para turno ${appt.id}:`, err);
    }
  }
  return sentCount;
}

export async function runCloseExpiredJob(now: Date = new Date()): Promise<number> {
  return appointmentRepository.markExpiredAsCompleted(now);
}

export function startScheduledJobs(): void {
  if (!env.enableCron) {
    return;
  }

  // Cada 15 minutos: marcar turnos vencidos como COMPLETED y enviar recordatorios
  cron.schedule('*/15 * * * *', async () => {
    try {
      const closed = await runCloseExpiredJob();
      const reminded = await runReminderJob();
      if (closed > 0 || reminded > 0) {
        console.info(
          `[CRON] Turnos cerrados: ${closed}, recordatorios enviados: ${reminded}`
        );
      }
    } catch (err) {
      console.error('[CRON] Error ejecutando tareas programadas:', err);
    }
  });

  console.info('[CRON] Tareas programadas iniciadas (cada 15 minutos)');
}
