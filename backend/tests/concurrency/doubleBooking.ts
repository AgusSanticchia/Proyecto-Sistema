/**
 * Script de prueba de concurrencia (PDF sección 10):
 * Lanza múltiples reservas simultáneas para el mismo servicio y horario
 * contra la API levantada y verifica que exactamente UNA tenga éxito (201)
 * y el resto reciba 409 Conflict gracias a la restricción EXCLUDE USING gist.
 *
 * Uso:
 *   API_URL=http://localhost:3001 npx tsx tests/concurrency/doubleBooking.ts
 */

import { DateTime } from 'luxon';

const API_URL = process.env.API_URL || 'http://localhost:3001';

async function jsonFetch(path: string, options: RequestInit = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

async function main() {
  console.log(`Ejecutando prueba de concurrencia contra ${API_URL}...`);

  // 1. Obtener servicios públicos
  const servicesRes = await jsonFetch('/services');
  if (servicesRes.status !== 200 || !servicesRes.body.services?.length) {
    throw new Error('No hay servicios activos. Ejecuta primero el seed.');
  }
  const service = servicesRes.body.services[0];
  const timezone = servicesRes.body.business?.timezone || 'America/Argentina/Buenos_Aires';

  // 2. Registrar dos clientes temporales para competir por el mismo turno
  const suffix = Date.now();
  const [c1, c2] = await Promise.all([
    jsonFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Concurrencia A',
        email: `conc-a-${suffix}@test.local`,
        password: 'Password123',
      }),
    }),
    jsonFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Concurrencia B',
        email: `conc-b-${suffix}@test.local`,
        password: 'Password123',
      }),
    }),
  ]);

  if (c1.status !== 201 || c2.status !== 201) {
    throw new Error('No se pudieron registrar los clientes de prueba');
  }

  // 3. Buscar un día futuro con slots libres
  let targetSlot: string | null = null;
  for (let offset = 1; offset <= 10; offset++) {
    const dateStr = DateTime.now()
      .setZone(timezone)
      .plus({ days: offset })
      .toFormat('yyyy-MM-dd');
    const avail = await jsonFetch(
      `/availability?serviceId=${service.id}&date=${dateStr}`,
      {
        headers: { Authorization: `Bearer ${c1.body.token}` },
      }
    );
    if (avail.body.slots?.length > 0) {
      targetSlot = avail.body.slots[0].startAt;
      break;
    }
  }

  if (!targetSlot) {
    throw new Error('No se encontraron horarios libres en los próximos 10 días');
  }

  console.log(`Intentando reservar simultáneamente el horario: ${targetSlot}`);

  // 4. Disparar 5 solicitudes concurrentes por el mismo horario
  const tokens = [
    c1.body.token,
    c2.body.token,
    c1.body.token,
    c2.body.token,
    c1.body.token,
  ];

  const results = await Promise.all(
    tokens.map((token) =>
      jsonFetch('/appointments', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ serviceId: service.id, startAt: targetSlot }),
      })
    )
  );

  const created = results.filter((r) => r.status === 201);
  const conflicts = results.filter((r) => r.status === 409);

  console.log('Resultados:', results.map((r) => r.status));

  if (created.length !== 1 || conflicts.length !== tokens.length - 1) {
    throw new Error(
      `Se esperaba exactamente 1 éxito (201) y ${tokens.length - 1} conflictos (409), pero se obtuvo ${created.length} éxitos y ${conflicts.length} conflictos.`
    );
  }

  console.log(
    `OK: Solo 1 reserva tuvo éxito (id=${created[0].body.appointment.id}) y las demás devolvieron 409 Conflict.`
  );
}

main().catch((err) => {
  console.error('Fallo en la prueba de concurrencia:', err);
  process.exit(1);
});
