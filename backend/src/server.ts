import { createApp } from './app';
import { closePool } from './config/db';
import { env } from './config/env';
import { startScheduledJobs } from './jobs/appointmentJobs';

const app = createApp();

const server = app.listen(env.port, () => {
  console.info(`API de Turnos escuchando en http://localhost:${env.port}`);
  startScheduledJobs();
});

async function shutdown(signal: string) {
  console.info(`Recibida señal ${signal}, cerrando servidor...`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
