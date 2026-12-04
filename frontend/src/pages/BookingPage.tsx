import { useCallback, useEffect, useState } from 'react';
import { Calendar, Clock, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { appointmentsApi, availabilityApi, servicesApi } from '../api/endpoints';
import { useAuth } from '../hooks/useAuth';
import { AvailableSlot, Business, Service } from '../types';
import { formatCurrency, todayInZone } from '../utils/format';

export function BookingPage() {
  const { user } = useAuth();

  const [business, setBusiness] = useState<Business | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [date, setDate] = useState<string>('');
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);

  const [loadingServices, setLoadingServices] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const timezone = business?.timezone || 'America/Argentina/Buenos_Aires';

  useEffect(() => {
    let active = true;
    servicesApi
      .listPublic()
      .then((data) => {
        if (!active) return;
        setBusiness(data.business);
        setServices(data.services);
        if (data.services.length > 0) {
          setSelectedServiceId(data.services[0].id);
        }
        const tz = data.business?.timezone || 'America/Argentina/Buenos_Aires';
        setDate(todayInZone(tz, 1));
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Error cargando servicios');
      })
      .finally(() => {
        if (active) setLoadingServices(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const loadAvailability = useCallback(async () => {
    if (!user || !selectedServiceId || !date) {
      setSlots([]);
      return;
    }
    setLoadingSlots(true);
    setError('');
    setSelectedSlot(null);
    try {
      const data = await availabilityApi.get(selectedServiceId, date);
      setSlots(data.slots);
    } catch (err) {
      setSlots([]);
      setError(
        err instanceof ApiError ? err.message : 'No se pudo consultar la disponibilidad'
      );
    } finally {
      setLoadingSlots(false);
    }
  }, [user, selectedServiceId, date]);

  useEffect(() => {
    void loadAvailability();
  }, [loadAvailability]);

  const selectedService = services.find((s) => s.id === selectedServiceId) || null;

  const handleConfirm = async () => {
    if (!selectedService || !selectedSlot) return;
    setBooking(true);
    setError('');
    setSuccessMsg('');
    try {
      await appointmentsApi.book({
        serviceId: selectedService.id,
        startAt: selectedSlot.startAt,
      });
      setSuccessMsg(
        `¡Turno confirmado! Te esperamos el ${date} a las ${selectedSlot.localTime} hs para "${selectedService.name}".`
      );
      await loadAvailability();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'No se pudo confirmar el turno. Intenta con otro horario.'
      );
      if (err instanceof ApiError && err.status === 409) {
        await loadAvailability();
      }
    } finally {
      setBooking(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {business ? business.name : 'Reservar un turno'}
          </h1>
          <p className="page-subtitle">
            Elegí un servicio, seleccioná la fecha y reservá tu horario en línea
            {business ? ` · Zona horaria: ${business.timezone}` : ''}.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {successMsg && (
        <div className="alert alert-success" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      {loadingServices ? (
        <div className="card">Cargando servicios disponibles...</div>
      ) : services.length === 0 ? (
        <div className="card">No hay servicios activos en este momento.</div>
      ) : (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>1. Elegí un servicio</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {services.map((srv) => {
                const isSelected = srv.id === selectedServiceId;
                return (
                  <button
                    key={srv.id}
                    type="button"
                    className={`service-card ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      setSelectedServiceId(srv.id);
                      setSuccessMsg('');
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.5rem',
                      }}
                    >
                      <strong style={{ fontSize: '1rem' }}>{srv.name}</strong>
                      <strong style={{ color: 'var(--primary)' }}>
                        {formatCurrency(srv.price)}
                      </strong>
                    </div>
                    <div
                      style={{
                        marginTop: '0.35rem',
                        fontSize: '0.85rem',
                        color: 'var(--text-muted)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                      }}
                    >
                      <Clock size={14} />
                      <span>Duración: {srv.duration_min} minutos</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>2. Fecha y horario disponible</h2>

            {!user ? (
              <div className="alert alert-info">
                <p style={{ margin: '0 0 0.75rem' }}>
                  Iniciá sesión o creá una cuenta para consultar los horarios libres y confirmar tu reserva.
                </p>
                <Link to="/login" className="btn btn-primary btn-sm">
                  Ingresar para reservar
                </Link>
              </div>
            ) : (
              <>
                <div className="field">
                  <label htmlFor="booking-date" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Calendar size={15} />
                    Fecha del turno
                  </label>
                  <input
                    id="booking-date"
                    type="date"
                    className="input"
                    min={todayInZone(timezone, 0)}
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setSuccessMsg('');
                    }}
                  />
                </div>

                <div style={{ marginBottom: '1rem' }}>
                  <div
                    style={{
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      marginBottom: '0.5rem',
                    }}
                  >
                    Horarios libres
                  </div>

                  {loadingSlots ? (
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                      Calculando disponibilidad...
                    </p>
                  ) : slots.length === 0 ? (
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                      No hay horarios disponibles para esta fecha. Probá con otro día.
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

                {user.role === 'ADMIN' ? (
                  <div className="alert alert-info" style={{ marginBottom: 0 }}>
                    Estás conectado como Administrador. Para reservar como cliente, usá una cuenta con rol Cliente.
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ width: '100%' }}
                    disabled={!selectedSlot || booking}
                    onClick={handleConfirm}
                  >
                    {booking
                      ? 'Confirmando reserva...'
                      : selectedSlot && selectedService
                        ? `Confirmar ${selectedService.name} a las ${selectedSlot.localTime}`
                        : 'Seleccioná un horario'}
                  </button>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
