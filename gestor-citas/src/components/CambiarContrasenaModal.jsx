import { useState } from 'react';

const CambiarContrasenaModal = ({ usuario, onCerrar, onExito }) => {
  const [contrasenaActual, setContrasenaActual] = useState('');
  const [nuevaContrasena, setNuevaContrasena] = useState('');
  const [mostrarActual, setMostrarActual] = useState(false);
  const [mostrarNueva, setMostrarNueva] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  const tieneLongitud = nuevaContrasena.length >= 8;
  const tieneMayusYMinus = /[A-Z]/.test(nuevaContrasena) && /[a-z]/.test(nuevaContrasena);
  const tieneNumYEspecial = /\d/.test(nuevaContrasena) && /[!@#$%^&*]/.test(nuevaContrasena);
  const estructuraValida = tieneLongitud && tieneMayusYMinus && tieneNumYEspecial;

  const manejarConfirmar = async (e) => {
    e.preventDefault();
    setError('');

    if (!contrasenaActual) {
      setError('Por favor ingresa tu contraseña actual.');
      return;
    }

    if (!estructuraValida) {
      setError(
        'La nueva contraseña no cumple con la estructura solicitada: mínimo 8 caracteres, al menos 1 mayúscula y 1 minúscula, y al menos 1 número y 1 carácter especial (!@#$%^&*).'
      );
      return;
    }

    if (nuevaContrasena === contrasenaActual) {
      setError('La nueva contraseña debe ser diferente a tu contraseña actual.');
      return;
    }

    if (!usuario?.id) {
      setError('No se pudo identificar tu sesión. Vuelve a iniciar sesión e intenta de nuevo.');
      return;
    }

    setCargando(true);
    try {
      const res = await fetch('/api/usuarios/cambiar-contrasena', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_usuario: usuario.id,
          contrasena_actual: contrasenaActual,
          nueva_contrasena: nuevaContrasena,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        const mensaje = data.mensaje || 'Tu contraseña ha sido actualizada exitosamente.';
        if (onExito) onExito(mensaje);
        onCerrar();
      } else {
        setError(
          typeof data.detail === 'string'
            ? data.detail
            : 'No se pudo actualizar la contraseña. Verifica tu contraseña actual.'
        );
      }
    } catch (err) {
      console.error('Error al cambiar contraseña:', err);
      setError('Error de conexión con el servidor. Inténtalo de nuevo.');
    } finally {
      setCargando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onCerrar}
    >
      <div
        className="w-full max-w-md bg-white border border-outline-light rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Encabezado */}
        <div className="px-5 py-4 border-b border-outline-light flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-primary border border-teal-200 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">lock_reset</span>
            </div>
            <div>
              <h2 className="font-headline font-bold text-sm text-on-surface">Cambiar Contraseña</h2>
              <p className="text-[11px] text-on-surface-muted">Personaliza la clave de acceso de tu cuenta</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors flex items-center justify-center"
            aria-label="Cerrar"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={manejarConfirmar} className="p-5 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="pass-actual" className="text-xs font-semibold text-on-surface">
              Contraseña actual
            </label>
            <div className="relative flex items-center">
              <input
                id="pass-actual"
                type={mostrarActual ? 'text' : 'password'}
                required
                value={contrasenaActual}
                onChange={(e) => setContrasenaActual(e.target.value)}
                placeholder="Ingresa tu contraseña actual"
                className="w-full pl-3.5 pr-10 py-2.5 sm:py-2 bg-slate-50 border border-outline-light rounded-lg text-sm sm:text-xs text-on-surface focus:bg-white focus:outline-none focus:border-primary transition-colors"
              />
              <button
                type="button"
                onClick={() => setMostrarActual((prev) => !prev)}
                className="absolute right-2.5 text-slate-400 hover:text-slate-600 flex items-center justify-center"
                title={mostrarActual ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {mostrarActual ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="pass-nueva" className="text-xs font-semibold text-on-surface">
              Nueva contraseña
            </label>
            <div className="relative flex items-center">
              <input
                id="pass-nueva"
                type={mostrarNueva ? 'text' : 'password'}
                required
                value={nuevaContrasena}
                onChange={(e) => setNuevaContrasena(e.target.value)}
                placeholder="Crea tu nueva contraseña"
                className="w-full pl-3.5 pr-10 py-2.5 sm:py-2 bg-slate-50 border border-outline-light rounded-lg text-sm sm:text-xs text-on-surface focus:bg-white focus:outline-none focus:border-primary transition-colors"
              />
              <button
                type="button"
                onClick={() => setMostrarNueva((prev) => !prev)}
                className="absolute right-2.5 text-slate-400 hover:text-slate-600 flex items-center justify-center"
                title={mostrarNueva ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {mostrarNueva ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>

            {/* Cartel de requisitos de contraseña */}
            <div className="mt-1.5 bg-slate-50 border border-outline-light/80 rounded-lg p-3">
              <p className="text-[11px] font-semibold text-slate-600 mb-1.5">
                La nueva contraseña debe incluir:
              </p>
              <ul className="flex flex-col gap-1 text-[11px]">
                <li className={`flex items-center gap-1.5 ${tieneLongitud ? 'text-emerald-700 font-medium' : 'text-on-surface-muted'}`}>
                  <span className="material-symbols-outlined text-[14px]">
                    {tieneLongitud ? 'check_circle' : 'radio_button_unchecked'}
                  </span>
                  <span>Mínimo 8 caracteres</span>
                </li>
                <li className={`flex items-center gap-1.5 ${tieneMayusYMinus ? 'text-emerald-700 font-medium' : 'text-on-surface-muted'}`}>
                  <span className="material-symbols-outlined text-[14px]">
                    {tieneMayusYMinus ? 'check_circle' : 'radio_button_unchecked'}
                  </span>
                  <span>Al menos 1 mayúscula y 1 minúscula</span>
                </li>
                <li className={`flex items-center gap-1.5 ${tieneNumYEspecial ? 'text-emerald-700 font-medium' : 'text-on-surface-muted'}`}>
                  <span className="material-symbols-outlined text-[14px]">
                    {tieneNumYEspecial ? 'check_circle' : 'radio_button_unchecked'}
                  </span>
                  <span>Al menos 1 número y 1 carácter especial (!@#$%^&*)</span>
                </li>
              </ul>
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3.5 py-2.5 text-xs font-medium flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">error</span>
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-outline-light">
            <button
              type="button"
              onClick={onCerrar}
              disabled={cargando}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-white border border-outline-light text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors"
            >
              Cerrar
            </button>
            <button
              type="submit"
              disabled={cargando}
              className="w-full sm:w-auto px-5 py-2.5 sm:py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary-hover shadow-xs transition-colors flex items-center justify-center gap-1.5 disabled:bg-slate-400 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-[16px]">check</span>
              <span>{cargando ? 'Guardando...' : 'Confirmar'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CambiarContrasenaModal;
