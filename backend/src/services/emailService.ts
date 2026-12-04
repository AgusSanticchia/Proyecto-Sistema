import nodemailer from 'nodemailer';
import { DateTime } from 'luxon';
import { env } from '../config/env';
import { AppointmentDetailed } from '../types';

function formatLocalDateTime(date: Date, timezone: string): string {
  return DateTime.fromJSDate(date, { zone: 'utc' })
    .setZone(timezone)
    .setLocale('es')
    .toFormat("cccc d 'de' LLLL yyyy 'a las' HH:mm");
}

function createTransporter() {
  if (!env.smtpHost) {
    return null;
  }
  return nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth:
      env.smtpUser && env.smtpPass
        ? { user: env.smtpUser, pass: env.smtpPass }
        : undefined,
  });
}

async function sendMail(to: string, subject: string, text: string): Promise<void> {
  const transporter = createTransporter();

  if (!transporter) {
    if (!env.isTest) {
      console.info(`[EMAIL MOCK] To: ${to} | Subject: ${subject}\n${text}`);
    }
    return;
  }

  await transporter.sendMail({
    from: env.smtpFrom,
    to,
    subject,
    text,
  });
}

export const emailService = {
  async sendAppointmentConfirmation(appt: AppointmentDetailed): Promise<void> {
    const when = formatLocalDateTime(appt.start_at, appt.business_timezone);
    await sendMail(
      appt.customer_email,
      `Turno confirmado - ${appt.business_name}`,
      `Hola ${appt.customer_name},\n\nTu turno para "${appt.service_name}" en ${appt.business_name} fue confirmado para el ${when}.\nDuración: ${appt.service_duration_min} min.\n\n¡Te esperamos!`
    );
  },

  async sendAppointmentRescheduled(appt: AppointmentDetailed): Promise<void> {
    const when = formatLocalDateTime(appt.start_at, appt.business_timezone);
    await sendMail(
      appt.customer_email,
      `Turno reprogramado - ${appt.business_name}`,
      `Hola ${appt.customer_name},\n\nTu turno para "${appt.service_name}" en ${appt.business_name} fue reprogramado para el ${when}.\n\n¡Te esperamos!`
    );
  },

  async sendAppointmentCancelled(appt: AppointmentDetailed): Promise<void> {
    const when = formatLocalDateTime(appt.start_at, appt.business_timezone);
    await sendMail(
      appt.customer_email,
      `Turno cancelado - ${appt.business_name}`,
      `Hola ${appt.customer_name},\n\nTu turno para "${appt.service_name}" del ${when} en ${appt.business_name} fue cancelado.`
    );
  },

  async sendAppointmentReminder(appt: AppointmentDetailed): Promise<void> {
    const when = formatLocalDateTime(appt.start_at, appt.business_timezone);
    await sendMail(
      appt.customer_email,
      `Recordatorio de turno - ${appt.business_name}`,
      `Hola ${appt.customer_name},\n\nTe recordamos tu turno para "${appt.service_name}" en ${appt.business_name} el ${when}.\n\n¡Te esperamos!`
    );
  },
};
