import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';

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

const aFechaISO = (fecha) => {
  const yyyy = fecha.getFullYear();
  const mm = String(fecha.getMonth() + 1).padStart(2, '0');
  const dd = String(fecha.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const generarSemanaDesdeOffset = (offsetSemanas = 0) => {
  const diasNombres = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const mesesNombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const hoyISO = aFechaISO(hoy);

  const base = new Date(hoy);
  base.setDate(base.getDate() + offsetSemanas * 7);

  const dias = [];
  for (let i = 0; i < 7; i++) {
    const f = new Date(base);
    f.setDate(base.getDate() + i);
    const fechaISO = aFechaISO(f);
    dias.push({
      dia: fechaISO === hoyISO ? `Hoy (${diasNombres[f.getDay()]})` : diasNombres[f.getDay()],
      fecha: `${f.getDate()} ${mesesNombres[f.getMonth()]}`,
      fechaISO,
      capacidad: 10,
    });
  }
  return dias;
};

const obtenerEstiloSemaforo = (ocupadas, capacidad) => {
  const porcentaje = (ocupadas / capacidad) * 100;
  if (porcentaje >= 85) {
    return {
      card: 'bg-red-50/70 border-red-200',
      badge: 'bg-red-100 text-red-800 border-red-300',
      bar: 'bg-red-500',
      texto: 'Saturado',
    };
  }
  if (porcentaje >= 50) {
    return {
      card: 'bg-amber-50/70 border-amber-200',
      badge: 'bg-amber-100 text-amber-800 border-amber-300',
      bar: 'bg-amber-500',
      texto: 'Media',
    };
  }
  return {
    card: 'bg-emerald-50/70 border-emerald-200',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    bar: 'bg-emerald-500',
    texto: 'Disponible',
  };
};

const CalendarioSemanal = ({ numEmpleadoMedico = null, nombreMedico = '' }) => {
  const [offsetSemanas, setOffsetSemanas] = useState(0);
  const diasBase = useMemo(() => generarSemanaDesdeOffset(offsetSemanas), [offsetSemanas]);
  const [citasBD, setCitasBD] = useState([]);
  const [fechaSeleccionadaISO, setFechaSeleccionadaISO] = useState(() => generarSemanaDesdeOffset(0)[0].fechaISO);
  const seleccionManualRef = useRef(false);

  const cargarCitas = useCallback(async () => {
    try {
      const url = numEmpleadoMedico
        ? `/api/citas?num_empleado_medico=${encodeURIComponent(numEmpleadoMedico)}`
        : '/api/citas';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const lista = Array.isArray(data) ? data : [];
        const filtradas = numEmpleadoMedico
          ? lista.filter(
              (c) =>
                (c.num_empleado_medico || '').trim().toLowerCase() ===
                numEmpleadoMedico.trim().toLowerCase()
            )
          : lista;
        setCitasBD(filtradas);
      }
    } catch (error) {
      console.error('Error al cargar calendario desde BD:', error);
    }
  }, [numEmpleadoMedico]);

  useEffect(() => {
    cargarCitas();
    const intervalo = setInterval(cargarCitas, 5000);
    return () => clearInterval(intervalo);
  }, [cargarCitas]);

  const citasActivasGlobales = useMemo(
    () =>
      citasBD.filter((c) => (c.estado || '').trim().toLowerCase() !== 'cancelada'),
    [citasBD]
  );

  const datosSemana = useMemo(
    () =>
      diasBase.map((d) => {
        const citasDia = citasActivasGlobales.filter(
          (c) => String(c.fecha || '').slice(0, 10) === d.fechaISO
        );
        return {
          ...d,
          ocupadas: citasDia.length,
          citas: citasDia,
        };
      }),
    [diasBase, citasActivasGlobales]
  );

  // Si el usuario aún no hizo clic en un día y hoy no tiene citas, enfocar automáticamente el primer día con cita de la semana
  useEffect(() => {
    if (seleccionManualRef.current) return;
    const diaActual = datosSemana.find((d) => d.fechaISO === fechaSeleccionadaISO);
    if (diaActual && diaActual.citas.length > 0) return;

    const primerDiaConCitas = datosSemana.find((d) => d.citas.length > 0);
    if (primerDiaConCitas) {
      setFechaSeleccionadaISO(primerDiaConCitas.fechaISO);
    }
  }, [datosSemana, fechaSeleccionadaISO]);

  const totalCitasSemana = useMemo(
    () => datosSemana.reduce((acc, d) => acc + d.ocupadas, 0),
    [datosSemana]
  );

  const diaSeleccionado =
    datosSemana.find((d) => d.fechaISO === fechaSeleccionadaISO) || datosSemana[0];

  const cambiarSemana = (delta) => {
    const nuevoOffset = offsetSemanas + delta;
    const nuevaSemana = generarSemanaDesdeOffset(nuevoOffset);
    seleccionManualRef.current = false;
    setOffsetSemanas(nuevoOffset);
    setFechaSeleccionadaISO(nuevaSemana[0].fechaISO);
  };

  const irAHoy = () => {
    const semanaActual = generarSemanaDesdeOffset(0);
    seleccionManualRef.current = false;
    setOffsetSemanas(0);
    setFechaSeleccionadaISO(semanaActual[0].fechaISO);
  };

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col gap-5 sm:gap-6">
      {/* Encabezado y controles */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-headline text-xl sm:text-2xl font-bold text-on-surface tracking-tight">
            {numEmpleadoMedico ? 'Mi Calendario Semanal' : 'Calendario Semanal (Próximos 7 Días)'}
          </h1>
          <p className="text-xs text-on-surface-muted mt-0.5">
            {numEmpleadoMedico
              ? `Agenda exclusiva de ${nombreMedico || numEmpleadoMedico} (${numEmpleadoMedico}) • ${totalCitasSemana} cita(s) esta semana`
              : `Sincronizado dinámicamente con la base de datos • ${totalCitasSemana} cita(s) esta semana`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-white border border-outline-light rounded-xl p-1 text-xs">
            <button
              type="button"
              onClick={() => cambiarSemana(-1)}
              className="px-2.5 py-1 rounded-lg hover:bg-slate-100 text-slate-700 font-semibold flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[15px]">chevron_left</span>
              <span>Anterior</span>
            </button>
            <button
              type="button"
              onClick={irAHoy}
              className="px-2.5 py-1 rounded-lg hover:bg-primary-light text-primary font-bold"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => cambiarSemana(1)}
              className="px-2.5 py-1 rounded-lg hover:bg-slate-100 text-slate-700 font-semibold flex items-center gap-1"
            >
              <span>Siguiente</span>
              <span className="material-symbols-outlined text-[15px]">chevron_right</span>
            </button>
          </div>

          {/* Leyenda de colores */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-white px-3.5 py-2 rounded-xl border border-outline-light text-xs">
            <span className="flex items-center gap-1.5 font-medium text-slate-600">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Libre
            </span>
            <span className="flex items-center gap-1.5 font-medium text-slate-600">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Media
            </span>
            <span className="flex items-center gap-1.5 font-medium text-slate-600">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span> Saturado
            </span>
          </div>
        </div>
      </div>

      {/* Grid de los 7 días */}
      <div className="flex overflow-x-auto gap-3 pb-2 -mx-1 px-1 snap-x snap-mandatory lg:grid lg:grid-cols-7 lg:overflow-visible lg:pb-0 lg:mx-0 lg:px-0">
        {datosSemana.map((item) => {
          const semaforo = obtenerEstiloSemaforo(item.ocupadas, item.capacidad);
          const activo = diaSeleccionado.fechaISO === item.fechaISO;
          const porcentaje = Math.min(100, Math.round((item.ocupadas / item.capacidad) * 100));

          return (
            <button
              type="button"
              key={item.fechaISO}
              onClick={() => {
                seleccionManualRef.current = true;
                setFechaSeleccionadaISO(item.fechaISO);
              }}
              className={`min-w-[172px] sm:min-w-[185px] lg:min-w-0 shrink-0 snap-start rounded-xl border p-3.5 cursor-pointer transition-all flex flex-col justify-between text-left ${semaforo.card} ${
                activo ? 'ring-2 ring-primary shadow-sm scale-[1.01]' : 'hover:opacity-90'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="font-headline font-bold text-xs text-slate-800">{item.dia}</span>
                  <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full border shrink-0 ${semaforo.badge}`}>
                    {semaforo.texto}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 block mb-3">{item.fecha} ({item.fechaISO})</span>
              </div>

              <div>
                <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1">
                  <span>Citas</span>
                  <span className={item.ocupadas > 0 ? 'text-primary font-bold' : ''}>
                    {item.ocupadas} / {item.capacidad}
                  </span>
                </div>
                <div className="w-full h-2 bg-white/80 rounded-full overflow-hidden border border-slate-200/60">
                  <div className={`h-full ${semaforo.bar}`} style={{ width: `${porcentaje}%` }}></div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Detalle de las citas del día seleccionado */}
      <div className="bg-white border border-outline-light rounded-xl p-4 sm:p-5 shadow-2xs">
        <div className="flex items-center justify-between border-b border-outline-light pb-4 mb-4">
          <div>
            <h2 className="font-headline font-bold text-base text-on-surface">
              Citas del {diaSeleccionado.dia} ({diaSeleccionado.fechaISO})
            </h2>
            <p className="text-xs text-on-surface-muted">
              Mostrando {diaSeleccionado.citas.length} citas activas • {Math.max(0, diaSeleccionado.capacidad - diaSeleccionado.ocupadas)} espacios disponibles
            </p>
          </div>
        </div>

        {diaSeleccionado.citas.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            No hay citas agendadas para este día.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {diaSeleccionado.citas.map((cita) => (
              <div key={cita.num_cita} className="p-3.5 rounded-lg border border-outline-light bg-slate-50/60 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-primary block">{formatearHora12(cita.hora)}</span>
                  <span className="text-sm font-semibold text-on-surface block mt-0.5 truncate">
                    {cita.nombre_paciente || cita.num_paciente}
                  </span>
                  <span className="text-[11px] text-on-surface-muted block truncate">
                    #{cita.num_cita} • {cita.nombre_medico}
                  </span>
                </div>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 shrink-0">
                  {cita.estado}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default CalendarioSemanal;
