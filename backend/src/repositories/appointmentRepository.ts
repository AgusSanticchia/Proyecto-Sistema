import { DbClient, pool } from '../config/db';
import {
  AdminStats,
  Appointment,
  AppointmentDetailed,
  AppointmentStatus,
} from '../types';

interface AppointmentDetailedRow extends AppointmentDetailed {
  service_price: number;
}

function mapDetailed(row: AppointmentDetailedRow): AppointmentDetailed {
  return {
    ...row,
    service_price: Number(row.service_price),
  };
}

export const appointmentRepository = {
  async findById(id: string, db: DbClient = pool): Promise<Appointment | null> {
    const res = await db.query<Appointment>(
      `SELECT id, business_id, service_id, customer_id, start_at, end_at, status, reminder_sent, created_at
       FROM appointments
       WHERE id = $1
       LIMIT 1`,
      [id]
    );
    return res.rows[0] ?? null;
  },

  async findDetailedById(
    id: string,
    db: DbClient = pool
  ): Promise<AppointmentDetailed | null> {
    const res = await db.query<AppointmentDetailedRow>(
      `SELECT a.id, a.business_id, a.service_id, a.customer_id, a.start_at, a.end_at,
              a.status, a.reminder_sent, a.created_at,
              s.name AS service_name, s.duration_min AS service_duration_min, s.price AS service_price,
              u.name AS customer_name, u.email AS customer_email,
              b.name AS business_name, b.timezone AS business_timezone
       FROM appointments a
       JOIN services s ON s.id = a.service_id
       JOIN users u ON u.id = a.customer_id
       JOIN businesses b ON b.id = a.business_id
       WHERE a.id = $1
       LIMIT 1`,
      [id]
    );
    return res.rows[0] ? mapDetailed(res.rows[0]) : null;
  },

  async listConfirmedInRange(
    businessId: string,
    from: Date,
    to: Date,
    db: DbClient = pool
  ): Promise<Appointment[]> {
    const res = await db.query<Appointment>(
      `SELECT id, business_id, service_id, customer_id, start_at, end_at, status, reminder_sent, created_at
       FROM appointments
       WHERE business_id = $1
         AND status = 'CONFIRMED'
         AND start_at < $3
         AND end_at > $2
       ORDER BY start_at ASC`,
      [businessId, from, to]
    );
    return res.rows;
  },

  async listByCustomer(
    customerId: string,
    db: DbClient = pool
  ): Promise<AppointmentDetailed[]> {
    const res = await db.query<AppointmentDetailedRow>(
      `SELECT a.id, a.business_id, a.service_id, a.customer_id, a.start_at, a.end_at,
              a.status, a.reminder_sent, a.created_at,
              s.name AS service_name, s.duration_min AS service_duration_min, s.price AS service_price,
              u.name AS customer_name, u.email AS customer_email,
              b.name AS business_name, b.timezone AS business_timezone
       FROM appointments a
       JOIN services s ON s.id = a.service_id
       JOIN users u ON u.id = a.customer_id
       JOIN businesses b ON b.id = a.business_id
       WHERE a.customer_id = $1
       ORDER BY a.start_at DESC`,
      [customerId]
    );
    return res.rows.map(mapDetailed);
  },

  async listAgenda(
    businessId: string,
    from: Date,
    to: Date,
    db: DbClient = pool
  ): Promise<AppointmentDetailed[]> {
    const res = await db.query<AppointmentDetailedRow>(
      `SELECT a.id, a.business_id, a.service_id, a.customer_id, a.start_at, a.end_at,
              a.status, a.reminder_sent, a.created_at,
              s.name AS service_name, s.duration_min AS service_duration_min, s.price AS service_price,
              u.name AS customer_name, u.email AS customer_email,
              b.name AS business_name, b.timezone AS business_timezone
       FROM appointments a
       JOIN services s ON s.id = a.service_id
       JOIN users u ON u.id = a.customer_id
       JOIN businesses b ON b.id = a.business_id
       WHERE a.business_id = $1
         AND a.start_at < $3
         AND a.end_at > $2
       ORDER BY a.start_at ASC`,
      [businessId, from, to]
    );
    return res.rows.map(mapDetailed);
  },

  async create(
    data: {
      businessId: string;
      serviceId: string;
      customerId: string;
      startAt: Date;
      endAt: Date;
    },
    db: DbClient = pool
  ): Promise<Appointment> {
    const res = await db.query<Appointment>(
      `INSERT INTO appointments (business_id, service_id, customer_id, start_at, end_at, status)
       VALUES ($1, $2, $3, $4, $5, 'CONFIRMED')
       RETURNING id, business_id, service_id, customer_id, start_at, end_at, status, reminder_sent, created_at`,
      [data.businessId, data.serviceId, data.customerId, data.startAt, data.endAt]
    );
    return res.rows[0];
  },

  async updateStatus(
    id: string,
    status: AppointmentStatus,
    db: DbClient = pool
  ): Promise<Appointment | null> {
    const res = await db.query<Appointment>(
      `UPDATE appointments
       SET status = $2
       WHERE id = $1
       RETURNING id, business_id, service_id, customer_id, start_at, end_at, status, reminder_sent, created_at`,
      [id, status]
    );
    return res.rows[0] ?? null;
  },

  async markExpiredAsCompleted(now: Date = new Date(), db: DbClient = pool): Promise<number> {
    const res = await db.query(
      `UPDATE appointments
       SET status = 'COMPLETED'
       WHERE status = 'CONFIRMED'
         AND end_at <= $1`,
      [now]
    );
    return res.rowCount ?? 0;
  },

  async findUpcomingForReminder(
    from: Date,
    to: Date,
    db: DbClient = pool
  ): Promise<AppointmentDetailed[]> {
    const res = await db.query<AppointmentDetailedRow>(
      `SELECT a.id, a.business_id, a.service_id, a.customer_id, a.start_at, a.end_at,
              a.status, a.reminder_sent, a.created_at,
              s.name AS service_name, s.duration_min AS service_duration_min, s.price AS service_price,
              u.name AS customer_name, u.email AS customer_email,
              b.name AS business_name, b.timezone AS business_timezone
       FROM appointments a
       JOIN services s ON s.id = a.service_id
       JOIN users u ON u.id = a.customer_id
       JOIN businesses b ON b.id = a.business_id
       WHERE a.status = 'CONFIRMED'
         AND a.reminder_sent = FALSE
         AND a.start_at >= $1
         AND a.start_at <= $2`,
      [from, to]
    );
    return res.rows.map(mapDetailed);
  },

  async markReminderSent(id: string, db: DbClient = pool): Promise<void> {
    await db.query(
      `UPDATE appointments
       SET reminder_sent = TRUE
       WHERE id = $1`,
      [id]
    );
  },

  async getStats(
    businessId: string,
    timezone: string,
    from: Date,
    to: Date,
    db: DbClient = pool
  ): Promise<AdminStats> {
    const summaryRes = await db.query<{
      total: string;
      confirmed: string;
      completed: string;
      cancelled: string;
      no_show: string;
    }>(
      `SELECT
         COUNT(*)::text AS total,
         COUNT(*) FILTER (WHERE status = 'CONFIRMED')::text AS confirmed,
         COUNT(*) FILTER (WHERE status = 'COMPLETED')::text AS completed,
         COUNT(*) FILTER (WHERE status = 'CANCELLED')::text AS cancelled,
         COUNT(*) FILTER (WHERE status = 'NO_SHOW')::text AS no_show
       FROM appointments
       WHERE business_id = $1
         AND start_at >= $2
         AND start_at <= $3`,
      [businessId, from, to]
    );

    const s = summaryRes.rows[0];
    const total = Number(s?.total ?? 0);
    const confirmed = Number(s?.confirmed ?? 0);
    const completed = Number(s?.completed ?? 0);
    const cancelled = Number(s?.cancelled ?? 0);
    const noShow = Number(s?.no_show ?? 0);
    const cancellationRate = total > 0 ? Number(((cancelled / total) * 100).toFixed(1)) : 0;

    const perDayRes = await db.query<{
      date: string;
      total: string;
      confirmed: string;
      completed: string;
      cancelled: string;
    }>(
      `SELECT
         TO_CHAR(start_at AT TIME ZONE $2, 'YYYY-MM-DD') AS date,
         COUNT(*)::text AS total,
         COUNT(*) FILTER (WHERE status = 'CONFIRMED')::text AS confirmed,
         COUNT(*) FILTER (WHERE status = 'COMPLETED')::text AS completed,
         COUNT(*) FILTER (WHERE status = 'CANCELLED')::text AS cancelled
       FROM appointments
       WHERE business_id = $1
         AND start_at >= $3
         AND start_at <= $4
       GROUP BY 1
       ORDER BY 1 ASC`,
      [businessId, timezone, from, to]
    );

    const topServicesRes = await db.query<{
      service_id: string;
      service_name: string;
      count: string;
      revenue: string;
    }>(
      `SELECT
         s.id AS service_id,
         s.name AS service_name,
         COUNT(a.id)::text AS count,
         COALESCE(SUM(CASE WHEN a.status IN ('CONFIRMED', 'COMPLETED') THEN s.price ELSE 0 END), 0)::text AS revenue
       FROM appointments a
       JOIN services s ON s.id = a.service_id
       WHERE a.business_id = $1
         AND a.start_at >= $2
         AND a.start_at <= $3
       GROUP BY s.id, s.name
       ORDER BY COUNT(a.id) DESC, s.name ASC
       LIMIT 10`,
      [businessId, from, to]
    );

    return {
      summary: {
        total,
        confirmed,
        completed,
        cancelled,
        noShow,
        cancellationRate,
      },
      appointmentsPerDay: perDayRes.rows.map((r) => ({
        date: r.date,
        total: Number(r.total),
        confirmed: Number(r.confirmed),
        completed: Number(r.completed),
        cancelled: Number(r.cancelled),
      })),
      topServices: topServicesRes.rows.map((r) => ({
        serviceId: r.service_id,
        serviceName: r.service_name,
        count: Number(r.count),
        revenue: Number(r.revenue),
      })),
    };
  },
};
