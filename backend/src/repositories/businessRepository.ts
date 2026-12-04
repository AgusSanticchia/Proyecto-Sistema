import { DbClient, pool } from '../config/db';
import { Business } from '../types';

export const businessRepository = {
  async findPrimary(db: DbClient = pool): Promise<Business | null> {
    const res = await db.query<Business>(
      `SELECT id, owner_id, name, timezone, slot_interval_min, min_cancel_hours, created_at
       FROM businesses
       ORDER BY created_at ASC
       LIMIT 1`
    );
    return res.rows[0] ?? null;
  },

  async findById(id: string, db: DbClient = pool): Promise<Business | null> {
    const res = await db.query<Business>(
      `SELECT id, owner_id, name, timezone, slot_interval_min, min_cancel_hours, created_at
       FROM businesses
       WHERE id = $1
       LIMIT 1`,
      [id]
    );
    return res.rows[0] ?? null;
  },

  async findByOwnerId(ownerId: string, db: DbClient = pool): Promise<Business | null> {
    const res = await db.query<Business>(
      `SELECT id, owner_id, name, timezone, slot_interval_min, min_cancel_hours, created_at
       FROM businesses
       WHERE owner_id = $1
       ORDER BY created_at ASC
       LIMIT 1`,
      [ownerId]
    );
    return res.rows[0] ?? null;
  },

  async create(
    data: {
      ownerId: string;
      name: string;
      timezone: string;
      slotIntervalMin?: number;
      minCancelHours?: number;
    },
    db: DbClient = pool
  ): Promise<Business> {
    const res = await db.query<Business>(
      `INSERT INTO businesses (owner_id, name, timezone, slot_interval_min, min_cancel_hours)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, owner_id, name, timezone, slot_interval_min, min_cancel_hours, created_at`,
      [
        data.ownerId,
        data.name,
        data.timezone,
        data.slotIntervalMin ?? 30,
        data.minCancelHours ?? 2,
      ]
    );
    return res.rows[0];
  },
};
