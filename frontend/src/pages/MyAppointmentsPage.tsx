import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, XCircle } from 'lucide-react';
import { ApiError } from '../api/client';
import { appointmentsApi, availabilityApi } from '../api/endpoints';
import { StatusBadge } from '../components/StatusBadge';
import { Appointment, AvailableSlot } from '../types';
import {
  formatCurrency,
  formatDateTimeInZone,
  todayInZone,
} from '../utils/format';

export function MyAppointmentsPage() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Estado modal de reprogramación
  const [rescheduling, setRescheduling] = useState<Appointment | null>(null);
  const [newDate, setNewDate] = useState('');
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await appointmentsApi.listMine();
      setAppointments(data.appointments);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error cargando tus turnos');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAppointments();
  }, [loadAppointments]);

  const loadRescheduleSlots = useCallback(
    async (appt: Appointment, dateStr: string) => {
      if (!dateStr) return;
      setLoadingSlots(true);
      setSelectedSlot(null);
      try {
        const data = await availabilityApi.get(appt.service_id, dateStr);
        setSlots(data.slots);
      } catch (err) {
        setSlots([]);
        setError(err instanceof ApiError ? err.message : 'Error consultando horarios');
      } finally {
        setLoadingSlots(false);
      }
    },
    []
  );

  const openReschedule = (appt: Appointment) => {
    setError('');
    setFeedback('');
    setRescheduling(appt);
    const defaultDate = todayInZone(appt.business_timezone, 1);
    setNewDate(defaultDate);
    void loadRescheduleSlots(appt, defaultDate);
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduling || !selectedSlot) return;
    setSaving(true);
    setError('');
    try {
      await appointmentsApi.reschedule(rescheduling.id, selectedSlot.startAt);
      setFeedback('Turno reprogramado con éxito.');
      setRescheduling(null);
      await loadAppointments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo reprogramar el turno');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async (id: string) => {
    setError('');
    setFeedback('');
    try {
      await appointmentsApi.cancel(id);
      setFeedback('Turno cancelado correctamente.');
      await loadAppointments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo cancelar el turno');
    }
  };

  const upcoming = appointments.filter((a) => a.status === 'CONFIRMED');
  const history = appointments.filter((a) => a.status !== 'CONFIRMED');

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Mis turnos</h1>
          <p className="page-subtitle">
            Consultá tus reservas confirmadas, reprogramá o cancelá con anticipación.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      {loading ? (
        <div className="card">Cargando tus turnos...</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Próximos turnos</h2>
            {upcoming.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', marginBottom: 0 }}>
                No tenés turnos confirmados próximamente.
              </p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Fecha y hora</th>
                      <th>Servicio</th>
                      <th>Duración</th>
                      <th>Precio</th>
                      <th>Estado</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {upcoming.map((a) => (
                      <tr key={a.id}>
                        <td>{formatDateTimeInZone(a.start_at, a.business_timezone)}</td>
                        <td>
                          <strong>{a.service_name}</strong>
                        </td>
                        <td>{a.service_duration_min} min</td>
                        <td>{formatCurrency(a.service_price)}</td>
                        <td>
                          <StatusBadge status={a.status} />
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openReschedule(a)}
                            >
                              <CalendarClock size={14} />
                              Reprogramar
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handleCancel(a.id)}
                            >
                              <XCircle size={14} />
                              Cancelar
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Historial</h2>
            {history.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', marginBottom: 0 }}>
                Aún no tenés turnos pasados o cancelados.
              </p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Fecha y hora</th>
                      <th>Servicio</th>
                      <th>Precio</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((a) => (
                      <tr key={a.id}>
                        <td>{formatDateTimeInZone(a.start_at, a.business_timezone)}</td>
                        <td>{a.service_name}</td>
                        <td>{formatCurrency(a.service_price)}</td>
                        <td>
                          <StatusBadge status={a.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {rescheduling && (
        <div className="modal-backdrop" onClick={() => setRescheduling(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Reprogramar: {rescheduling.service_name}</h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              Turno actual:{' '}
              {formatDateTimeInZone(
                rescheduling.start_at,
                rescheduling.business_timezone
              )}
            </p>

            <div className="field">
              <label htmlFor="resched-date">Nueva fecha</label>
              <input
                id="resched-date"
                type="date"
                className="input"
                min={todayInZone(rescheduling.business_timezone, 0)}
                value={newDate}
                onChange={(e) => {
                  setNewDate(e.target.value);
                  void loadRescheduleSlots(rescheduling, e.target.value);
                }}
              />
            </div>

            <div style={{ marginBottom: '1.25rem' }}>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.45rem' }}>
                Nuevos horarios disponibles
              </div>
              {loadingSlots ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  Buscando horarios...
                </p>
              ) : slots.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  Sin disponibilidad para esa fecha.
                </p>
              ) : (
                <div className="slots-grid">
                  {slots.map((slot) => (
                    <button
                      key={slot.startAt}
                      type="button"
                      className={`slot-btn ${
                        selectedSlot?.startAt === slot.startAt ? 'selected' : ''
                      }`}
                      onClick={() => setSelectedSlot(slot)}
                    >
                      {slot.localTime}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setRescheduling(null)}
              >
                Cerrar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!selectedSlot || saving}
                onClick={handleConfirmReschedule}
              >
                {saving ? 'Guardando...' : 'Confirmar cambio'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
