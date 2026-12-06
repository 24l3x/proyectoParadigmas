<<<<<<< Updated upstream
const HeaderHospital = ({ usuario, onAbrirMenu, mostrarBuscador = true }) => {
=======
import React from 'react';

const HeaderHospital = ({ usuario, onAbrirMenu, busqueda, onBusquedaChange, placeholderBusqueda = 'Buscar paciente...' }) => {
>>>>>>> Stashed changes
  return (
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
<<<<<<< Updated upstream
        {mostrarBuscador ? (
          <div className="relative flex-1 max-w-xs lg:w-80 lg:max-w-none lg:flex-none">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[18px]">search</span>
            <input 
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-outline-light rounded-lg text-xs text-on-surface placeholder:text-outline focus:bg-white focus:outline-none focus:border-primary transition-all" 
              placeholder="Buscar paciente..." 
              type="text" 
            />
          </div>
        ) : (
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-headline font-semibold text-sm text-on-surface truncate">
              Panel de Recepción
            </span>
          </div>
        )}
=======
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
>>>>>>> Stashed changes
      </div>
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        <div className="hidden sm:block text-right">
          <span className="block font-headline font-semibold text-xs text-on-surface capitalize">{usuario?.nombre || 'Sarah Jenkins'}</span>
          <span className="block text-[11px] text-on-surface-muted capitalize">{usuario?.rol || 'Recepción'}</span>
        </div>
        <div className="w-8 h-8 rounded-full bg-teal-100 text-teal-800 flex items-center justify-center font-bold text-xs uppercase shrink-0">
          {usuario?.nombre ? usuario.nombre.charAt(0) : 'SJ'}
        </div>
      </div>
    </header>
  );
};

export default HeaderHospital;