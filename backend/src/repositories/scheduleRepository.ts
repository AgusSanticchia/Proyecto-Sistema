import { DbClient, pool } from '../config/db';
import { BusinessHour, TimeBlock } from '../types';

export const scheduleRepository = {
  async listBusinessHours(
    businessId: string,
    db: DbClient = pool
  ): Promise<BusinessHour[]> {
    const res = await db.query<BusinessHour>(
      `SELECT id, business_id, weekday,
              TO_CHAR(open_time, 'HH24:MI') AS open_time,
              TO_CHAR(close_time, 'HH24:MI') AS close_time
       FROM business_hours
       WHERE business_id = $1
       ORDER BY weekday ASC, open_time ASC`,
      [businessId]
    );
    return res.rows;
  },

  async replaceBusinessHours(
    businessId: string,
    hours: Array<{ weekday: number; openTime: string; closeTime: string }>,
    db: DbClient = pool
  ): Promise<BusinessHour[]> {
    await db.query(`DELETE FROM business_hours WHERE business_id = $1`, [businessId]);

    const inserted: BusinessHour[] = [];
    for (const h of hours) {
      const res = await db.query<BusinessHour>(
        `INSERT INTO business_hours (business_id, weekday, open_time, close_time)
         VALUES ($1, $2, $3::time, $4::time)
         RETURNING id, business_id, weekday,
                   TO_CHAR(open_time, 'HH24:MI') AS open_time,
                   TO_CHAR(close_time, 'HH24:MI') AS close_time`,
        [businessId, h.weekday, h.openTime, h.closeTime]
      );
      inserted.push(res.rows[0]);
    }
    return inserted;
  },

  async listTimeBlocks(
    businessId: string,
    from?: Date,
    to?: Date,
    db: DbClient = pool
  ): Promise<TimeBlock[]> {
    if (from && to) {
      const res = await db.query<TimeBlock>(
        `SELECT id, business_id, start_at, end_at, reason
         FROM time_blocks
         WHERE business_id = $1
           AND start_at < $3
           AND end_at > $2
         ORDER BY start_at ASC`,
        [businessId, from, to]
      );
      return res.rows;
    }

    const res = await db.query<TimeBlock>(
      `SELECT id, business_id, start_at, end_at, reason
       FROM time_blocks
       WHERE business_id = $1
       ORDER BY start_at ASC`,
      [businessId]
    );
    return res.rows;
  },

  async createTimeBlock(
    data: {
      businessId: string;
      startAt: Date;
      endAt: Date;
      reason: string;
    },
    db: DbClient = pool
  ): Promise<TimeBlock> {
    const res = await db.query<TimeBlock>(
      `INSERT INTO time_blocks (business_id, start_at, end_at, reason)
       VALUES ($1, $2, $3, $4)
       RETURNING id, business_id, start_at, end_at, reason`,
      [data.businessId, data.startAt, data.endAt, data.reason]
    );
    return res.rows[0];
  },

  async deleteTimeBlock(
    id: string,
    businessId: string,
    db: DbClient = pool
  ): Promise<boolean> {
    const res = await db.query(
      `DELETE FROM time_blocks
       WHERE id = $1 AND business_id = $2`,
      [id, businessId]
    );
    return (res.rowCount ?? 0) > 0;
  },
};
