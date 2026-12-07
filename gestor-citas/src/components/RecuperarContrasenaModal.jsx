import { useState } from 'react';

const RecuperarContrasenaModal = ({ correoInicial = '', onCerrar, onExito }) => {
  const [paso, setPaso] = useState(1); // 1: solicitar código, 2: validar código y cambiar contraseña
  const [correo, setCorreo] = useState(correoInicial);
  const [codigo, setCodigo] = useState('');
  const [codigoTemporal, setCodigoTemporal] = useState('');
  const [infoEnvio, setInfoEnvio] = useState('');
  const [nuevaContrasena, setNuevaContrasena] = useState('');
  const [confirmarContrasena, setConfirmarContrasena] = useState('');
  const [mostrarNueva, setMostrarNueva] = useState(false);
  const [mostrarConfirmar, setMostrarConfirmar] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  const tieneLongitud = nuevaContrasena.length >= 8;
  const tieneMayusYMinus = /[A-Z]/.test(nuevaContrasena) && /[a-z]/.test(nuevaContrasena);
  const tieneNumYEspecial = /\d/.test(nuevaContrasena) && /[!@#$%^&*]/.test(nuevaContrasena);
  const estructuraValida = tieneLongitud && tieneMayusYMinus && tieneNumYEspecial;

  const manejarSolicitarCodigo = async (e) => {
    e.preventDefault();
    setError('');
    const correoLimpio = correo.trim().toLowerCase();

    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}(\.[a-z]{2,})?$/i.test(correoLimpio)) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }

    setCargando(true);
    try {
      const res = await fetch('/api/usuarios/recuperar-contrasena/solicitar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo: correoLimpio }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(
          typeof data.detail === 'string'
            ? data.detail
            : 'No se pudo procesar tu solicitud de recuperación.'
        );
        return;
      }

      setCorreo(correoLimpio);
      setInfoEnvio(data.mensaje || 'Código de verificación generado.');
      setCodigoTemporal(data.codigo_temporal || '');
      setPaso(2);
    } catch (err) {
      console.error('Error al solicitar recuperación:', err);
      setError('Error de conexión con el servidor. Inténtalo de nuevo.');
    } finally {
      setCargando(false);
    }
  };

  const manejarRestablecer = async (e) => {
    e.preventDefault();
    setError('');

    if (!/^\d{6}$/.test(codigo.trim())) {
      setError('Ingresa el código de verificación de 6 dígitos.');
      return;
    }

    if (!estructuraValida) {
      setError(
        'La nueva contraseña debe tener mínimo 8 caracteres, 1 mayúscula, 1 minúscula, 1 número y 1 carácter especial (!@#$%^&*).'
      );
      return;
    }

    if (nuevaContrasena !== confirmarContrasena) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setCargando(true);
    try {
      const res = await fetch('/api/usuarios/recuperar-contrasena/restablecer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          correo: correo.trim().toLowerCase(),
          codigo: codigo.trim(),
          nueva_contrasena: nuevaContrasena,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(
          typeof data.detail === 'string'
            ? data.detail
            : 'No se pudo restablecer la contraseña. Verifica tu código.'
        );
        return;
      }

      const mensaje =
        data.mensaje || 'Tu contraseña ha sido restablecida exitosamente. Ya puedes iniciar sesión.';
      if (onExito) onExito(mensaje, correo.trim().toLowerCase());
      onCerrar();
    } catch (err) {
      console.error('Error al restablecer contraseña:', err);
      setError('Error de conexión con el servidor. Inténtalo de nuevo.');
    } finally {
      setCargando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={() => !cargando && onCerrar()}
    >
      <div
        className="w-full max-w-md bg-white border border-outline-light rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Encabezado */}
        <div className="px-5 py-4 border-b border-outline-light flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary-light text-primary border border-sage/50 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">key</span>
            </div>
            <div>
              <h2 className="font-headline font-bold text-sm text-on-surface">
                Recuperar Contraseña
              </h2>
              <p className="text-[11px] text-on-surface-muted">
                {paso === 1
                  ? 'Paso 1 de 2 · Verifica tu correo registrado'
                  : 'Paso 2 de 2 · Ingresa tu código y crea una nueva clave'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={cargando}
            onClick={onCerrar}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors flex items-center justify-center"
            aria-label="Cerrar"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {paso === 1 ? (
          <form onSubmit={manejarSolicitarCodigo} className="p-5 flex flex-col gap-4">
            <p className="text-xs text-on-surface-muted leading-relaxed">
              Ingresa el correo electrónico con el que estás registrado en <strong>Clínica DOMA</strong>. Te enviaremos un código de 6 dígitos válido por 10 minutos.
            </p>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="rec-correo" className="text-xs font-semibold text-on-surface">
                Correo electrónico
              </label>
              <input
                id="rec-correo"
                type="email"
                required
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                placeholder="tu.correo@ejemplo.com"
                className="w-full px-3.5 py-2.5 sm:py-2 bg-slate-50 border border-outline-light rounded-lg text-sm sm:text-xs text-on-surface focus:bg-white focus:outline-none focus:border-primary transition-colors"
              />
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
                Cancelar
              </button>
              <button
                type="submit"
                disabled={cargando}
                className="w-full sm:w-auto px-5 py-2.5 sm:py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary-hover shadow-xs transition-colors flex items-center justify-center gap-1.5 disabled:bg-slate-400"
              >
                <span className="material-symbols-outlined text-[16px]">send</span>
                <span>{cargando ? 'Enviando...' : 'Enviar Código'}</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={manejarRestablecer} className="p-5 flex flex-col gap-3.5">
            {infoEnvio && (
              <div className="bg-primary-light border border-sage/60 text-primary rounded-xl px-3.5 py-2.5 text-xs leading-relaxed">
                <p className="font-medium">{infoEnvio}</p>
                {codigoTemporal && (
                  <div className="mt-2 flex items-center justify-between gap-2 bg-white border border-dashed border-primary/50 rounded-lg px-3 py-2">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-on-surface-muted block">
                        Código temporal
                      </span>
                      <strong className="font-mono text-base tracking-[0.25em] text-primary">
                        {codigoTemporal}
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCodigo(codigoTemporal)}
                      className="px-2.5 py-1 bg-primary text-white rounded-md text-[11px] font-semibold hover:bg-primary-hover transition-colors"
                    >
                      Usar código
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="rec-codigo" className="text-xs font-semibold text-on-surface">
                Código de verificación (6 dígitos)
              </label>
              <input
                id="rec-codigo"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Ej. 482910"
                className="w-full px-3.5 py-2 bg-slate-50 border border-outline-light rounded-lg text-sm font-mono tracking-[0.25em] text-on-surface focus:bg-white focus:outline-none focus:border-primary"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="rec-nueva" className="text-xs font-semibold text-on-surface">
                Nueva contraseña
              </label>
              <div className="relative flex items-center">
                <input
                  id="rec-nueva"
                  type={mostrarNueva ? 'text' : 'password'}
                  required
                  value={nuevaContrasena}
                  onChange={(e) => setNuevaContrasena(e.target.value)}
                  placeholder="Crea tu nueva contraseña"
                  className="w-full pl-3.5 pr-10 py-2 bg-slate-50 border border-outline-light rounded-lg text-xs text-on-surface focus:bg-white focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => setMostrarNueva((prev) => !prev)}
                  className="absolute right-2.5 text-slate-400 hover:text-slate-600 flex items-center"
                  title={mostrarNueva ? 'Ocultar' : 'Mostrar'}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {mostrarNueva ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="rec-confirmar" className="text-xs font-semibold text-on-surface">
                Confirmar nueva contraseña
              </label>
              <div className="relative flex items-center">
                <input
                  id="rec-confirmar"
                  type={mostrarConfirmar ? 'text' : 'password'}
                  required
                  value={confirmarContrasena}
                  onChange={(e) => setConfirmarContrasena(e.target.value)}
                  placeholder="Repite tu nueva contraseña"
                  className="w-full pl-3.5 pr-10 py-2 bg-slate-50 border border-outline-light rounded-lg text-xs text-on-surface focus:bg-white focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => setMostrarConfirmar((prev) => !prev)}
                  className="absolute right-2.5 text-slate-400 hover:text-slate-600 flex items-center"
                  title={mostrarConfirmar ? 'Ocultar' : 'Mostrar'}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {mostrarConfirmar ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            <div className="bg-slate-50 border border-outline-light/80 rounded-lg p-2.5">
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
                  <span>Al menos 1 número y 1 símbolo (!@#$%^&*)</span>
                </li>
              </ul>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3.5 py-2.5 text-xs font-medium flex items-start gap-2">
                <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">error</span>
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-outline-light">
              <button
                type="button"
                disabled={cargando}
                onClick={() => {
                  setPaso(1);
                  setError('');
                  setCodigo('');
                }}
                className="text-xs font-semibold text-secondary hover:text-primary text-left"
              >
                ← Cambiar correo
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onCerrar}
                  disabled={cargando}
                  className="px-3.5 py-2 bg-white border border-outline-light text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={cargando}
                  className="px-4 py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary-hover flex items-center gap-1.5 disabled:bg-slate-400"
                >
                  <span className="material-symbols-outlined text-[16px]">check</span>
                  <span>{cargando ? 'Guardando...' : 'Restablecer'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default RecuperarContrasenaModal;
