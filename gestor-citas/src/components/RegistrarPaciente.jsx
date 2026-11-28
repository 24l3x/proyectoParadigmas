import { useState } from 'react';

const RegistrarPaciente = ({ usuario, onVolver }) => {
  const [nombre, setNombre] = useState('');
  const [apellidos, setApellidos] = useState('');
  const [correo, setCorreo] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [pacienteCreado, setPacienteCreado] = useState(null);

  const manejarRegistro = async (e) => {
    e.preventDefault();
    setError('');
    setPacienteCreado(null);

    const nombreLimpio = nombre.trim();
    const apellidosLimpios = apellidos.trim();
    const correoLimpio = correo.trim().toLowerCase();

    if (!nombreLimpio || !apellidosLimpios || !correoLimpio) {
      setError('Nombre, apellidos y correo electrónico son estrictamente obligatorios.');
      return;
    }

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correoLimpio)) {
      setError('Por favor ingresa un correo electrónico válido.');
      return;
    }

    if (!usuario?.id) {
      setError('Debes iniciar sesión con una cuenta de asistente válida para registrar pacientes.');
      return;
    }

    setCargando(true);
    try {
      const res = await fetch('/api/pacientes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: nombreLimpio,
          apellidos: apellidosLimpios,
          correo: correoLimpio,
          creada_por_usuario: usuario.id,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setPacienteCreado(data);
        setNombre('');
        setApellidos('');
        setCorreo('');
      } else {
        setError(
          typeof data.detail === 'string'
            ? data.detail
            : 'No se pudo registrar al paciente. Verifica los datos e intenta nuevamente.'
        );
      }
    } catch (err) {
      console.error('Error al registrar paciente:', err);
      setError('Error de conexión con el servidor. Verifica que el backend esté activo.');
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto flex flex-col gap-5 sm:gap-6">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-xl sm:text-2xl font-bold text-on-surface tracking-tight">
            Registrar Nuevo Paciente
          </h1>
          <p className="text-xs text-on-surface-muted mt-0.5">
            Alta exclusiva de recepción • Las credenciales de acceso se enviarán al correo del paciente.
          </p>
        </div>

        {onVolver && (
          <button
            type="button"
            onClick={onVolver}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-outline-light text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            <span>Volver a Citas</span>
          </button>
        )}
      </div>

      {/* Confirmación de registro exitoso (sin mostrar contraseña en pantalla) */}
      {pacienteCreado && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 sm:p-5 flex flex-col gap-3 shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">check_circle</span>
            </div>
            <div className="min-w-0">
              <h2 className="font-headline font-bold text-sm text-emerald-900">
                Paciente registrado exitosamente
              </h2>
              <p className="text-xs text-emerald-800 mt-0.5">
                Las credenciales de acceso (correo y contraseña generada) fueron enviadas únicamente a{' '}
                <strong>{pacienteCreado.correo}</strong>.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-white/80 border border-emerald-200/70 rounded-lg p-3 text-xs">
            <div>
              <span className="text-[11px] text-slate-500 block">Número de Paciente</span>
              <span className="font-mono font-bold text-primary">{pacienteCreado.num_paciente}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Nombre Completo</span>
              <span className="font-semibold text-on-surface">
                {pacienteCreado.nombre} {pacienteCreado.apellidos}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Estado / Clínico</span>
              <span className="font-semibold text-on-surface">
                {pacienteCreado.estado} • {pacienteCreado.estado_clinico}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Formulario principal */}
      <form
        onSubmit={manejarRegistro}
        className="bg-white border border-outline-light rounded-xl p-4 sm:p-6 shadow-2xs flex flex-col gap-5"
      >
        <div className="border-b border-outline-light pb-3.5">
          <h2 className="font-headline font-bold text-base text-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[20px]">person_add</span>
            <span>Datos del Paciente</span>
          </h2>
          <p className="text-xs text-on-surface-muted mt-0.5">
            Todos los campos marcados con <span className="text-red-600 font-bold">*</span> son obligatorios.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="pac-nombre" className="text-xs font-semibold text-on-surface">
              Nombre(s) <span className="text-red-600">*</span>
            </label>
            <input
              id="pac-nombre"
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. María Fernanda"
              className="w-full px-3.5 py-2.5 sm:py-2 bg-slate-50 border border-outline-light rounded-lg text-sm sm:text-xs text-on-surface focus:bg-white focus:outline-none focus:border-primary transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="pac-apellidos" className="text-xs font-semibold text-on-surface">
              Apellidos <span className="text-red-600">*</span>
            </label>
            <input
              id="pac-apellidos"
              type="text"
              required
              value={apellidos}
              onChange={(e) => setApellidos(e.target.value)}
              placeholder="Ej. López Ramírez"
              className="w-full px-3.5 py-2.5 sm:py-2 bg-slate-50 border border-outline-light rounded-lg text-sm sm:text-xs text-on-surface focus:bg-white focus:outline-none focus:border-primary transition-colors"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="pac-correo" className="text-xs font-semibold text-on-surface">
            Correo Electrónico <span className="text-red-600">*</span>
          </label>
          <input
            id="pac-correo"
            type="email"
            required
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            placeholder="Ej. maria.lopez@correo.com"
            className="w-full px-3.5 py-2.5 sm:py-2 bg-slate-50 border border-outline-light rounded-lg text-sm sm:text-xs text-on-surface focus:bg-white focus:outline-none focus:border-primary transition-colors"
          />
          <span className="text-[11px] text-on-surface-muted">
            El paciente recibirá su número de paciente y su contraseña generada en este correo.
          </span>
        </div>

        {/* Resumen de valores automáticos */}
        <div className="bg-slate-50 border border-outline-light/80 rounded-xl p-3.5 sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
            Configuración automática en base de datos
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="bg-white border border-outline-light/70 rounded-lg p-2.5">
              <span className="text-[10px] text-on-surface-muted block">Rol</span>
              <span className="font-semibold text-on-surface">Paciente</span>
            </div>
            <div className="bg-white border border-outline-light/70 rounded-lg p-2.5">
              <span className="text-[10px] text-on-surface-muted block">Estado</span>
              <span className="font-semibold text-emerald-700">Activo</span>
            </div>
            <div className="bg-white border border-outline-light/70 rounded-lg p-2.5">
              <span className="text-[10px] text-on-surface-muted block">Estado Clínico</span>
              <span className="font-semibold text-teal-700">Estable</span>
            </div>
            <div className="bg-white border border-outline-light/70 rounded-lg p-2.5">
              <span className="text-[10px] text-on-surface-muted block">Número Paciente</span>
              <span className="font-mono font-semibold text-primary">PAC-006+</span>
            </div>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3.5 py-2.5 text-xs font-medium flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-3 border-t border-outline-light">
          {onVolver && (
            <button
              type="button"
              onClick={onVolver}
              disabled={cargando}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-white border border-outline-light text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors"
            >
              Cancelar
            </button>
          )}
          <button
            type="submit"
            disabled={cargando}
            className="w-full sm:w-auto px-5 py-2.5 sm:py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary-hover shadow-xs transition-colors flex items-center justify-center gap-1.5 disabled:bg-slate-400 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]">
              {cargando ? 'hourglass_top' : 'person_add'}
            </span>
            <span>{cargando ? 'Registrando paciente...' : 'Registrar Paciente'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export default RegistrarPaciente;
