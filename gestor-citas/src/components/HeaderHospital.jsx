import { useState, useRef, useEffect } from 'react';
import CambiarContrasenaModal from './CambiarContrasenaModal';

const HeaderHospital = ({
  usuario,
  onAbrirMenu,
  onLogout,
  mostrarBuscador = true,
  tituloHeader = 'Clínica DOMA · Panel de Recepción',
  busqueda,
  onBusquedaChange,
  placeholderBusqueda = 'Buscar paciente...'
}) => {
  const [menuPerfilAbierto, setMenuPerfilAbierto] = useState(false);
  const [mostrarCambiarContrasena, setMostrarCambiarContrasena] = useState(false);
  const [avisoPassword, setAvisoPassword] = useState('');
  const menuRef = useRef(null);

  useEffect(() => {
    const manejarClickFuera = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuPerfilAbierto(false);
      }
    };
    document.addEventListener('mousedown', manejarClickFuera);
    return () => document.removeEventListener('mousedown', manejarClickFuera);
  }, []);

  useEffect(() => {
    if (!avisoPassword) return;
    const t = setTimeout(() => setAvisoPassword(''), 4000);
    return () => clearTimeout(t);
  }, [avisoPassword]);

  return (
    <>
      <header className="fixed top-0 left-0 lg:left-56 right-0 h-16 bg-white border-b border-outline-light z-30 px-4 lg:px-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          {onAbrirMenu && (
            <button
              type="button"
              onClick={onAbrirMenu}
              className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 hover:bg-slate-100 flex items-center justify-center shrink-0"
              aria-label="Abrir menú"
            >
              <span className="material-symbols-outlined text-[22px]">menu</span>
            </button>
          )}
          {mostrarBuscador ? (
            <div className="relative flex-1 max-w-xs lg:w-80 lg:max-w-none lg:flex-none">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[18px]">search</span>
              <input
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-outline-light rounded-lg text-xs text-on-surface placeholder:text-outline focus:bg-white focus:outline-none focus:border-primary transition-all"
                placeholder={placeholderBusqueda}
                type="text"
                value={busqueda !== undefined ? busqueda : undefined}
                onChange={onBusquedaChange ? (e) => onBusquedaChange(e.target.value) : undefined}
              />
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-headline font-normal tracking-wide text-sm text-primary truncate">
                {tituloHeader}
              </span>
            </div>
          )}
        </div>

        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuPerfilAbierto((prev) => !prev)}
            className="flex items-center gap-2.5 sm:gap-3 px-2 py-1 rounded-xl hover:bg-surface-subtle transition-colors text-left"
            title="Opciones de cuenta"
          >
            <div className="hidden sm:block text-right">
              <span className="block font-headline font-semibold text-xs text-on-surface capitalize">
                {usuario?.nombre || 'Usuario'}
              </span>
              <span className="block text-[11px] text-on-surface-muted capitalize">
                {usuario?.rol || 'Personal'}
              </span>
            </div>
            <div className="w-8 h-8 rounded-full bg-primary-light text-primary border border-sage/50 flex items-center justify-center font-bold text-xs uppercase shrink-0">
              {usuario?.nombre ? usuario.nombre.charAt(0) : 'U'}
            </div>
            <span className="material-symbols-outlined text-[16px] text-on-surface-muted hidden sm:inline">
              {menuPerfilAbierto ? 'expand_less' : 'expand_more'}
            </span>
          </button>

          {menuPerfilAbierto && (
            <div className="absolute right-0 mt-2 w-52 bg-white border border-outline-light rounded-xl shadow-lg py-1.5 z-50">
              <div className="px-3.5 py-2 border-b border-outline-light/70 sm:hidden">
                <p className="text-xs font-semibold text-on-surface capitalize">{usuario?.nombre || 'Usuario'}</p>
                <p className="text-[11px] text-on-surface-muted capitalize">{usuario?.rol || 'Personal'}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuPerfilAbierto(false);
                  setMostrarCambiarContrasena(true);
                }}
                className="w-full px-3.5 py-2 text-left text-xs font-medium text-on-surface hover:bg-surface-subtle flex items-center gap-2 transition-colors"
              >
                <span className="material-symbols-outlined text-[17px] text-primary">lock_reset</span>
                <span>Cambiar Contraseña</span>
              </button>
              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuPerfilAbierto(false);
                    onLogout();
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors"
                >
                  <span className="material-symbols-outlined text-[17px]">logout</span>
                  <span>Cerrar Sesión</span>
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {avisoPassword && (
        <div className="fixed top-20 right-4 z-50 bg-primary text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-medium flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px]">check_circle</span>
          <span>{avisoPassword}</span>
        </div>
      )}

      {mostrarCambiarContrasena && (
        <CambiarContrasenaModal
          usuario={usuario}
          onCerrar={() => setMostrarCambiarContrasena(false)}
          onExito={(msg) => setAvisoPassword(msg)}
        />
      )}
    </>
  );
};

export default HeaderHospital;
