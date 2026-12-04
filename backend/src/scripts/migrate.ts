import fs from 'fs';
import path from 'path';
import { closePool, pool } from '../config/db';

function resolveMigrationsDir(): string {
  const candidates = [
    path.resolve(process.cwd(), '../db/migrations'),
    path.resolve(process.cwd(), 'db/migrations'),
    path.resolve(__dirname, '../../../db/migrations'),
  ];

  for (const dir of candidates) {
    if (fs.existsSync(dir)) {
      return dir;
    }
  }
  throw new Error('No se encontró el directorio db/migrations');
}

export async function runMigrations(): Promise<void> {
  const migrationsDir = resolveMigrationsDir();
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    for (const file of files) {
      const check = await client.query(
        'SELECT 1 FROM schema_migrations WHERE filename = $1',
        [file]
      );
      if (check.rowCount && check.rowCount > 0) {
        continue;
      }

      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.info(`[MIGRATE] Aplicada migración: ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    client.release();
  }
}

if (require.main === module) {
  runMigrations()
    .then(async () => {
      console.info('[MIGRATE] Migraciones completadas.');
      await closePool();
    })
    .catch(async (err) => {
      console.error('[MIGRATE] Error ejecutando migraciones:', err);
      await closePool();
      process.exit(1);
    });
}
