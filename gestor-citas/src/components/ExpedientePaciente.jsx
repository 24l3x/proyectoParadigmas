import { useState, useEffect } from 'react';

const formatearHora12 = (hora24) => {
  if (!hora24) return '';
  if (String(hora24).includes('AM') || String(hora24).includes('PM')) return hora24;
  const partes = String(hora24).split(':');
  let h = parseInt(partes[0], 10);
  const m = partes[1] || '00';
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
};

const formatearFechaLegible = (fechaISO) => {
  if (!fechaISO) return '';
  const [yyyy, mm, dd] = String(fechaISO).split('-').map(Number);
  if (!yyyy || !mm || !dd) return fechaISO;
  const fecha = new Date(yyyy, mm - 1, dd);
  return fecha.toLocaleDateString('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const obtenerIniciales = (nombre) => {
  if (!nombre) return 'PA';
  const partes = nombre.trim().split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[1][0]).toUpperCase();
};

const esPacienteActivo = (paciente) => {
  if (typeof paciente?.activo === 'boolean') return paciente.activo;
  const estado = (paciente?.estado || '').trim().toLowerCase();
  return !['dado de alta', 'dado_de_alta', 'archivado', 'inactivo'].includes(estado);
};

const obtenerEstiloEstadoCita = (estado) => {
  const norm = (estado || '').trim().toLowerCase();
  if (norm === 'atendido' || norm === 'atendida' || norm === 'completada') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (norm === 'cancelada') {
    return 'bg-red-50 text-red-700 border-red-200';
  }
  if (norm === 'en sala' || norm === 'en espera') {
    return 'bg-sky-50 text-sky-700 border-sky-200';
  }
  return 'bg-amber-50 text-amber-700 border-amber-200';
};

