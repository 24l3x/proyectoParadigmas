import { useState, useEffect, useCallback, useMemo } from 'react';
import EditarCitaModal from './EditarCitaModal';

const formatearHora12 = (hora24) => {
  if (!hora24) return '';
  if (hora24.includes('AM') || hora24.includes('PM')) return hora24;
  const partes = String(hora24).split(':');
  let h = parseInt(partes[0], 10);
  const m = partes[1] || '00';
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
};

const calcularHorasRestantes = (fechaISO, hora24, ahora) => {
  if (!fechaISO || !hora24) return 0;
  const [yyyy, mm, dd] = String(fechaISO).split('-').map(Number);
  const partesHora = String(hora24).split(':').map(Number);
  const fechaCita = new Date(yyyy, mm - 1, dd, partesHora[0] || 0, partesHora[1] || 0, 0);
  return (fechaCita.getTime() - ahora.getTime()) / (1000 * 60 * 60);
};

const obtenerIniciales = (nombre) => {
  if (!nombre) return 'PA';
  const partes = nombre.trim().split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[1][0]).toUpperCase();
};

const esEstadoBloqueadoCancelacion = (estado) =>
  ['cancelada', 'atendido', 'atendida', 'completada', 'en sala', 'en consulta'].includes(
    (estado || '').trim().toLowerCase()
  );

const obtenerEstiloBadgeEstado = (estado) => {
  const norm = (estado || '').trim().toLowerCase();
  if (norm === 'atendido' || norm === 'atendida' || norm === 'completada') {
    return 'bg-teal-50 text-teal-700';
  }
  if (norm === 'cancelada') {
    return 'bg-red-50 text-red-700';
  }
  if (norm === 'en consulta') {
    return 'bg-sky-50 text-sky-700';
  }
  if (norm === 'en sala') {
    return 'bg-emerald-50 text-emerald-700';
  }
  return 'bg-amber-50 text-amber-700';
};

const obtenerEtiquetaBotonCheckIn = (estado) => {
  const norm = (estado || '').trim().toLowerCase();
  if (norm === 'en sala') return 'Paciente en Sala';
  if (norm === 'en consulta') return 'En Consulta';
  if (norm === 'atendido' || norm === 'atendida' || norm === 'completada') return 'Cita Atendida';
  if (norm === 'cancelada') return 'Cita Cancelada';
  return 'Check-In (Llegada)';
};

const esEstadoActivo = (estado) =>
  ['pendiente', 'en espera', 'en sala', 'en consulta'].includes(
    (estado || '').trim().toLowerCase()
  );

const esEstadoAtendido = (estado) =>
  ['atendido', 'atendida', 'completada'].includes((estado || '').trim().toLowerCase());

const esEstadoCancelado = (estado) =>
  (estado || '').trim().toLowerCase() === 'cancelada';

const prioridadEstadoActiva = (estado) => {
  const norm = (estado || '').trim().toLowerCase();
  if (norm === 'en consulta') return 0;
  if (norm === 'en sala') return 1;
  return 2;
};

