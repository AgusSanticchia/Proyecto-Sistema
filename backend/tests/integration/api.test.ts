import request from 'supertest';
import bcrypt from 'bcryptjs';
import { DateTime } from 'luxon';
import { createApp } from '../../src/app';
import { closePool, pool } from '../../src/config/db';
import { runMigrations } from '../../src/scripts/migrate';

const describeIntegration =
  process.env.RUN_INTEGRATION_TESTS === 'true' ? describe : describe.skip;

describeIntegration('API Integration Tests (PostgreSQL real)', () => {
  const app = createApp();
  const tz = 'America/Argentina/Buenos_Aires';

  let adminToken = '';
  let client1Token = '';
  let client2Token = '';
  let serviceId = '';
  let appointmentId = '';
  let targetDate = '';
  let slot1StartAt = '';
  let slot2StartAt = '';

  beforeAll(async () => {
    await runMigrations();

    // Limpiar datos previos de pruebas
    await pool.query(
      'TRUNCATE appointments, time_blocks, business_hours, services, businesses, users RESTART IDENTITY CASCADE'
    );

    const adminHash = await bcrypt.hash('Admin123!', 10);
    const adminRes = await pool.query<{ id: string }>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ('Admin Test', 'admin.test@turnos.local', $1, 'ADMIN')
       RETURNING id`,
      [adminHash]
    );
    const adminId = adminRes.rows[0].id;

    await pool.query(
      `INSERT INTO businesses (owner_id, name, timezone, slot_interval_min, min_cancel_hours)
       VALUES ($1, 'Negocio Test', $2, 30, 2)`,
      [adminId, tz]
    );

    // Buscar un día hábil futuro (mañana) y abrir todo el día
    const tomorrow = DateTime.now().setZone(tz).plus({ days: 2 }).startOf('day');
    targetDate = tomorrow.toFormat('yyyy-MM-dd');
  });

  afterAll(async () => {
    await closePool();
  });

  it('autentica admin y registra dos clientes', async () => {
    const adminLogin = await request(app).post('/auth/login').send({
      email: 'admin.test@turnos.local',
      password: 'Admin123!',
    });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.token;

    const reg1 = await request(app).post('/auth/register').send({
      name: 'Cliente Uno',
      email: 'c1@test.local',
      password: 'Password123',
    });
    expect(reg1.status).toBe(201);
    client1Token = reg1.body.token;

    const reg2 = await request(app).post('/auth/register').send({
      name: 'Cliente Dos',
      email: 'c2@test.local',
      password: 'Password123',
    });
    expect(reg2.status).toBe(201);
    client2Token = reg2.body.token;
  });

  it('admin crea servicio y configura horarios; cliente no puede crear servicio (403)', async () => {
    const forbidden = await request(app)
      .post('/services')
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ name: 'Hacker', durationMin: 30, price: 100 });
    expect(forbidden.status).toBe(403);

    const createRes = await request(app)
      .post('/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Corte Prueba', durationMin: 30, price: 15000 });
    expect(createRes.status).toBe(201);
    serviceId = createRes.body.service.id;

    // Configurar todos los días de la semana 09:00 a 18:00
    const hours = Array.from({ length: 7 }, (_, weekday) => ({
      weekday,
      openTime: '09:00',
      closeTime: '18:00',
    }));

    const hoursRes = await request(app)
      .put('/admin/business-hours')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ hours });
    expect(hoursRes.status).toBe(200);
  });

  it('consulta disponibilidad, reserva y evita doble reserva simultánea (409)', async () => {
    const availRes = await request(app)
      .get(`/availability?serviceId=${serviceId}&date=${targetDate}`)
      .set('Authorization', `Bearer ${client1Token}`);
    expect(availRes.status).toBe(200);
    expect(availRes.body.slots.length).toBeGreaterThan(2);

    slot1StartAt = availRes.body.slots[0].startAt;
    slot2StartAt = availRes.body.slots[1].startAt;

    // Dos clientes intentan reservar el mismo horario exactamente al mismo tiempo
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/appointments')
        .set('Authorization', `Bearer ${client1Token}`)
        .send({ serviceId, startAt: slot1StartAt }),
      request(app)
        .post('/appointments')
        .set('Authorization', `Bearer ${client2Token}`)
        .send({ serviceId, startAt: slot1StartAt }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const winner = r1.status === 201 ? r1 : r2;
    appointmentId = winner.body.appointment.id;
    const winnerToken = r1.status === 201 ? client1Token : client2Token;

    // Reprogramar el turno al slot 2 de forma atómica
    const reschedRes = await request(app)
      .patch(`/appointments/${appointmentId}/reschedule`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({ startAt: slot2StartAt });
    expect(reschedRes.status).toBe(200);
    expect(reschedRes.body.appointment.start_at).toBe(slot2StartAt);

    // El slot 1 debe volver a estar disponible
    const availAfter = await request(app)
      .get(`/availability?serviceId=${serviceId}&date=${targetDate}`)
      .set('Authorization', `Bearer ${client1Token}`);
    const startTimes = availAfter.body.slots.map((s: { startAt: string }) => s.startAt);
    expect(startTimes).toContain(slot1StartAt);
    expect(startTimes).not.toContain(slot2StartAt);

    // Cancelar el turno reprogramado
    const newId = reschedRes.body.appointment.id;
    const cancelRes = await request(app)
      .delete(`/appointments/${newId}`)
      .set('Authorization', `Bearer ${winnerToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.appointment.status).toBe('CANCELLED');
  });

  it('admin consulta agenda y estadísticas', async () => {
    const agendaRes = await request(app)
      .get(`/admin/agenda?from=${targetDate}&to=${targetDate}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(agendaRes.status).toBe(200);
    expect(Array.isArray(agendaRes.body.appointments)).toBe(true);

    const statsRes = await request(app)
      .get('/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.summary.total).toBeGreaterThanOrEqual(2);
  });
});
