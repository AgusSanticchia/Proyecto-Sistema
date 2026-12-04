import bcrypt from 'bcryptjs';
import { DateTime } from 'luxon';
import { closePool, withTransaction } from '../config/db';
import { runMigrations } from './migrate';

export async function runSeed(): Promise<void> {
  await runMigrations();

  await withTransaction(async (client) => {
    const existingAdmin = await client.query<{ id: string }>(
      `SELECT id FROM users WHERE email = 'admin@turnos.local'`
    );
    if (existingAdmin.rowCount && existingAdmin.rowCount > 0) {
      console.info('[SEED] Los datos de demostración ya existen. Omitiendo.');
      return;
    }

    const adminHash = await bcrypt.hash('Admin123!', 10);
    const clientHash = await bcrypt.hash('Cliente123!', 10);

    const adminRes = await client.query<{ id: string }>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ('Lucía Gómez', 'admin@turnos.local', $1, 'ADMIN')
       RETURNING id`,
      [adminHash]
    );
    const adminId = adminRes.rows[0].id;

    const client1Res = await client.query<{ id: string }>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ('Martín Pérez', 'cliente@turnos.local', $1, 'CLIENT')
       RETURNING id`,
      [clientHash]
    );
    const client1Id = client1Res.rows[0].id;

    const client2Res = await client.query<{ id: string }>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ('Sofía Rodríguez', 'sofia@turnos.local', $1, 'CLIENT')
       RETURNING id`,
      [clientHash]
    );
    const client2Id = client2Res.rows[0].id;

    const timezone = 'America/Argentina/Buenos_Aires';
    const businessRes = await client.query<{ id: string }>(
      `INSERT INTO businesses (owner_id, name, timezone, slot_interval_min, min_cancel_hours)
       VALUES ($1, 'Estudio & Barbería Norte', $2, 30, 2)
       RETURNING id`,
      [adminId, timezone]
    );
    const businessId = businessRes.rows[0].id;

    const servicesData = [
      { name: 'Corte clásico', duration: 30, price: 12000 },
      { name: 'Corte + Barba completa', duration: 60, price: 19500 },
      { name: 'Coloración y estilizado', duration: 90, price: 32000 },
      { name: 'Perfilado de cejas y barba', duration: 30, price: 9500 },
    ];

    const serviceIds: string[] = [];
    for (const s of servicesData) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO services (business_id, name, duration_min, price, active)
         VALUES ($1, $2, $3, $4, TRUE)
         RETURNING id`,
        [businessId, s.name, s.duration, s.price]
      );
      serviceIds.push(res.rows[0].id);
    }

    // Lunes (1) a Viernes (5): 09:00-13:00 y 15:00-20:00; Sábado (6): 09:00-14:00
    for (let weekday = 1; weekday <= 5; weekday++) {
      await client.query(
        `INSERT INTO business_hours (business_id, weekday, open_time, close_time)
         VALUES ($1, $2, '09:00', '13:00'), ($1, $2, '15:00', '20:00')`,
        [businessId, weekday]
      );
    }
    await client.query(
      `INSERT INTO business_hours (business_id, weekday, open_time, close_time)
       VALUES ($1, 6, '09:00', '14:00')`,
      [businessId]
    );

    // Próximo día hábil para turnos demo
    let nextBizDay = DateTime.now().setZone(timezone).plus({ days: 1 }).startOf('day');
    while (nextBizDay.weekday === 7) {
      nextBizDay = nextBizDay.plus({ days: 1 });
    }

    const slot1Start = nextBizDay.set({ hour: 10, minute: 0 }).toUTC().toJSDate();
    const slot1End = nextBizDay.set({ hour: 10, minute: 30 }).toUTC().toJSDate();

    const slot2Start = nextBizDay.set({ hour: 11, minute: 0 }).toUTC().toJSDate();
    const slot2End = nextBizDay.set({ hour: 12, minute: 0 }).toUTC().toJSDate();

    // Turnos pasados para poblar estadísticas
    const yesterday = DateTime.now().setZone(timezone).minus({ days: 1 }).startOf('day');
    const past1Start = yesterday.set({ hour: 10, minute: 0 }).toUTC().toJSDate();
    const past1End = yesterday.set({ hour: 10, minute: 30 }).toUTC().toJSDate();

    const twoDaysAgo = DateTime.now().setZone(timezone).minus({ days: 2 }).startOf('day');
    const past2Start = twoDaysAgo.set({ hour: 16, minute: 0 }).toUTC().toJSDate();
    const past2End = twoDaysAgo.set({ hour: 17, minute: 0 }).toUTC().toJSDate();

    await client.query(
      `INSERT INTO appointments (business_id, service_id, customer_id, start_at, end_at, status)
       VALUES
         ($1, $2, $4, $6, $7, 'CONFIRMED'),
         ($1, $3, $5, $8, $9, 'CONFIRMED'),
         ($1, $2, $4, $10, $11, 'COMPLETED'),
         ($1, $3, $5, $12, $13, 'CANCELLED')`,
      [
        businessId,
        serviceIds[0],
        serviceIds[1],
        client1Id,
        client2Id,
        slot1Start,
        slot1End,
        slot2Start,
        slot2End,
        past1Start,
        past1End,
        past2Start,
        past2End,
      ]
    );

    // Bloqueo de ejemplo en 5 días
    const blockDay = DateTime.now().setZone(timezone).plus({ days: 5 }).startOf('day');
    await client.query(
      `INSERT INTO time_blocks (business_id, start_at, end_at, reason)
       VALUES ($1, $2, $3, 'Capacitación del equipo')`,
      [
        businessId,
        blockDay.set({ hour: 15, minute: 0 }).toUTC().toJSDate(),
        blockDay.set({ hour: 18, minute: 0 }).toUTC().toJSDate(),
      ]
    );

    console.info('[SEED] Datos de demostración cargados correctamente.');
    console.info('       Admin demo:   admin@turnos.local / Admin123!');
    console.info('       Cliente demo: cliente@turnos.local / Cliente123!');
  });
}

if (require.main === module) {
  runSeed()
    .then(async () => {
      await closePool();
    })
    .catch(async (err) => {
      console.error('[SEED] Error cargando datos:', err);
      await closePool().catch(() => undefined);
      process.exit(1);
    });
}
