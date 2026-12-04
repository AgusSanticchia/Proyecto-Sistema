import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, CalendarDays, Clock, Plus, Scissors, Trash2 } from 'lucide-react';
import { ApiError } from '../api/client';
import { adminApi, appointmentsApi, servicesApi } from '../api/endpoints';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import {
  AdminStats,
  Appointment,
  BusinessHour,
  Service,
  TimeBlock,
} from '../types';
import {
  formatCurrency,
  formatDateKeyInZone,
  formatDateTimeInZone,
  formatTimeInZone,
  todayInZone,
  WEEKDAY_NAMES,
} from '../utils/format';

type AdminTab = 'agenda' | 'services' | 'schedule' | 'stats';

export function AdminDashboardPage() {
  const { business } = useAuth();
  const timezone = business?.timezone || 'America/Argentina/Buenos_Aires';

  const [tab, setTab] = useState<AdminTab>('agenda');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Agenda state
  const [agendaMode, setAgendaMode] = useState<'day' | 'week'>('week');
  const [agendaDate, setAgendaDate] = useState(() => todayInZone(timezone, 0));
  const [agenda, setAgenda] = useState<Appointment[]>([]);
  const [loadingAgenda, setLoadingAgenda] = useState(false);

  // Services state
  const [services, setServices] = useState<Service[]>([]);
  const [newSrvName, setNewSrvName] = useState('');
  const [newSrvDuration, setNewSrvDuration] = useState(30);
  const [newSrvPrice, setNewSrvPrice] = useState(12000);
  const [editingService, setEditingService] = useState<Service | null>(null);

  // Schedule state
  const [hours, setHours] = useState<BusinessHour[]>([]);
  const [newHourDay, setNewHourDay] = useState(1);
  const [newHourOpen, setNewHourOpen] = useState('09:00');
  const [newHourClose, setNewHourClose] = useState('18:00');
  const [timeBlocks, setTimeBlocks] = useState<TimeBlock[]>([]);
  const [blockStart, setBlockStart] = useState('');
  const [blockEnd, setBlockEnd] = useState('');
  const [blockReason, setBlockReason] = useState('');

  // Stats state
  const [stats, setStats] = useState<AdminStats | null>(null);

  const loadAgenda = useCallback(async () => {
    setLoadingAgenda(true);
    setError('');
    try {
      const from = agendaDate;
      let to = agendaDate;
      if (agendaMode === 'week') {
        const end = new Date(`${agendaDate}T12:00:00Z`);
        end.setUTCDate(end.getUTCDate() + 6);
        to = end.toISOString().slice(0, 10);
      }
      const data = await adminApi.getAgenda(from, to);
      setAgenda(data.appointments);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error cargando agenda');
    } finally {
      setLoadingAgenda(false);
    }
  }, [agendaDate, agendaMode]);

  const loadServices = useCallback(async () => {
    setError('');
    try {
      const data = await servicesApi.listAdmin();
      setServices(data.services);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error cargando servicios');
    }
  }, []);

  const loadSchedule = useCallback(async () => {
    setError('');
    try {
      const [hData, bData] = await Promise.all([
        adminApi.getBusinessHours(),
        adminApi.listTimeBlocks(),
      ]);
      setHours(hData.hours);
      setTimeBlocks(bData.timeBlocks);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error cargando horarios');
    }
  }, []);

  const loadStats = useCallback(async () => {
    setError('');
    try {
      const data = await adminApi.getStats();
      setStats(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error cargando estadísticas');
    }
  }, []);

  useEffect(() => {
    setFeedback('');
    if (tab === 'agenda') void loadAgenda();
    if (tab === 'services') void loadServices();
    if (tab === 'schedule') void loadSchedule();
    if (tab === 'stats') void loadStats();
  }, [tab, loadAgenda, loadServices, loadSchedule, loadStats]);

  const handleStatusChange = async (
    id: string,
    action: 'COMPLETED' | 'NO_SHOW' | 'CANCELLED'
  ) => {
    setError('');
    setFeedback('');
    try {
      if (action === 'CANCELLED') {
        await appointmentsApi.cancel(id);
      } else {
        await adminApi.updateAppointmentStatus(id, action);
      }
      setFeedback('Estado del turno actualizado.');
      await loadAgenda();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo actualizar el estado');
    }
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      await servicesApi.create({
        name: newSrvName,
        durationMin: Number(newSrvDuration),
        price: Number(newSrvPrice),
      });
      setNewSrvName('');
      setFeedback('Servicio creado correctamente.');
      await loadServices();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo crear el servicio');
    }
  };

  const handleSaveEditService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService) return;
    setError('');
    setFeedback('');
    try {
      await servicesApi.update(editingService.id, {
        name: editingService.name,
        durationMin: Number(editingService.duration_min),
        price: Number(editingService.price),
        active: editingService.active,
      });
      setEditingService(null);
      setFeedback('Servicio actualizado.');
      await loadServices();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo actualizar el servicio');
    }
  };

  const handleToggleServiceActive = async (srv: Service) => {
    setError('');
    setFeedback('');
    try {
      if (srv.active) {
        await servicesApi.deactivate(srv.id);
      } else {
        await servicesApi.update(srv.id, { active: true });
      }
      await loadServices();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error cambiando estado del servicio');
    }
  };

  const handleAddHourRow = () => {
    setHours((prev) =>
      [
        ...prev,
        {
          weekday: Number(newHourDay),
          open_time: newHourOpen,
          close_time: newHourClose,
        },
      ].sort((a, b) => a.weekday - b.weekday || a.open_time.localeCompare(b.open_time))
    );
  };

  const handleRemoveHourRow = (index: number) => {
    setHours((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveBusinessHours = async () => {
    setError('');
    setFeedback('');
    try {
      const payload = hours.map((h) => ({
        weekday: h.weekday,
        openTime: h.open_time.slice(0, 5),
        closeTime: h.close_time.slice(0, 5),
      }));
      const res = await adminApi.updateBusinessHours(payload);
      setHours(res.hours);
      setFeedback('Horarios de atención guardados.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudieron guardar los horarios');
    }
  };

  const handleCreateTimeBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      await adminApi.createTimeBlock({
        startAt: new Date(blockStart).toISOString(),
        endAt: new Date(blockEnd).toISOString(),
        reason: blockReason,
      });
      setBlockStart('');
      setBlockEnd('');
      setBlockReason('');
      setFeedback('Bloqueo / feriado creado.');
      await loadSchedule();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo crear el bloqueo');
    }
  };

  const handleDeleteTimeBlock = async (id: string) => {
    setError('');
    setFeedback('');
    try {
      await adminApi.deleteTimeBlock(id);
      setFeedback('Bloqueo eliminado.');
      await loadSchedule();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo eliminar el bloqueo');
    }
  };

  // Agrupar agenda por fecha local
  const groupedAgenda = agenda.reduce<Record<string, Appointment[]>>((acc, appt) => {
    const key = formatDateKeyInZone(appt.start_at, timezone);
    if (!acc[key]) acc[key] = [];
    acc[key].push(appt);
    return acc;
  }, {});

  const maxDayCount = stats
    ? Math.max(1, ...stats.appointmentsPerDay.map((d) => d.total))
    : 1;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Panel de administración</h1>
          <p className="page-subtitle">
            {business?.name || 'Negocio'} · Zona horaria: {timezone}
          </p>
        </div>
      </div>

      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${tab === 'agenda' ? 'active' : ''}`}
          onClick={() => setTab('agenda')}
        >
          <CalendarDays size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          Agenda
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'services' ? 'active' : ''}`}
          onClick={() => setTab('services')}
        >
          <Scissors size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          Servicios
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'schedule' ? 'active' : ''}`}
          onClick={() => setTab('schedule')}
        >
          <Clock size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          Horarios y bloqueos
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'stats' ? 'active' : ''}`}
          onClick={() => setTab('stats')}
        >
          <BarChart3 size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          Estadísticas
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      {tab === 'agenda' && (
        <section className="card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '1rem',
              flexWrap: 'wrap',
              marginBottom: '1rem',
            }}
          >
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <button
                type="button"
                className={`btn btn-sm ${
                  agendaMode === 'day' ? 'btn-primary' : 'btn-secondary'
                }`}
                onClick={() => setAgendaMode('day')}
              >
                Vista diaria
              </button>
              <button
                type="button"
                className={`btn btn-sm ${
                  agendaMode === 'week' ? 'btn-primary' : 'btn-secondary'
                }`}
                onClick={() => setAgendaMode('week')}
              >
                Vista semanal
              </button>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <label htmlFor="agenda-date" style={{ fontSize: '0.88rem', fontWeight: 600 }}>
                Desde:
              </label>
              <input
                id="agenda-date"
                type="date"
                className="input"
                style={{ width: 'auto' }}
                value={agendaDate}
                onChange={(e) => setAgendaDate(e.target.value)}
              />
            </div>
          </div>

          {loadingAgenda ? (
            <p style={{ color: 'var(--text-muted)' }}>Cargando agenda...</p>
          ) : Object.keys(groupedAgenda).length === 0 ? (
            <p style={{ color: 'var(--text-muted)', marginBottom: 0 }}>
              No hay turnos registrados para el período seleccionado.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {Object.entries(groupedAgenda).map(([dayKey, items]) => (
                <div key={dayKey}>
                  <h3 style={{ margin: '0 0 0.5rem', fontSize: '1rem', color: 'var(--primary)' }}>
                    {dayKey} ({items.length} turnos)
                  </h3>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Horario</th>
                          <th>Cliente</th>
                          <th>Servicio</th>
                          <th>Estado</th>
                          <th>Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((a) => (
                          <tr key={a.id}>
                            <td>
                              {formatTimeInZone(a.start_at, timezone)} -{' '}
                              {formatTimeInZone(a.end_at, timezone)}
                            </td>
                            <td>
                              <div>
                                <strong>{a.customer_name}</strong>
                              </div>
                              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                {a.customer_email}
                              </div>
                            </td>
                            <td>
                              {a.service_name} ({formatCurrency(a.service_price)})
                            </td>
                            <td>
                              <StatusBadge status={a.status} />
                            </td>
                            <td>
                              {a.status === 'CONFIRMED' && (
                                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => handleStatusChange(a.id, 'COMPLETED')}
                                  >
                                    Completado
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => handleStatusChange(a.id, 'NO_SHOW')}
                                  >
                                    Ausente
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-danger btn-sm"
                                    onClick={() => handleStatusChange(a.id, 'CANCELLED')}
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'services' && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Nuevo servicio</h2>
            <form onSubmit={handleCreateService}>
              <div className="field">
                <label htmlFor="srv-name">Nombre</label>
                <input
                  id="srv-name"
                  className="input"
                  required
                  value={newSrvName}
                  onChange={(e) => setNewSrvName(e.target.value)}
                  placeholder="Ej. Corte y barba"
                />
              </div>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="srv-dur">Duración (min)</label>
                  <input
                    id="srv-dur"
                    type="number"
                    min={5}
                    max={480}
                    step={5}
                    className="input"
                    required
                    value={newSrvDuration}
                    onChange={(e) => setNewSrvDuration(Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="srv-price">Precio</label>
                  <input
                    id="srv-price"
                    type="number"
                    min={0}
                    className="input"
                    required
                    value={newSrvPrice}
                    onChange={(e) => setNewSrvPrice(Number(e.target.value))}
                  />
                </div>
              </div>
              <button type="submit" className="btn btn-primary">
                <Plus size={16} />
                Crear servicio
              </button>
            </form>
          </section>

          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Servicios configurados</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Duración</th>
                    <th>Precio</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {services.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.name}</strong>
                      </td>
                      <td>{s.duration_min} min</td>
                      <td>{formatCurrency(s.price)}</td>
                      <td>
                        <span
                          className={`badge ${
                            s.active ? 'badge-confirmed' : 'badge-cancelled'
                          }`}
                        >
                          {s.active ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setEditingService({ ...s })}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm ${
                              s.active ? 'btn-danger' : 'btn-secondary'
                            }`}
                            onClick={() => handleToggleServiceActive(s)}
                          >
                            {s.active ? 'Desactivar' : 'Reactivar'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'schedule' && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Horarios semanales de atención</h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1.3fr 1fr 1fr auto',
                gap: '0.5rem',
                alignItems: 'end',
                marginBottom: '1rem',
              }}
            >
              <div className="field" style={{ marginBottom: 0 }}>
                <label>Día</label>
                <select
                  className="select"
                  value={newHourDay}
                  onChange={(e) => setNewHourDay(Number(e.target.value))}
                >
                  {WEEKDAY_NAMES.map((name, idx) => (
                    <option key={idx} value={idx}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label>Abre</label>
                <input
                  type="time"
                  className="input"
                  value={newHourOpen}
                  onChange={(e) => setNewHourOpen(e.target.value)}
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label>Cierra</label>
                <input
                  type="time"
                  className="input"
                  value={newHourClose}
                  onChange={(e) => setNewHourClose(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleAddHourRow}
              >
                <Plus size={16} />
              </button>
            </div>

            <div className="table-wrap" style={{ marginBottom: '1rem' }}>
              <table>
                <thead>
                  <tr>
                    <th>Día</th>
                    <th>Apertura</th>
                    <th>Cierre</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {hours.map((h, idx) => (
                    <tr key={`${h.weekday}-${h.open_time}-${idx}`}>
                      <td>{WEEKDAY_NAMES[h.weekday]}</td>
                      <td>{h.open_time}</td>
                      <td>{h.close_time}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleRemoveHourRow(idx)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSaveBusinessHours}
            >
              Guardar horarios
            </button>
          </section>

          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Feriados y bloqueos puntuales</h2>
            <form onSubmit={handleCreateTimeBlock} style={{ marginBottom: '1.25rem' }}>
              <div className="grid-2">
                <div className="field">
                  <label>Inicio</label>
                  <input
                    type="datetime-local"
                    className="input"
                    required
                    value={blockStart}
                    onChange={(e) => setBlockStart(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Fin</label>
                  <input
                    type="datetime-local"
                    className="input"
                    required
                    value={blockEnd}
                    onChange={(e) => setBlockEnd(e.target.value)}
                  />
                </div>
              </div>
              <div className="field">
                <label>Motivo</label>
                <input
                  className="input"
                  required
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder="Ej. Feriado nacional / Capacitación"
                />
              </div>
              <button type="submit" className="btn btn-primary">
                <Plus size={16} />
                Agregar bloqueo
              </button>
            </form>

            {timeBlocks.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', marginBottom: 0 }}>
                No hay bloqueos cargados.
              </p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Motivo</th>
                      <th>Desde</th>
                      <th>Hasta</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {timeBlocks.map((b) => (
                      <tr key={b.id}>
                        <td>{b.reason}</td>
                        <td>{formatDateTimeInZone(b.start_at, timezone)}</td>
                        <td>{formatDateTimeInZone(b.end_at, timezone)}</td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDeleteTimeBlock(b.id)}
                          >
                            <Trash2 size={14} />
                          </button>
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

      {tab === 'stats' && stats && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="grid-4">
            <div className="card">
              <div className="kpi-label">Total de turnos</div>
              <div className="kpi-value">{stats.summary.total}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Confirmados</div>
              <div className="kpi-value" style={{ color: 'var(--primary)' }}>
                {stats.summary.confirmed}
              </div>
            </div>
            <div className="card">
              <div className="kpi-label">Completados</div>
              <div className="kpi-value" style={{ color: 'var(--success)' }}>
                {stats.summary.completed}
              </div>
            </div>
            <div className="card">
              <div className="kpi-label">Cancelaciones</div>
              <div className="kpi-value" style={{ color: 'var(--danger)' }}>
                {stats.summary.cancelled} ({stats.summary.cancellationRate}%)
              </div>
            </div>
          </div>

          <div className="grid-2" style={{ alignItems: 'start' }}>
            <section className="card">
              <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Turnos por día</h2>
              {stats.appointmentsPerDay.length === 0 ? (
                <p style={{ color: 'var(--text-muted)' }}>Sin datos en el período.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {stats.appointmentsPerDay.map((d) => (
                    <div key={d.date}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.85rem',
                          marginBottom: '0.2rem',
                        }}
                      >
                        <span>{d.date}</span>
                        <strong>{d.total} turnos</strong>
                      </div>
                      <div
                        style={{
                          background: 'var(--surface-muted)',
                          borderRadius: 6,
                          height: 10,
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${(d.total / maxDayCount) * 100}%`,
                            height: '100%',
                            background: 'var(--primary)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card">
              <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Servicios más pedidos</h2>
              {stats.topServices.length === 0 ? (
                <p style={{ color: 'var(--text-muted)' }}>Sin datos aún.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Servicio</th>
                        <th>Turnos</th>
                        <th>Facturación est.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.topServices.map((s) => (
                        <tr key={s.serviceId}>
                          <td>{s.serviceName}</td>
                          <td>
                            <strong>{s.count}</strong>
                          </td>
                          <td>{formatCurrency(s.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {editingService && (
        <div className="modal-backdrop" onClick={() => setEditingService(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Editar servicio</h3>
            <form onSubmit={handleSaveEditService}>
              <div className="field">
                <label>Nombre</label>
                <input
                  className="input"
                  required
                  value={editingService.name}
                  onChange={(e) =>
                    setEditingService({ ...editingService, name: e.target.value })
                  }
                />
              </div>
              <div className="grid-2">
                <div className="field">
                  <label>Duración (min)</label>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    className="input"
                    required
                    value={editingService.duration_min}
                    onChange={(e) =>
                      setEditingService({
                        ...editingService,
                        duration_min: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>Precio</label>
                  <input
                    type="number"
                    min={0}
                    className="input"
                    required
                    value={editingService.price}
                    onChange={(e) =>
                      setEditingService({
                        ...editingService,
                        price: Number(e.target.value),
                      })
                    }
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingService(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">
                  Guardar cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
