import { DbClient, pool } from '../config/db';
import { User, UserRole } from '../types';

export const userRepository = {
  async findByEmail(email: string, db: DbClient = pool): Promise<User | null> {
    const res = await db.query<User>(
      `SELECT id, name, email, password_hash, role, created_at
       FROM users
       WHERE LOWER(email) = LOWER($1)
       LIMIT 1`,
      [email]
    );
    return res.rows[0] ?? null;
  },

  async findById(id: string, db: DbClient = pool): Promise<User | null> {
    const res = await db.query<User>(
      `SELECT id, name, email, password_hash, role, created_at
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [id]
    );
    return res.rows[0] ?? null;
  },

  async create(
    data: { name: string; email: string; passwordHash: string; role: UserRole },
    db: DbClient = pool
  ): Promise<User> {
    const res = await db.query<User>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, LOWER($2), $3, $4)
       RETURNING id, name, email, password_hash, role, created_at`,
      [data.name, data.email, data.passwordHash, data.role]
    );
    return res.rows[0];
  },
};
