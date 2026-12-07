import { useState, useEffect } from 'react';

const DOCTORES_FALLBACK = [
  { num_empleado: 'EMP-001', nombre: 'Dr. Alejandro Ruiz', especialidad: 'Medicina General' },
  { num_empleado: 'EMP-002', nombre: 'Dra. Valeria Salas', especialidad: 'Medicina General' },
  { num_empleado: 'EMP-003', nombre: 'Dr. Fernando Castro', especialidad: 'Medicina Interna' },
];

const HORARIOS_24 = [
  { valor: '08:00:00', etiqueta: '08:00 AM' },
  { valor: '09:30:00', etiqueta: '09:30 AM' },
  { valor: '11:00:00', etiqueta: '11:00 AM' },
  { valor: '12:30:00', etiqueta: '12:30 PM' },
  { valor: '14:00:00', etiqueta: '02:00 PM' },
  { valor: '15:30:00', etiqueta: '03:30 PM' },
  { valor: '17:00:00', etiqueta: '05:00 PM' },
  { valor: '18:30:00', etiqueta: '06:30 PM' },
  { valor: '20:00:00', etiqueta: '08:00 PM' },
  { valor: '21:30:00', etiqueta: '09:30 PM' },
];

const normalizarHora24 = (hora) => {
  if (!hora) return '09:30:00';
  const partes = String(hora).split(':');
  return `${String(partes[0] || '09').padStart(2, '0')}:${String(partes[1] || '30').padStart(2, '0')}:00`;
};

const EditarCitaModal = ({ cita, onCerrar, onGuardado }) => {
  const [doctores, setDoctores] = useState(DOCTORES_FALLBACK);
  const [fecha, setFecha] = useState(cita?.fecha || '');
  const [hora, setHora] = useState(() => normalizarHora24(cita?.hora));
  const [numMedico, setNumMedico] = useState(cita?.num_empleado_medico || 'EMP-001');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let activo = true;
    fetch('/api/medicos')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (activo && Array.isArray(data) && data.length > 0) {
          setDoctores(data);
        }
      })
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, []);

  if (!cita) return null;

  const manejarGuardar = async (e) => {
    e.preventDefault();
    setError('');
    if (!fecha || !hora || !numMedico) {
      setError('Selecciona fecha, horario y especialista.');
      return;
    }

    setGuardando(true);
    try {
      const res = await fetch(`/api/citas/${cita.num_cita}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fecha,
          hora,
          num_empleado_medico: numMedico,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.detail === 'string' ? data.detail : 'No se pudo actualizar la cita.');
        return;
      }
      if (onGuardado) onGuardado(data);
      onCerrar();
    } catch (err) {
      console.error('Error al editar cita:', err);
      setError('Error de conexión con el servidor.');
    } finally {
      setGuardando(false);
    }
  };

  const hoyISO = new Date().toISOString().split('T')[0];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={() => !guardando && onCerrar()}
    >
      <div
        className="w-full max-w-md bg-white border border-outline-light rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-outline-light flex items-center justify-between bg-primary-light/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-primary text-white flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[19px]">edit_calendar</span>
            </div>
            <div>
              <h2 className="font-headline text-base text-primary">
                Editar Cita #{cita.num_cita}
              </h2>
              <p className="text-[11px] text-on-surface-muted">
                Disponible con 48 horas o más de anticipación
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={guardando}
            onClick={onCerrar}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-white/80 flex items-center"
            aria-label="Cerrar"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <form onSubmit={manejarGuardar} className="p-5 flex flex-col gap-4">
          <div className="bg-background border border-outline-light rounded-xl px-3.5 py-2.5 text-xs">
            <span className="text-on-surface-muted block">Paciente</span>
            <strong className="text-on-surface">
              {cita.nombre_paciente || cita.num_paciente} ({cita.num_paciente})
            </strong>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="edit-cita-fecha" className="text-xs font-semibold text-on-surface">
              Nueva Fecha
            </label>
            <input
              id="edit-cita-fecha"
              type="date"
              min={hoyISO}
              required
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="w-full px-3.5 py-2 bg-background border border-outline-light rounded-lg text-xs text-on-surface focus:bg-white focus:outline-none focus:border-primary"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="edit-cita-hora" className="text-xs font-semibold text-on-surface">
              Nuevo Horario
            </label>
            <select
              id="edit-cita-hora"
              value={hora}
              onChange={(e) => setHora(e.target.value)}
              className="w-full px-3.5 py-2 bg-background border border-outline-light rounded-lg text-xs text-on-surface focus:bg-white focus:outline-none focus:border-primary"
            >
              {HORARIOS_24.map((h) => (
                <option key={h.valor} value={h.valor}>
                  {h.etiqueta}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="edit-cita-medico" className="text-xs font-semibold text-on-surface">
              Especialista / Médico
            </label>
            <select
              id="edit-cita-medico"
              value={numMedico}
              onChange={(e) => setNumMedico(e.target.value)}
              className="w-full px-3.5 py-2 bg-background border border-outline-light rounded-lg text-xs text-on-surface focus:bg-white focus:outline-none focus:border-primary"
            >
              {doctores.map((d) => (
                <option key={d.num_empleado} value={d.num_empleado}>
                  {d.nombre} ({d.num_empleado}) — {d.especialidad}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-xs font-medium flex items-start gap-2">
              <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">error</span>
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-outline-light">
            <button
              type="button"
              disabled={guardando}
              onClick={onCerrar}
              className="w-full sm:w-auto px-4 py-2 bg-white border border-outline-light text-secondary rounded-lg text-xs font-semibold hover:bg-background"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="w-full sm:w-auto px-4 py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary-hover shadow-xs disabled:bg-sage"
            >
              {guardando ? 'Guardando...' : 'Guardar Cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditarCitaModal;
