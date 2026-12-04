# Sistema de turnos para pequeños negocios

Plataforma web full-stack para que pequeños negocios (barberías, consultorios, talleres, canchas) publiquen su agenda y sus clientes reserven, reprogramen y cancelen turnos online sin solapamientos.

## Características principales

- **Cliente:** registro e inicio de sesión, catálogo de servicios, consulta de horarios disponibles en tiempo real, reserva, reprogramación atómica y cancelación con anticipación mínima.
- **Administrador:** panel con agenda diaria y semanal, gestión de servicios (alta, edición, desactivación), configuración de horarios semanales, bloqueos/feriados (incluyendo bloqueos que cruzan medianoche) y estadísticas (turnos por día, servicios más pedidos, tasa de cancelación).
- **Tareas programadas (`node-cron`):** envío de recordatorios de próximos turnos y cierre automático (`COMPLETED`) de turnos vencidos.
- **Seguridad:** contraseñas con hash (`bcryptjs`), autenticación JWT con rol (`CLIENT` / `ADMIN`), autorización por rol, validación de entradas con `zod`, consultas SQL parametrizadas, `helmet`, `cors` restringido y rate limiting en login.

---

## Arquitectura

```mermaid
flowchart LR
  FE["Frontend React SPA (Vite)"] -->|REST / JSON| MW["Middlewares (JWT, Roles, Zod, Errores)"]
  MW --> CTRL["Rutas y Controladores"]
  CTRL --> SRV["Servicios (Reglas de negocio)"]
  CRON["Tareas programadas (node-cron)"] --> SRV
  SRV --> MAIL["Servicio de Email (SMTP / Mock)"]
  SRV --> REPO["Repositorios (Único acceso SQL)"]
  REPO -->|SQL parametrizado| DB["PostgreSQL (EXCLUDE USING gist)"]
```

## Modelo de datos

```mermaid
erDiagram
  users ||--o{ businesses : owns
  users ||--o{ appointments : books
  businesses ||--o{ services : offers
  businesses ||--o{ business_hours : defines
  businesses ||--o{ time_blocks : blocks
  businesses ||--o{ appointments : hosts
  services ||--o{ appointments : scheduled_for
```

---

## Decisiones técnicas clave

1. **Prevención de solapamientos en PostgreSQL (`EXCLUDE USING gist`):**
   Validar disponibilidad únicamente en la aplicación no alcanza ante dos solicitudes simultáneas (condición de carrera). La tabla `appointments` define una restricción de exclusión sobre `(business_id WITH =, tstzrange(start_at, end_at) WITH &&) WHERE (status = 'CONFIRMED')`. Si dos clientes intentan reservar el mismo horario al mismo tiempo, la base de datos garantiza atómicamente que solo uno tenga éxito y el backend traduce el código `23P01` a `409 Conflict`.
2. **Almacenamiento en UTC y visualización en la zona horaria del negocio:**
   Todos los instantes (`start_at`, `end_at`) se persisten como `TIMESTAMPTZ` en UTC y se calculan/muestran usando la zona horaria configurada en `businesses.timezone` con `luxon` (soportando cambios de horario DST y bloqueos que cruzan medianoche).
3. **Captura de duración al reservar:**
   `appointments.end_at` se calcula y guarda en el momento de la reserva (`start_at + service.duration_min`), de modo que editar la duración de un servicio en el futuro no altera los turnos ya confirmados.
4. **Reprogramación atómica e historial preservado:**
   Reprogramar cancela el turno anterior e inserta el nuevo dentro de la misma transacción (`BEGIN` / `COMMIT` / `ROLLBACK`). Los turnos cancelados nunca se eliminan para conservar el historial y las estadísticas.

---

## Cómo ejecutar el proyecto

### Opción 1: Con Docker Compose (recomendado)

```bash
docker compose up --build
```

Al iniciar, el backend ejecuta automáticamente las migraciones SQL y carga los datos de demostración:
- **Frontend:** http://localhost:5173
- **API Backend:** http://localhost:3001/health

**Usuarios de demostración:**
- **Administrador:** `admin@turnos.local` / `Admin123!`
- **Cliente:** `cliente@turnos.local` / `Cliente123!`

### Opción 2: Desarrollo local (sin Docker)

Requisitos: Node.js 20+ y PostgreSQL 15+ corriendo localmente.

1. Crear base de datos en PostgreSQL (`turnos_db`) y configurar `backend/.env` a partir de `backend/.env.example`.
2. Instalar dependencias, migrar y cargar seed en el backend:
   ```bash
   cd backend
   npm install
   npm run migrate
   npm run seed
   npm run dev
   ```
3. En otra terminal, levantar el frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

---

## Tests

### Tests unitarios (sin base de datos)
```bash
cd backend
npm test
```

### Tests de integración (requiere PostgreSQL)
```bash
cd backend
RUN_INTEGRATION_TESTS=true DATABASE_URL=postgres://turnos:turnos_secret@localhost:5432/turnos_db npm test
```

### Prueba de concurrencia (5 reservas simultáneas)
Con la API corriendo y datos seed cargados:
```bash
cd backend
npm run test:concurrency
```
