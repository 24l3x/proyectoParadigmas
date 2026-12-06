import LogoDoma from './LogoDoma';

const SidebarHospital = ({
  pestañaActiva,
  setPestañaActiva,
  onLogout,
  menuAbierto = false,
  onCerrarMenu,
  mostrarBuscadorPacientes = false,
  mostrarRegistroPaciente = false,
  mostrarRecetas = false,
  mostrarAdminUsuarios = false,
  etiquetaCitas = 'Citas del Día',
}) => {
  const seleccionarPestaña = (pestaña) => {
    setPestañaActiva(pestaña);
    if (onCerrarMenu) onCerrarMenu();
  };

  return (
    <>
      {menuAbierto && (
        <div
          className="fixed inset-0 bg-slate-900/40 z-40 lg:hidden backdrop-blur-[1px]"
          onClick={onCerrarMenu}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed left-0 top-0 h-full w-64 lg:w-56 bg-white border-r border-outline-light z-50 lg:z-40 flex flex-col justify-between transition-transform duration-200 ease-in-out ${
          menuAbierto ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-16 px-4 lg:px-5 flex items-center justify-between border-b border-outline-light/80">
            <LogoDoma tamano="sm" mostrarSubtitulo={true} />
            {onCerrarMenu && (
              <button
                type="button"
                onClick={onCerrarMenu}
                className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center"
                aria-label="Cerrar menú"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            )}
          </div>
          <div className="p-3">
            <nav className="flex flex-col gap-1">
              {mostrarAdminUsuarios ? (
                <button
                  type="button"
                  onClick={() => seleccionarPestaña('usuarios')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                    pestañaActiva === 'usuarios'
                      ? 'bg-primary-light text-primary font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle font-medium'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]">manage_accounts</span>
                  <span className="text-[13px]">Gestión de Usuarios</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => seleccionarPestaña('citas')}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                      pestañaActiva === 'citas'
                        ? 'bg-primary-light text-primary font-semibold'
                        : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle font-medium'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">today</span>
                    <span className="text-[13px]">{etiquetaCitas}</span>
                  </button>
                  {mostrarBuscadorPacientes && (
                    <button
                      type="button"
                      onClick={() => seleccionarPestaña('buscar-pacientes')}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                        pestañaActiva === 'buscar-pacientes'
                          ? 'bg-primary-light text-primary font-semibold'
                          : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle font-medium'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">person_search</span>
                      <span className="text-[13px]">Buscar Pacientes</span>
                    </button>
                  )}
                  {mostrarRecetas && (
                    <button
                      type="button"
                      onClick={() => seleccionarPestaña('recetas')}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                        pestañaActiva === 'recetas'
                          ? 'bg-primary-light text-primary font-semibold'
                          : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle font-medium'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">prescriptions</span>
                      <span className="text-[13px]">Historial de Recetas</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => seleccionarPestaña('calendario')}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                      pestañaActiva === 'calendario'
                        ? 'bg-primary-light text-primary font-semibold'
                        : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle font-medium'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">calendar_month</span>
                    <span className="text-[13px]">Calendario Semanal</span>
                  </button>
                  {mostrarRegistroPaciente && (
                    <button
                      type="button"
                      onClick={() => seleccionarPestaña('registrar-paciente')}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                        pestañaActiva === 'registrar-paciente'
                          ? 'bg-primary-light text-primary font-semibold'
                          : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle font-medium'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">person_add</span>
                      <span className="text-[13px]">Registrar Paciente</span>
                    </button>
                  )}
                </>
              )}
            </nav>
          </div>
        </div>
        {onLogout && (
          <div className="p-3 border-t border-outline-light/70">
            <button
              type="button"
              onClick={() => {
                if (onCerrarMenu) onCerrarMenu();
                onLogout();
              }}
              className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">logout</span>
              <span>Cerrar Sesión</span>
            </button>
          </div>
        )}
      </aside>
    </>
  );
};

export default SidebarHospital;