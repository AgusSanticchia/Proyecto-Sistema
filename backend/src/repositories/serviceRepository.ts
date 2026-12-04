import { DbClient, pool } from '../config/db';
import { Service } from '../types';

interface ServiceRow {
  id: string;
  business_id: string;
  name: string;
  duration_min: number;
  price: string | number;
  active: boolean;
  created_at: Date;
}

function mapService(row: ServiceRow): Service {
  return {
    ...row,
    price: Number(row.price),
  };
}

export const serviceRepository = {
  async listByBusiness(
    businessId: string,
    includeInactive = false,
    db: DbClient = pool
  ): Promise<Service[]> {
    const query = includeInactive
      ? `SELECT id, business_id, name, duration_min, price, active, created_at
         FROM services
         WHERE business_id = $1
         ORDER BY active DESC, name ASC`
      : `SELECT id, business_id, name, duration_min, price, active, created_at
         FROM services
         WHERE business_id = $1 AND active = TRUE
         ORDER BY name ASC`;

    const res = await db.query<ServiceRow>(query, [businessId]);
    return res.rows.map(mapService);
  },

  async findById(id: string, db: DbClient = pool): Promise<Service | null> {
    const res = await db.query<ServiceRow>(
      `SELECT id, business_id, name, duration_min, price, active, created_at
       FROM services
       WHERE id = $1
       LIMIT 1`,
      [id]
    );
    return res.rows[0] ? mapService(res.rows[0]) : null;
  },

  async create(
    data: {
      businessId: string;
      name: string;
      durationMin: number;
      price: number;
    },
    db: DbClient = pool
  ): Promise<Service> {
    const res = await db.query<ServiceRow>(
      `INSERT INTO services (business_id, name, duration_min, price, active)
       VALUES ($1, $2, $3, $4, TRUE)
       RETURNING id, business_id, name, duration_min, price, active, created_at`,
      [data.businessId, data.name, data.durationMin, data.price]
    );
    return mapService(res.rows[0]);
  },

  async update(
    id: string,
    businessId: string,
    data: {
      name?: string;
      durationMin?: number;
      price?: number;
      active?: boolean;
    },
    db: DbClient = pool
  ): Promise<Service | null> {
    const res = await db.query<ServiceRow>(
      `UPDATE services
       SET name = COALESCE($3, name),
           duration_min = COALESCE($4, duration_min),
           price = COALESCE($5, price),
           active = COALESCE($6, active)
       WHERE id = $1 AND business_id = $2
       RETURNING id, business_id, name, duration_min, price, active, created_at`,
      [
        id,
        businessId,
        data.name ?? null,
        data.durationMin ?? null,
        data.price ?? null,
        data.active ?? null,
      ]
    );
    return res.rows[0] ? mapService(res.rows[0]) : null;
  },

  async deactivate(
    id: string,
    businessId: string,
    db: DbClient = pool
  ): Promise<Service | null> {
    const res = await db.query<ServiceRow>(
      `UPDATE services
       SET active = FALSE
       WHERE id = $1 AND business_id = $2
       RETURNING id, business_id, name, duration_min, price, active, created_at`,
      [id, businessId]
    );
    return res.rows[0] ? mapService(res.rows[0]) : null;
  },
};
