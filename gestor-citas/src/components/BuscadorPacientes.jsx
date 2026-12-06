import { useState, useEffect, useRef, useCallback } from 'react';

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

const BuscadorPacientes = ({
  pacienteSeleccionado,
  onSeleccionarPaciente,
  pacientesActualizados = {},
}) => {
  const [termino, setTermino] = useState('');
  const [resultados, setResultados] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [busquedaRealizada, setBusquedaRealizada] = useState(false);
  const [ultimoTerminoBuscado, setUltimoTerminoBuscado] = useState('');
  const abortControllerRef = useRef(null);

  const ejecutarBusqueda = useCallback(async (textoBusqueda) => {
    const criterio = (textoBusqueda || '').trim();
    if (!criterio) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      setResultados([]);
      setError('');
      setCargando(false);
      setBusquedaRealizada(false);
      setUltimoTerminoBuscado('');
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setCargando(true);
    setError('');

    try {
      const res = await fetch(`/api/pacientes/buscar?q=${encodeURIComponent(criterio)}`, {
        signal: controller.signal,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(
          typeof data.detail === 'string'
            ? data.detail
            : 'No se pudo completar la búsqueda de pacientes.'
        );
      }

      const data = await res.json();
      setResultados(Array.isArray(data) ? data : []);
      setBusquedaRealizada(true);
      setUltimoTerminoBuscado(criterio);
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.error('Error al buscar pacientes:', err);
      setError(err.message || 'Error de conexión con el servidor al buscar pacientes.');
      setResultados([]);
      setBusquedaRealizada(true);
      setUltimoTerminoBuscado(criterio);
    } finally {
      if (abortControllerRef.current === controller) {
        setCargando(false);
      }
    }
  }, []);

  // Búsqueda en tiempo real con debounce de 300ms
  useEffect(() => {
    const criterio = termino.trim();
    if (!criterio) return;

    const timer = setTimeout(() => {
      ejecutarBusqueda(criterio);
    }, 300);

    return () => clearTimeout(timer);
  }, [termino, ejecutarBusqueda]);

  // Limpiar solicitud pendiente al desmontar
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const limpiarBusqueda = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setTermino('');
    setResultados([]);
    setError('');
    setCargando(false);
    setBusquedaRealizada(false);
    setUltimoTerminoBuscado('');
  };

  const manejarCambioTermino = (e) => {
    const valor = e.target.value;
    setTermino(valor);
    if (!valor.trim()) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      setResultados([]);
      setError('');
      setCargando(false);
      setBusquedaRealizada(false);
      setUltimoTerminoBuscado('');
    }
  };

  const manejarSubmit = (e) => {
    e.preventDefault();
    ejecutarBusqueda(termino);
  };

  // Combinar resultados con actualizaciones recientes de estado (ej. Dar de alta)
  const resultadosVisibles = resultados.map((pac) => {
    const actualizado = pacientesActualizados[pac.num_paciente];
    return actualizado ? { ...pac, ...actualizado } : pac;
  });

  return (
    <section
      aria-label="Buscador de pacientes"
      className="bg-white border border-outline-light rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col gap-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-primary border border-teal-200 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]">person_search</span>
          </div>
          <div>
            <h2 className="font-headline text-base sm:text-lg font-bold text-on-surface tracking-tight">
              Buscador de Pacientes y Expedientes
            </h2>
            <p className="text-xs text-on-surface-muted">
              Consulta expedientes, historial de citas y estatus por nombre completo o número de paciente (ej. PAC-001).
            </p>
          </div>
        </div>
        {busquedaRealizada && !cargando && (
          <button
            type="button"
            onClick={limpiarBusqueda}
            className="self-start sm:self-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-on-surface hover:bg-slate-100 transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
            <span>Limpiar búsqueda</span>
          </button>
        )}
      </div>

      {/* Campo de búsqueda prominente */}
      <form onSubmit={manejarSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-[22px] pointer-events-none">
            search
          </span>
          <input
            type="text"
            value={termino}
            onChange={manejarCambioTermino}
            placeholder="Buscar paciente por nombre completo o número/ID (ej. María López o PAC-001)..."
            aria-label="Buscar paciente por nombre completo o número de paciente"
            className="w-full pl-12 pr-10 py-3.5 bg-slate-50 border border-outline-light rounded-xl text-sm sm:text-base text-on-surface placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all"
          />
          {termino && (
            <button
              type="button"
              onClick={limpiarBusqueda}
              aria-label="Limpiar texto de búsqueda"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 flex items-center justify-center transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={cargando || !termino.trim()}
          className="px-6 py-3.5 bg-primary text-white rounded-xl text-sm font-semibold hover:bg-primary-hover shadow-xs transition-colors flex items-center justify-center gap-2 shrink-0 disabled:bg-slate-300 disabled:cursor-not-allowed"
        >
          <span className={`material-symbols-outlined text-[20px] ${cargando ? 'animate-spin' : ''}`}>
            {cargando ? 'progress_activity' : 'search'}
          </span>
          <span>{cargando ? 'Buscando...' : 'Buscar'}</span>
        </button>
      </form>

      {/* Estado: Cargando */}
      {cargando && (
        <div className="bg-slate-50 border border-outline-light/80 rounded-xl px-4 py-4 flex items-center gap-3 text-xs text-on-surface-muted">
          <span className="material-symbols-outlined text-primary text-[20px] animate-spin">
            progress_activity
          </span>
          <span>Buscando coincidencias para <strong>&ldquo;{termino.trim()}&rdquo;</strong>...</span>
        </div>
      )}

      {/* Estado: Error */}
      {!cargando && error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => ejecutarBusqueda(termino)}
            className="self-start sm:self-auto px-3 py-1 bg-white border border-red-200 text-red-700 rounded-lg text-xs font-semibold hover:bg-red-100/60 transition-colors"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Estado: Sin resultados */}
      {!cargando && !error && busquedaRealizada && resultadosVisibles.length === 0 && (
        <div className="bg-slate-50/80 border border-dashed border-slate-300 rounded-xl p-6 text-center flex flex-col items-center justify-center gap-2">
          <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
            <span className="material-symbols-outlined text-[24px]">person_off</span>
          </div>
          <h3 className="font-headline font-bold text-sm text-on-surface">
            Paciente no encontrado
          </h3>
          <p className="text-xs text-on-surface-muted max-w-md">
            No se encontraron pacientes que coincidan con <strong>&ldquo;{ultimoTerminoBuscado}&rdquo;</strong> por nombre completo ni por número de paciente.
          </p>
        </div>
      )}

      {/* Estado: Resultados encontrados */}
      {!cargando && !error && resultadosVisibles.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-on-surface-muted">
              {resultadosVisibles.length === 1
                ? '1 paciente encontrado'
                : `${resultadosVisibles.length} pacientes encontrados`}
              {' · '}Selecciona un paciente para abrir su expediente
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-0.5">
            {resultadosVisibles.map((pac) => {
              const activo = esPacienteActivo(pac);
              const seleccionado =
                pacienteSeleccionado?.num_paciente === pac.num_paciente;

              return (
                <button
                  key={pac.id_usuario || pac.num_paciente}
                  type="button"
                  onClick={() => onSeleccionarPaciente(pac)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 group ${
                    seleccionado
                      ? 'bg-teal-50/70 border-primary ring-1 ring-primary/30 shadow-2xs'
                      : 'bg-white border-outline-light hover:border-primary/50 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 border ${
                        activo
                          ? 'bg-teal-50 text-teal-800 border-teal-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}
                    >
                      {obtenerIniciales(pac.nombre_completo || pac.nombre)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-headline font-bold text-sm text-on-surface truncate">
                          {pac.nombre_completo || `${pac.nombre} ${pac.apellidos}`}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            activo
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              activo ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                          {activo ? 'Activo' : 'Dado de alta'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[11px] text-on-surface-muted">
                        <span className="font-mono font-semibold text-primary">
                          {pac.num_paciente}
                        </span>
                        {pac.correo && (
                          <>
                            <span>•</span>
                            <span className="truncate max-w-[180px] sm:max-w-[220px]">
                              {pac.correo}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 text-xs font-semibold text-primary shrink-0">
                    <span className="hidden sm:inline text-[11px] group-hover:underline">
                      {seleccionado ? 'Abierto' : 'Expediente'}
                    </span>
                    <span className="material-symbols-outlined text-[18px]">
                      chevron_right
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};

export default BuscadorPacientes;
