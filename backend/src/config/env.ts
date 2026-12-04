import dotenv from 'dotenv';

dotenv.config();

const isTest = process.env.NODE_ENV === 'test';
const isProd = process.env.NODE_ENV === 'production';

function getRequired(name: string, devFallback: string): string {
  const val = process.env[name];
  if (val && val.trim().length > 0) {
    return val;
  }
  if (isProd) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return devFallback;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isTest,
  isProd,
  port: Number(process.env.PORT || 3001),
  databaseUrl: getRequired(
    'DATABASE_URL',
    'postgres://turnos:turnos_secret@localhost:5432/turnos_db'
  ),
  jwtSecret: getRequired(
    'JWT_SECRET',
    'dev_jwt_secret_change_in_production_32chars'
  ),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpFrom: process.env.SMTP_FROM || 'Agenda Turnos <no-reply@turnos.local>',
  enableCron: process.env.ENABLE_CRON !== 'false' && !isTest,
};