const ExpedientePaciente = ({
  identificadorPaciente,
  pacienteInicial,
  usuario,
  onCerrar,
  onPacienteActualizado,
}) => {
  const [historial, setHistorial] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [pestanaCitas, setPestanaCitas] = useState('proximas');

  const [mostrarModalAlta, setMostrarModalAlta] = useState(false);
  const [motivoAlta, setMotivoAlta] = useState('');
  const [procesandoAlta, setProcesandoAlta] = useState(false);
  const [errorAlta, setErrorAlta] = useState('');
  const [mensajeExito, setMensajeExito] = useState('');

  const obtenerHistorialDesdeAPI = async (identificador, signal) => {
    const res = await fetch(
      `/api/pacientes/${encodeURIComponent(identificador)}/historial`,
      { signal }
    );
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(
        typeof data.detail === 'string'
          ? data.detail
          : 'No se pudo cargar el expediente del paciente.'
      );
    }
    return res.json();
  };

  useEffect(() => {
    if (!identificadorPaciente) return;
    const controller = new AbortController();
    let activoEfecto = true;

    obtenerHistorialDesdeAPI(identificadorPaciente, controller.signal)
      .then((data) => {
        if (!activoEfecto) return;
        setHistorial(data);
        setError('');
      })
      .catch((err) => {
        if (!activoEfecto || err.name === 'AbortError') return;
        console.error('Error al cargar historial del paciente:', err);
        setError(err.message || 'Error de conexión al obtener el expediente.');
      })
      .finally(() => {
        if (activoEfecto) setCargando(false);
      });

    return () => {
      activoEfecto = false;
      controller.abort();
    };
  }, [identificadorPaciente]);

  const cargarHistorial = async () => {
    if (!identificadorPaciente) return;
    setCargando(true);
    setError('');
    try {
      const data = await obtenerHistorialDesdeAPI(identificadorPaciente);
      setHistorial(data);
    } catch (err) {
      console.error('Error al cargar historial del paciente:', err);
      setError(err.message || 'Error de conexión al obtener el expediente.');
    } finally {
      setCargando(false);
    }
  };

  const paciente = historial?.paciente || pacienteInicial || null;
  const activo = esPacienteActivo(paciente);
  const citasProximas = historial?.citas_proximas || [];
  const citasPasadas = historial?.citas_pasadas || [];
  const citasVisibles = pestanaCitas === 'proximas' ? citasProximas : citasPasadas;

  const manejarConfirmarAlta = async (e) => {
    e.preventDefault();
    if (!paciente?.num_paciente) return;

    setProcesandoAlta(true);
    setErrorAlta('');

    try {
      const res = await fetch(
        `/api/pacientes/${encodeURIComponent(paciente.num_paciente)}/alta`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            motivo: motivoAlta.trim() || null,
            id_usuario_asistente: usuario?.id || '00000000-0000-0000-0000-000000000000',
          }),
        }
      );

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data.detail === 'string'
            ? data.detail
            : 'No se pudo dar de alta al paciente.'
        );
      }

      setHistorial((prev) =>
        prev
          ? { ...prev, paciente: { ...prev.paciente, ...data } }
          : { paciente: data, citas_proximas: [], citas_pasadas: [], total_citas: 0 }
      );
      if (onPacienteActualizado) {
        onPacienteActualizado(data);
      }
      setMostrarModalAlta(false);
      setMotivoAlta('');
      setMensajeExito(
        data.mensaje || `El paciente ${data.num_paciente} ha sido dado de alta y archivado.`
      );
    } catch (err) {
      console.error('Error al dar de alta al paciente:', err);
      setErrorAlta(err.message || 'Error de conexión con el servidor.');
    } finally {
      setProcesandoAlta(false);
    }
  };

  return (
    <>
      <section
        aria-label="Expediente del paciente"
        className="bg-white border border-outline-light rounded-2xl shadow-xs overflow-hidden flex flex-col"
      >
        {/* Barra superior del expediente */}
        <div className="px-4 sm:px-6 py-4 bg-slate-50/80 border-b border-outline-light flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-primary text-[22px]">
              folder_shared
            </span>
            <div>
              <h2 className="font-headline font-bold text-base text-on-surface">
                Expediente e Historial del Paciente
              </h2>
              <p className="text-[11px] text-on-surface-muted">
                Información general, seguimiento de citas y gestión de alta administrativa
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => cargarHistorial()}
              disabled={cargando}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-outline-light text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors disabled:opacity-60"
            >
              <span className={`material-symbols-outlined text-[15px] ${cargando ? 'animate-spin' : ''}`}>
                refresh
              </span>
              <span>Actualizar</span>
            </button>
            {onCerrar && (
              <button
                type="button"
                onClick={onCerrar}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-outline-light text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-100 transition-colors"
              >
                <span className="material-symbols-outlined text-[15px]">close</span>
                <span>Cerrar</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-6 flex flex-col gap-6">
          {/* Mensaje de confirmación tras dar de alta */}
          {mensajeExito && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-emerald-600 shrink-0">
                  check_circle
                </span>
                <span>{mensajeExito}</span>
              </div>
              <button
                type="button"
                onClick={() => setMensajeExito('')}
                className="p-1 rounded-md hover:bg-emerald-100 text-emerald-700 flex items-center justify-center"
                aria-label="Ocultar aviso"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
          )}

          {/* Error de carga */}
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3.5 text-xs font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => cargarHistorial()}
                className="self-start sm:self-auto px-3 py-1.5 bg-white border border-red-200 text-red-700 rounded-lg text-xs font-semibold hover:bg-red-100/60 transition-colors"
              >
                Reintentar
              </button>
            </div>
          )}

          {/* Encabezado y Datos Generales del Paciente */}
          {paciente && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-outline-light">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-14 h-14 rounded-2xl flex items-center justify-center font-headline font-bold text-lg shrink-0 border ${
                      activo
                        ? 'bg-teal-50 text-teal-800 border-teal-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                  >
                    {obtenerIniciales(paciente.nombre_completo || paciente.nombre)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-headline text-lg sm:text-xl font-bold text-on-surface truncate">
                        {paciente.nombre_completo || `${paciente.nombre} ${paciente.apellidos}`}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          activo
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-300'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            activo ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                        {activo ? 'Activo' : 'Dado de alta'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-on-surface-muted">
                      <span className="font-mono font-semibold text-primary">
                        {paciente.num_paciente}
                      </span>
                      {paciente.id_expediente && (
                        <>
                          <span>•</span>
                          <span>Expediente #{paciente.id_expediente}</span>
                        </>
                      )}
                      {paciente.fecha_creacion_expediente && (
                        <>
                          <span>•</span>
                          <span>
                            Apertura: {formatearFechaLegible(paciente.fecha_creacion_expediente)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Acción de Dar de Alta / Archivar Paciente */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activo ? (
                    <button
                      type="button"
                      onClick={() => {
                        setErrorAlta('');
                        setMostrarModalAlta(true);
                      }}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-semibold hover:bg-red-100 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]">archive</span>
                      <span>Dar de alta / Archivar paciente</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-100 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold">
                      <span className="material-symbols-outlined text-[18px] text-slate-500">
                        inventory_2
                      </span>
                      <span>Paciente dado de alta / archivado</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Tarjetas de datos generales */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-slate-50/80 border border-outline-light/80 rounded-xl p-3.5">
                  <span className="text-[11px] font-medium text-on-surface-muted flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px] text-primary">badge</span>
                    Número de Paciente
                  </span>
                  <p className="font-mono font-bold text-sm text-on-surface mt-1">
                    {paciente.num_paciente}
                  </p>
                </div>

                <div className="bg-slate-50/80 border border-outline-light/80 rounded-xl p-3.5">
                  <span className="text-[11px] font-medium text-on-surface-muted flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px] text-primary">mail</span>
                    Contacto (Correo)
                  </span>
                  <p className="font-semibold text-xs text-on-surface mt-1.5 truncate" title={paciente.correo || ''}>
                    {paciente.correo || 'No registrado'}
                  </p>
                </div>

                <div className="bg-slate-50/80 border border-outline-light/80 rounded-xl p-3.5">
                  <span className="text-[11px] font-medium text-on-surface-muted flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px] text-primary">verified_user</span>
                    Estatus Actual
                  </span>
                  <p className={`font-bold text-sm mt-1 ${activo ? 'text-emerald-700' : 'text-slate-600'}`}>
                    {activo ? 'Activo' : 'Dado de alta'}
                  </p>
                </div>

                <div className="bg-slate-50/80 border border-outline-light/80 rounded-xl p-3.5">
                  <span className="text-[11px] font-medium text-on-surface-muted flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px] text-primary">monitor_heart</span>
                    Estado Clínico / Notas
                  </span>
                  <p className="font-semibold text-xs text-on-surface mt-1.5 break-words">
                    {paciente.estado_clinico || 'Estable'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Historial de Citas con Pestañas Separadas */}
          <div className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-headline font-bold text-sm sm:text-base text-on-surface flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-[20px]">
                    history
                  </span>
                  <span>Historial de Citas</span>
                </h3>
                <p className="text-[11px] text-on-surface-muted mt-0.5">
                  Total registradas: {historial ? historial.total_citas : '—'}
                </p>
              </div>

              {/* Pestañas Próximas vs Pasadas */}
              <div
                role="tablist"
                aria-label="Filtro de historial de citas"
                className="inline-flex bg-slate-100 p-1 rounded-xl border border-outline-light/70 self-start sm:self-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={pestanaCitas === 'proximas'}
                  onClick={() => setPestanaCitas('proximas')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                    pestanaCitas === 'proximas'
                      ? 'bg-white text-primary shadow-2xs'
                      : 'text-slate-600 hover:text-on-surface'
                  }`}
                >
                  <span>Citas Próximas</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      pestanaCitas === 'proximas'
                        ? 'bg-teal-50 text-primary'
                        : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    {citasProximas.length}
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={pestanaCitas === 'pasadas'}
                  onClick={() => setPestanaCitas('pasadas')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                    pestanaCitas === 'pasadas'
                      ? 'bg-white text-primary shadow-2xs'
                      : 'text-slate-600 hover:text-on-surface'
                  }`}
                >
                  <span>Citas Pasadas</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      pestanaCitas === 'pasadas'
                        ? 'bg-teal-50 text-primary'
                        : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    {citasPasadas.length}
                  </span>
                </button>
              </div>
            </div>

            {cargando ? (
              <div className="py-10 bg-slate-50/70 border border-outline-light/70 rounded-xl flex flex-col items-center justify-center gap-2 text-xs text-on-surface-muted">
                <span className="material-symbols-outlined text-primary text-[26px] animate-spin">
                  progress_activity
                </span>
                <span>Cargando historial de citas del paciente...</span>
              </div>
            ) : citasVisibles.length === 0 ? (
              <div className="py-8 px-4 bg-slate-50/60 border border-dashed border-slate-300 rounded-xl text-center flex flex-col items-center justify-center gap-1.5">
                <span className="material-symbols-outlined text-slate-400 text-[28px]">
                  {pestanaCitas === 'proximas' ? 'event_available' : 'event_note'}
                </span>
                <p className="font-semibold text-xs text-on-surface">
                  {pestanaCitas === 'proximas'
                    ? 'Sin citas próximas programadas'
                    : 'Sin citas pasadas registradas'}
                </p>
                <p className="text-[11px] text-on-surface-muted">
                  {pestanaCitas === 'proximas'
                    ? 'Este paciente no tiene citas pendientes ni en espera actualmente.'
                    : 'No hay citas completadas ni canceladas en el historial de este paciente.'}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {citasVisibles.map((cita) => (
                  <div
                    key={cita.num_cita}
                    className="p-4 bg-white border border-outline-light rounded-xl hover:border-slate-300 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-teal-50/80 border border-teal-100 text-primary flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[20px]">
                          {pestanaCitas === 'proximas' ? 'calendar_clock' : 'event_note'}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-headline font-bold text-sm text-on-surface capitalize">
                            {formatearFechaLegible(cita.fecha)}
                          </span>
                          <span className="text-xs font-semibold text-primary bg-teal-50 px-2 py-0.5 rounded-md">
                            {formatearHora12(cita.hora)}
                          </span>
                          <span className="text-[11px] font-mono text-slate-400">
                            Folio #{cita.num_cita}
                          </span>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-on-surface-muted">
                          <span className="inline-flex items-center gap-1 font-medium text-on-surface">
                            <span className="material-symbols-outlined text-[15px] text-slate-400">
                              stethoscope
                            </span>
                            {cita.nombre_medico || 'Médico asignado'}
                            {cita.num_empleado_medico && (
                              <span className="text-[11px] font-mono text-slate-400">
                                ({cita.num_empleado_medico})
                              </span>
                            )}
                          </span>
                        </div>

                        <p className="mt-1 text-xs text-on-surface-muted flex items-start gap-1.5">
                          <span className="material-symbols-outlined text-[15px] text-slate-400 mt-0.5 shrink-0">
                            notes
                          </span>
                          <span>
                            <strong className="text-slate-600 font-semibold">Motivo:</strong>{' '}
                            {cita.motivo || 'Consulta médica general'}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center md:flex-col md:items-end justify-between gap-1.5 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-outline-light/60">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${obtenerEstiloEstadoCita(
                          cita.estado
                        )}`}
                      >
                        {cita.estado}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {cita.fecha}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Modal de Confirmación: Dar de Alta / Archivar Paciente */}
      {mostrarModalAlta && paciente && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !procesandoAlta && setMostrarModalAlta(false)}
        >
          <div
            className="w-full max-w-md bg-white border border-outline-light rounded-2xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-outline-light flex items-center justify-between bg-red-50/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-red-100 text-red-700 border border-red-200 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">archive</span>
                </div>
                <div>
                  <h3 className="font-headline font-bold text-sm text-on-surface">
                    Dar de alta / Archivar paciente
                  </h3>
                  <p className="text-[11px] text-on-surface-muted">
                    Confirmación requerida
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={procesandoAlta}
                onClick={() => setMostrarModalAlta(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-white/80 transition-colors flex items-center justify-center"
                aria-label="Cerrar confirmación"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <form onSubmit={manejarConfirmarAlta} className="p-5 flex flex-col gap-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                ¿Confirmas que deseas dar de alta y archivar a{' '}
                <strong className="text-on-surface">
                  {paciente.nombre_completo || `${paciente.nombre} ${paciente.apellidos}`}
                </strong>{' '}
                (<span className="font-mono font-semibold text-primary">{paciente.num_paciente}</span>)?
                Su estatus cambiará a <strong className="text-on-surface">Dado de alta</strong> en la base de datos.
              </p>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="motivo-alta-paciente"
                  className="text-xs font-semibold text-on-surface"
                >
                  Motivo de alta / archivo <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <textarea
                  id="motivo-alta-paciente"
                  rows={2}
                  value={motivoAlta}
                  onChange={(e) => setMotivoAlta(e.target.value)}
                  placeholder="Ej. Tratamiento finalizado, alta médica o archivo administrativo..."
                  className="w-full px-3 py-2 bg-slate-50 border border-outline-light rounded-lg text-xs text-on-surface focus:bg-white focus:outline-none focus:border-primary resize-none transition-colors"
                />
              </div>

              {errorAlta && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-xs font-medium flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
                  <span>{errorAlta}</span>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-outline-light">
                <button
                  type="button"
                  disabled={procesandoAlta}
                  onClick={() => setMostrarModalAlta(false)}
                  className="w-full sm:w-auto px-4 py-2 bg-white border border-outline-light text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={procesandoAlta}
                  className="w-full sm:w-auto px-4 py-2 bg-red-600 text-white rounded-lg text-xs font-semibold hover:bg-red-700 shadow-xs transition-colors flex items-center justify-center gap-1.5 disabled:bg-slate-400 disabled:cursor-not-allowed"
                >
                  <span className={`material-symbols-outlined text-[16px] ${procesandoAlta ? 'animate-spin' : ''}`}>
                    {procesandoAlta ? 'progress_activity' : 'check'}
                  </span>
                  <span>{procesandoAlta ? 'Procesando...' : 'Confirmar alta'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default ExpedientePaciente;
