import { AppointmentStatus } from '../types';

const LABELS: Record<AppointmentStatus, { text: string; cls: string }> = {
  CONFIRMED: { text: 'Confirmado', cls: 'badge-confirmed' },
  COMPLETED: { text: 'Completado', cls: 'badge-completed' },
  CANCELLED: { text: 'Cancelado', cls: 'badge-cancelled' },
  NO_SHOW: { text: 'Ausente', cls: 'badge-noshow' },
};

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  const info = LABELS[status] ?? { text: status, cls: '' };
  return <span className={`badge ${info.cls}`}>{info.text}</span>;
}