const CitasDelDia = ({ onCambiarVista, usuario, onRegistrarPaciente, onVerExpediente }) => {
  const [ahora, setAhora] = useState(() => new Date());
  const [citas, setCitas] = useState([]);
  const [filtroEstado, setFiltroEstado] = useState('activas'); // 'activas' | 'atendidas' | 'canceladas' | 'todas'
  const [busqueda, setBusqueda] = useState('');
  const [citaSeleccionada, setCitaSeleccionada] = useState(null);
  const [citaEditando, setCitaEditando] = useState(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setAhora(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const cargarCitasBackend = useCallback(async () => {
    try {
      const res = await fetch('/api/citas');
      if (res.ok) {
        const data = await res.json();
        setCitas(data);
        setCitaSeleccionada((prev) => {
          if (!data.length) return null;
          if (prev) {
            const actualizada = data.find((c) => c.num_cita === prev.num_cita);
            if (actualizada) return actualizada;
          }
          const primeraActiva = data.find((c) => esEstadoActivo(c.estado));
          return primeraActiva || data[0];
        });
      }
    } catch (error) {
      console.error('Error al cargar citas del backend:', error);
    }
  }, []);

  useEffect(() => {
    const inicial = setTimeout(() => {
      cargarCitasBackend();
    }, 0);
    const intervalo = setInterval(() => {
      cargarCitasBackend();
    }, 5000);
    return () => {
      clearTimeout(inicial);
      clearInterval(intervalo);
    };
  }, [cargarCitasBackend]);

  const manejarCheckIn = async (cita) => {
    if (!cita) return;
    try {
      const res = await fetch(`/api/citas/${cita.num_cita}/checkin`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_usuario: usuario?.id || "00000000-0000-0000-0000-000000000000" })
      });
      if (res.ok) {
        cargarCitasBackend(true);
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.detail || 'No se pudo hacer el check-in.');
      }
    } catch (error) {
      console.error('Error al hacer checkin:', error);
      alert('Error de conexión con el backend.');
    }
  };

  const manejarCancelarCita = async (cita) => {
    if (!cita) return;
    const horasRestantes = calcularHorasRestantes(cita.fecha, cita.hora, ahora);
    if (horasRestantes < 48) {
      return alert('Esta cita no puede ser cancelada. Se requiere un mínimo de 48 horas de anticipación.');
    }

    const motivoIngresado = window.prompt(
      `Ingresa el motivo de cancelación para la cita #${cita.num_cita} del paciente ${cita.num_paciente}:`,
      'Cancelada por secretaría'
    );
    if (motivoIngresado === null) {
      return;
    }

    try {
      const res = await fetch(`/api/citas/${cita.num_cita}/cancelar`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mot_cancelacion: motivoIngresado.trim() || 'Cancelada por secretaría'
        })
      });
      if (res.ok) {
        alert(`Cita #${cita.num_cita} cancelada correctamente.`);
        cargarCitasBackend(true);
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.detail || 'No se pudo cancelar la cita.');
      }
    } catch (error) {
      console.error('Error al cancelar cita:', error);
      alert('Error de conexión con el backend.');
    }
  };

  const fechaHoyTexto = ahora.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  const horaHoyTexto = ahora.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });

  const totalCitas = citas.length;
  const pendientesCount = useMemo(
    () => citas.filter((c) => esEstadoActivo(c.estado)).length,
    [citas]
  );
  const atendidasCount = useMemo(
    () => citas.filter((c) => esEstadoAtendido(c.estado)).length,
    [citas]
  );
  const canceladasCount = useMemo(
    () => citas.filter((c) => esEstadoCancelado(c.estado)).length,
    [citas]
  );

  const citasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const base = citas.filter((c) => {
      if (filtroEstado === 'activas' && !esEstadoActivo(c.estado)) return false;
      if (filtroEstado === 'atendidas' && !esEstadoAtendido(c.estado)) return false;
      if (filtroEstado === 'canceladas' && !esEstadoCancelado(c.estado)) return false;
      if (!q) return true;
      const texto = `${c.nombre_paciente || ''} ${c.num_paciente || ''} ${c.nombre_medico || ''} ${c.num_empleado_medico || ''} #${c.num_cita}`.toLowerCase();
      return texto.includes(q);
    });

    if (filtroEstado === 'activas') {
      return [...base].sort((a, b) => {
        const diff = prioridadEstadoActiva(a.estado) - prioridadEstadoActiva(b.estado);
        if (diff !== 0) return diff;
        return `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`);
      });
    }

    return [...base].sort((a, b) =>
      `${b.fecha} ${b.hora}`.localeCompare(`${a.fecha} ${a.hora}`)
    );
  }, [citas, filtroEstado, busqueda]);

  const cambiarFiltro = (nuevoFiltro) => {
    setFiltroEstado(nuevoFiltro);
    const primera = citas.find((c) => {
      if (nuevoFiltro === 'activas') return esEstadoActivo(c.estado);
      if (nuevoFiltro === 'atendidas') return esEstadoAtendido(c.estado);
      if (nuevoFiltro === 'canceladas') return esEstadoCancelado(c.estado);
      return true;
    });
    setCitaSeleccionada(primera || null);
  };

  const horasCitaSel = citaSeleccionada
    ? calcularHorasRestantes(citaSeleccionada.fecha, citaSeleccionada.hora, ahora)
    : 0;
  const selCancelable =
    citaSeleccionada &&
    !esEstadoBloqueadoCancelacion(citaSeleccionada.estado) &&
    horasCitaSel >= 48;

  return (
    <div className="flex flex-col gap-6">
      {/* Banner de fecha y hora actual — Clínica DOMA */}
      <div className="bg-primary text-white px-5 py-3.5 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="material-symbols-outlined text-sage text-2xl">schedule</span>
          <div>
            <p className="text-xs font-bold capitalize tracking-wide">{fechaHoyTexto}</p>
            <p className="text-[11px] text-sage-light/90">
              Hora actual del sistema: <strong className="font-mono text-white">{horaHoyTexto}</strong>
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-xl sm:text-2xl font-bold text-on-surface tracking-tight">Citas del Día</h1>
          <p className="text-xs text-on-surface-muted mt-0.5">Actualización automática en tiempo real</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {onRegistrarPaciente && (
            <button
              onClick={onRegistrarPaciente}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 bg-teal-50 border border-teal-200 text-primary rounded-lg text-xs font-semibold hover:bg-teal-100/70 transition-colors"
              type="button"
            >
              <span className="material-symbols-outlined text-[17px]">person_add</span>
              <span>Nuevo Paciente</span>
            </button>
          )}
          <button 
            onClick={() => onCambiarVista('nueva-cita-secretaria')} 
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary-hover shadow-xs transition-colors" 
            type="button"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Nueva Cita</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => cambiarFiltro('activas')}
          className={`text-left bg-white border rounded-xl p-4 flex items-center justify-between shadow-2xs transition-all ${
            filtroEstado === 'activas' ? 'border-amber-400 ring-2 ring-amber-200/70' : 'border-outline-light hover:border-amber-300'
          }`}
        >
          <div>
            <span className="text-xs font-medium text-on-surface-muted">Activas / Pendientes</span>
            <p className="font-headline text-2xl font-bold text-amber-600 mt-1">{pendientesCount}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600 shrink-0">
            <span className="material-symbols-outlined">schedule</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => cambiarFiltro('atendidas')}
          className={`text-left bg-white border rounded-xl p-4 flex items-center justify-between shadow-2xs transition-all ${
            filtroEstado === 'atendidas' ? 'border-teal-500 ring-2 ring-teal-200/70' : 'border-outline-light hover:border-teal-300'
          }`}
        >
          <div>
            <span className="text-xs font-medium text-on-surface-muted">Atendidas</span>
            <p className="font-headline text-2xl font-bold text-teal-700 mt-1">{atendidasCount}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-teal-50 flex items-center justify-center text-teal-700 shrink-0">
            <span className="material-symbols-outlined">check_circle</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => cambiarFiltro('canceladas')}
          className={`text-left bg-white border rounded-xl p-4 flex items-center justify-between shadow-2xs transition-all ${
            filtroEstado === 'canceladas' ? 'border-red-400 ring-2 ring-red-200/70' : 'border-outline-light hover:border-red-300'
          }`}
        >
          <div>
            <span className="text-xs font-medium text-on-surface-muted">Canceladas</span>
            <p className="font-headline text-2xl font-bold text-red-600 mt-1">{canceladasCount}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center text-red-600 shrink-0">
            <span className="material-symbols-outlined">cancel</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => cambiarFiltro('todas')}
          className={`text-left bg-white border rounded-xl p-4 flex items-center justify-between shadow-2xs transition-all ${
            filtroEstado === 'todas' ? 'border-primary ring-2 ring-primary/20' : 'border-outline-light hover:border-slate-300'
          }`}
        >
          <div>
            <span className="text-xs font-medium text-on-surface-muted">Total Citas en BD</span>
            <p className="font-headline text-2xl font-bold text-on-surface mt-1">{totalCitas}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-on-surface-muted shrink-0">
            <span className="material-symbols-outlined">event</span>
          </div>
        </button>
      </div>

      {/* Barra de pestañas de estado y buscador rápido */}
      <div className="bg-white border border-outline-light rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'activas', etiqueta: 'Activas / Pendientes', count: pendientesCount },
            { id: 'atendidas', etiqueta: 'Atendidas', count: atendidasCount },
            { id: 'canceladas', etiqueta: 'Canceladas', count: canceladasCount },
            { id: 'todas', etiqueta: 'Todas', count: totalCitas },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => cambiarFiltro(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border flex items-center gap-1.5 ${
                filtroEstado === tab.id
                  ? 'bg-primary text-white border-primary shadow-2xs'
                  : 'bg-slate-50 text-slate-600 border-outline-light hover:bg-slate-100'
              }`}
            >
              <span>{tab.etiqueta}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  filtroEstado === tab.id ? 'bg-white/20 text-white' : 'bg-white text-slate-600 border border-outline-light'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
            search
          </span>
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Filtrar por paciente, médico o folio..."
            className="w-full pl-9 pr-8 py-1.5 bg-slate-50 border border-outline-light rounded-lg text-xs text-on-surface placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-primary"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => setBusqueda('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 flex items-center"
              aria-label="Limpiar búsqueda"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-12 gap-5 lg:gap-6 items-start">
        <div className="col-span-12 lg:col-span-8 bg-white border border-outline-light rounded-xl overflow-hidden shadow-2xs">
          {/* Vista Móvil: Tarjetas */}
          <div className="md:hidden divide-y divide-outline-light">
            {citasFiltradas.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-slate-500">
                No hay citas en esta vista{busqueda ? ` que coincidan con "${busqueda}"` : ''}.
              </div>
            ) : (
              citasFiltradas.map((cita) => {
                const seleccionada = citaSeleccionada?.num_cita === cita.num_cita;
                const hrs = calcularHorasRestantes(cita.fecha, cita.hora, ahora);
                const bloqueada = esEstadoBloqueadoCancelacion(cita.estado);
                const puedeCancelar = !bloqueada && hrs >= 48;

                return (
                  <div
                    key={cita.num_cita}
                    onClick={() => setCitaSeleccionada(cita)}
                    className={`p-4 transition-colors cursor-pointer flex flex-col gap-2.5 ${
                      seleccionada ? 'bg-teal-50/50 border-l-4 border-l-primary' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-teal-50 text-teal-800 border border-teal-200 flex items-center justify-center font-semibold text-xs shrink-0">
                          {obtenerIniciales(cita.nombre_paciente || cita.num_paciente)}
                        </div>
                        <div className="min-w-0">
                          <span className="font-semibold text-[13px] block truncate">
                            {cita.nombre_paciente || cita.num_paciente}
                          </span>
                          <span className="text-[11px] text-slate-500 font-mono">
                            #{cita.num_cita} • {cita.num_paciente}
                          </span>
                        </div>
                      </div>
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${obtenerEstiloBadgeEstado(cita.estado)}`}>
                        {cita.estado}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-on-surface-muted pt-1">
                      <span className="font-medium text-on-surface">
                        {cita.fecha} • {formatearHora12(cita.hora)}
                      </span>
                      <span className="truncate">{cita.nombre_medico}</span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-outline-light/50">
                      <span className="text-on-surface-muted">Cancelación:</span>
                      {bloqueada ? (
                        <span className="text-slate-400 font-medium">No disponible</span>
                      ) : puedeCancelar ? (
                        <span className="text-emerald-700 font-semibold">Disponible</span>
                      ) : (
                        <span className="text-slate-400">No disponible</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Vista Escritorio: Tabla */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-light bg-slate-50/70 text-[11px] font-semibold text-on-surface-muted uppercase">
                  <th className="py-3 px-4">Folio / Paciente</th>
                  <th className="py-3 px-4">Fecha y Hora</th>
                  <th className="py-3 px-4">Médico</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Cancelación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-light text-on-surface">
                {citasFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="py-8 px-4 text-center text-xs text-slate-500">
                      No hay citas en esta vista{busqueda ? ` que coincidan con "${busqueda}"` : ''}.
                    </td>
                  </tr>
                ) : (
                  citasFiltradas.map((cita) => {
                    const seleccionada = citaSeleccionada?.num_cita === cita.num_cita;
                    const hrs = calcularHorasRestantes(cita.fecha, cita.hora, ahora);
                    const bloqueada = esEstadoBloqueadoCancelacion(cita.estado);
                    const puedeCancelar = !bloqueada && hrs >= 48;

                    return (
                      <tr 
                        key={cita.num_cita}
                        onClick={() => setCitaSeleccionada(cita)}
                        className={`transition-colors cursor-pointer ${
                          seleccionada ? 'bg-teal-50/40' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-teal-50 text-teal-800 border border-teal-200 flex items-center justify-center font-semibold text-xs shrink-0">
                              {obtenerIniciales(cita.nombre_paciente || cita.num_paciente)}
                            </div>
                            <div>
                              <span className="font-semibold text-[13px] block">
                                {cita.nombre_paciente || cita.num_paciente}
                              </span>
                              <span className="text-[11px] text-slate-500 font-mono">
                                #{cita.num_cita} • {cita.num_paciente}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="block font-medium text-xs">{cita.fecha}</span>
                          <span className="block text-[11px] text-on-surface-muted">{formatearHora12(cita.hora)}</span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="block text-xs font-medium">{cita.nombre_medico}</span>
                          <span className="block text-[11px] text-on-surface-muted">{cita.num_empleado_medico}</span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${obtenerEstiloBadgeEstado(cita.estado)}`}>
                            {cita.estado}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {bloqueada ? (
                            <span className="text-[11px] text-slate-400 font-medium">No disponible</span>
                          ) : puedeCancelar ? (
                            <span className="text-[11px] text-emerald-700 font-semibold">Disponible</span>
                          ) : (
                            <span className="text-[11px] text-slate-400">No disponible</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Panel Lateral de Detalle */}
        <div className="col-span-12 lg:col-span-4 bg-white border border-outline-light rounded-xl p-4 sm:p-5 flex flex-col gap-4 shadow-2xs">
          {citaSeleccionada ? (
            <>
              <div className="flex items-center justify-between border-b border-outline-light pb-3">
                <span className="font-headline font-semibold text-xs text-on-surface uppercase tracking-wider">
                  Información de la Cita
                </span>
                <span className="text-xs font-mono text-on-surface-muted">Folio #{citaSeleccionada.num_cita}</span>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 flex items-center justify-center font-bold text-sm shrink-0">
                  {obtenerIniciales(citaSeleccionada.nombre_paciente || citaSeleccionada.num_paciente)}
                </div>
                <div className="min-w-0">
                  <h2 className="font-headline font-bold text-base text-on-surface truncate">
                    {citaSeleccionada.nombre_paciente || citaSeleccionada.num_paciente}
                  </h2>
                  <span className="text-xs text-on-surface-muted font-mono">
                    ID Paciente: {citaSeleccionada.num_paciente}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-lg border border-outline-light/60 text-xs">
                <div>
                  <span className="text-[11px] text-on-surface-muted block">Fecha y Horario</span>
                  <span className="font-semibold">{citaSeleccionada.fecha} • {formatearHora12(citaSeleccionada.hora)}</span>
                </div>
                <div>
                  <span className="text-[11px] text-on-surface-muted block">Médico Asignado</span>
                  <span className="font-semibold">{citaSeleccionada.nombre_medico}</span>
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    onClick={() => manejarCheckIn(citaSeleccionada)}
                    disabled={(citaSeleccionada.estado || '').trim().toLowerCase() !== 'pendiente'}
                    className="flex-1 py-2.5 sm:py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary-hover transition-colors disabled:bg-slate-300 disabled:cursor-not-allowed"
                    type="button"
                  >
                    {obtenerEtiquetaBotonCheckIn(citaSeleccionada.estado)}
                  </button>
                  <button
                    onClick={() => setCitaEditando(citaSeleccionada)}
                    disabled={!selCancelable}
                    className={`px-3 py-2.5 sm:py-2 border rounded-lg text-xs font-semibold transition-colors ${
                      selCancelable
                        ? 'border-sand text-sand-dark bg-sand-light hover:bg-sand/20'
                        : 'border-slate-200 text-slate-400 bg-slate-100 cursor-not-allowed'
                    }`}
                    type="button"
                  >
                    Editar
                  </button>
                  <button
                    onClick={() => manejarCancelarCita(citaSeleccionada)}
                    disabled={!selCancelable}
                    className={`px-3 py-2.5 sm:py-2 border rounded-lg text-xs font-semibold transition-colors ${
                      selCancelable
                        ? 'border-red-200 text-red-600 bg-red-50 hover:bg-red-100'
                        : 'border-slate-200 text-slate-400 bg-slate-100 cursor-not-allowed'
                    }`}
                    type="button"
                  >
                    Cancelar
                  </button>
                </div>

                {onVerExpediente && citaSeleccionada.num_paciente && (
                  <button
                    type="button"
                    onClick={() =>
                      onVerExpediente({
                        num_paciente: citaSeleccionada.num_paciente,
                        nombre_completo: citaSeleccionada.nombre_paciente || citaSeleccionada.num_paciente,
                      })
                    }
                    className="w-full py-2 px-3 bg-teal-50/70 border border-teal-200 text-primary rounded-lg text-xs font-semibold hover:bg-teal-100/70 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[16px]">folder_shared</span>
                    <span>Ver expediente completo</span>
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="py-8 text-center text-xs text-slate-400">
              Selecciona una cita de la lista para ver su información.
            </div>
          )}
        </div>
      </div>

      {citaEditando && (
        <EditarCitaModal
          cita={citaEditando}
          onCerrar={() => setCitaEditando(null)}
          onGuardado={() => {
            alert(`Cita #${citaEditando.num_cita} actualizada correctamente.`);
            cargarCitasBackend(true);
          }}
        />
      )}
    </div>
  );
};

export default CitasDelDia;