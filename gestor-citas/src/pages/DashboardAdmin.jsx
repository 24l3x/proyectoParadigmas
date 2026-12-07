import { useState, useEffect, useCallback, useMemo } from 'react';
import SidebarHospital from '../components/SidebarHospital';
import HeaderHospital from '../components/HeaderHospital';

const ROLES_CATALOGO = [
  { valor: 'doctor', etiqueta: 'Médico / Doctor' },
  { valor: 'secretaria', etiqueta: 'Asistente / Secretaria' },
  { valor: 'admin', etiqueta: 'Administrador' },
  { valor: 'enfermera', etiqueta: 'Enfermera' },
  { valor: 'soporte', etiqueta: 'Soporte Técnico' },
  { valor: 'paciente', etiqueta: 'Paciente' },
];

const DashboardAdmin = ({ usuario, onLogout }) => {
  const [pestañaActiva, setPestañaActiva] = useState('usuarios');
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtroRol, setFiltroRol] = useState('todos');

  const [usuarios, setUsuarios] = useState([]);
  const [mensajeExito, setMensajeExito] = useState('');
  const [errorGeneral, setErrorGeneral] = useState('');

  // Modal Crear Usuario (CU 8)
  const [mostrarCrear, setMostrarCrear] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoApellidos, setNuevoApellidos] = useState('');
  const [nuevoCorreo, setNuevoCorreo] = useState('');
  const [nuevoRol, setNuevoRol] = useState('doctor');
  const [nuevoTelefono, setNuevoTelefono] = useState('');
  const [nuevaContrasena, setNuevaContrasena] = useState('');
  const [creando, setCreando] = useState(false);
  const [errorCrear, setErrorCrear] = useState('');
  const [credencialesCreadas, setCredencialesCreadas] = useState(null);

  // Modal Editar Usuario (CU 9)
  const [usuarioEditando, setUsuarioEditando] = useState(null);
  const [editNombre, setEditNombre] = useState('');
  const [editApellidos, setEditApellidos] = useState('');
  const [editRol, setEditRol] = useState('');
  const [editTelefono, setEditTelefono] = useState('');
  const [editEstado, setEditEstado] = useState('Activo');
  const [guardandoEdit, setGuardandoEdit] = useState(false);
  const [errorEdit, setErrorEdit] = useState('');

  const cargarUsuarios = useCallback(async () => {
    setErrorGeneral('');
    try {
      const res = await fetch('/api/admin/usuarios');
      if (!res.ok) {
        throw new Error('No se pudo cargar el catálogo de usuarios.');
      }
      const data = await res.json();
      setUsuarios(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error al cargar usuarios:', err);
      setErrorGeneral(err.message || 'Error de conexión con el servidor.');
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => cargarUsuarios(), 0);
    const intervalo = setInterval(() => cargarUsuarios(), 8000);
    return () => {
      clearTimeout(t);
      clearInterval(intervalo);
    };
  }, [cargarUsuarios]);

  const normalizarRolFiltro = (rol) => {
    const r = (rol || '').trim().toLowerCase();
    if (['doctor', 'medico', 'médico'].includes(r)) return 'doctor';
    if (['secretaria', 'asistente'].includes(r)) return 'secretaria';
    if (['admin', 'administrador'].includes(r)) return 'admin';
    return r;
  };

  const usuariosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return usuarios.filter((u) => {
      if (filtroRol !== 'todos' && normalizarRolFiltro(u.rol) !== filtroRol) {
        return false;
      }
      if (!q) return true;
      const texto = `${u.nombre_completo} ${u.correo || ''} ${u.rol} ${u.num_empleado || ''} ${u.num_paciente || ''}`.toLowerCase();
      return texto.includes(q);
    });
  }, [usuarios, busqueda, filtroRol]);

  const handleCrearUsuario = async (e) => {
    e.preventDefault();
    setErrorCrear('');
    setCreando(true);
    try {
      const res = await fetch('/api/admin/usuarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_usuario_admin: usuario?.id || '00000000-0000-0000-0000-000000000000',
          nombre: nuevoNombre.trim(),
          apellidos: nuevoApellidos.trim(),
          correo: nuevoCorreo.trim().toLowerCase(),
          rol: nuevoRol,
          telefono: nuevoTelefono.trim() || null,
          contrasena: nuevaContrasena.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorCrear(typeof data.detail === 'string' ? data.detail : 'No se pudo crear el usuario.');
        return;
      }
      setCredencialesCreadas(data);
      setNuevoNombre('');
      setNuevoApellidos('');
      setNuevoCorreo('');
      setNuevoTelefono('');
      setNuevaContrasena('');
      setMostrarCrear(false);
      setMensajeExito(`Usuario ${data.nombre_completo} (${data.rol}) creado correctamente.`);
      await cargarUsuarios(true);
    } catch (err) {
      console.error('Error al crear usuario:', err);
      setErrorCrear('Error de conexión con el servidor.');
    } finally {
      setCreando(false);
    }
  };

  const abrirModalEditar = (u) => {
    setUsuarioEditando(u);
    setEditNombre(u.nombre || '');
    setEditApellidos(u.apellidos || '');
    setEditRol((u.rol || '').toLowerCase());
    setEditTelefono(u.telefono || '');
    setEditEstado(u.estado || 'Activo');
    setErrorEdit('');
  };

  const handleGuardarEdicion = async (e) => {
    e.preventDefault();
    if (!usuarioEditando) return;
    setErrorEdit('');
    setGuardandoEdit(true);
    try {
      const res = await fetch(`/api/admin/usuarios/${usuarioEditando.id_usuario}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_usuario_admin: usuario?.id || '00000000-0000-0000-0000-000000000000',
          nombre: editNombre.trim(),
          apellidos: editApellidos.trim(),
          rol: editRol,
          telefono: editTelefono.trim(),
          estado: editEstado,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorEdit(typeof data.detail === 'string' ? data.detail : 'No se pudo actualizar el usuario.');
        return;
      }
      setUsuarioEditando(null);
      setMensajeExito(`Perfil de ${data.nombre_completo} actualizado correctamente.`);
      await cargarUsuarios(true);
    } catch (err) {
      console.error('Error al editar usuario:', err);
      setErrorEdit('Error de conexión con el servidor.');
    } finally {
      setGuardandoEdit(false);
    }
  };

  const handleDesactivarUsuario = async (u) => {
    if (!confirm(`¿Confirmas dar de baja a ${u.nombre_completo} (${u.correo})? Su estado pasará a "Inactivo" y se revocará su acceso al sistema.`)) {
      return;
    }
    setErrorGeneral('');
    try {
      const res = await fetch(`/api/admin/usuarios/${u.id_usuario}/desactivar`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_usuario_admin: usuario?.id || '00000000-0000-0000-0000-000000000000',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorGeneral(typeof data.detail === 'string' ? data.detail : 'No se pudo desactivar el usuario.');
        return;
      }
      setMensajeExito(data.mensaje || `Usuario ${u.nombre_completo} marcado como Inactivo.`);
      await cargarUsuarios(true);
    } catch (err) {
      console.error('Error al desactivar usuario:', err);
      setErrorGeneral('Error de conexión con el servidor.');
    }
  };

  const activosCount = usuarios.filter((u) => (u.estado || '').toLowerCase() === 'activo').length;
  const inactivosCount = usuarios.filter((u) => (u.estado || '').toLowerCase() === 'inactivo').length;

  return (
    <div className="bg-background font-body text-on-surface antialiased text-sm min-h-screen overflow-x-hidden">
      <SidebarHospital
        pestañaActiva={pestañaActiva}
        setPestañaActiva={setPestañaActiva}
        onLogout={onLogout}
        menuAbierto={menuAbierto}
        onCerrarMenu={() => setMenuAbierto(false)}
        mostrarAdminUsuarios={true}
      />

      <div className="lg:pl-56 min-w-0">
        <HeaderHospital
          usuario={usuario}
          onAbrirMenu={() => setMenuAbierto(true)}
          onLogout={onLogout}
          busqueda={busqueda}
          onBusquedaChange={setBusqueda}
          placeholderBusqueda="Buscar usuario por nombre, correo, rol o ID..."
        />

        <main className="w-full pt-20 px-4 pb-8 lg:pt-24 lg:px-8 max-w-6xl mx-auto flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="font-headline text-xl sm:text-2xl text-primary tracking-wide">
                Gestión de Usuarios · Clínica DOMA
              </h1>
              <p className="text-xs text-on-surface-muted mt-0.5">
                Alta de personal, edición de perfiles/roles y revocación de accesos (Casos de uso 8, 9 y 10).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setErrorCrear('');
                  setMostrarCrear(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary-hover shadow-xs transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">person_add</span>
                <span>Crear Usuario</span>
              </button>
            </div>
          </div>

          {mensajeExito && (
            <div className="bg-primary-light border border-sage text-primary rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]">check_circle</span>
                <span>{mensajeExito}</span>
              </div>
              <button type="button" onClick={() => setMensajeExito('')} className="p-0.5 hover:bg-white/60 rounded">
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
          )}

          {credencialesCreadas && (
            <div className="bg-sand-light border border-sand rounded-xl p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-bold text-on-surface">
                  Credenciales generadas para {credencialesCreadas.nombre_completo}
                </p>
                <p className="text-secondary mt-0.5">
                  Correo: <strong>{credencialesCreadas.correo}</strong> · Contraseña temporal:{' '}
                  <strong className="font-mono text-primary">{credencialesCreadas.contrasena_generada}</strong>
                  {credencialesCreadas.num_empleado ? ` · ID: ${credencialesCreadas.num_empleado}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCredencialesCreadas(null)}
                className="self-start sm:self-auto px-3 py-1 bg-white border border-sand rounded-lg text-xs font-semibold text-sand-dark"
              >
                Entendido
              </button>
            </div>
          )}

          {errorGeneral && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs font-medium">
              {errorGeneral}
            </div>
          )}

          {/* KPIs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-outline-light rounded-xl p-4 flex items-center justify-between shadow-2xs">
              <div>
                <span className="text-xs font-medium text-on-surface-muted">Total Usuarios</span>
                <p className="font-headline text-2xl text-on-surface mt-1">{usuarios.length}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-primary-light text-primary flex items-center justify-center">
                <span className="material-symbols-outlined">group</span>
              </div>
            </div>
            <div className="bg-white border border-outline-light rounded-xl p-4 flex items-center justify-between shadow-2xs">
              <div>
                <span className="text-xs font-medium text-on-surface-muted">Activos</span>
                <p className="font-headline text-2xl text-primary mt-1">{activosCount}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-sage-light text-sage-dark flex items-center justify-center">
                <span className="material-symbols-outlined">verified_user</span>
              </div>
            </div>
            <div className="bg-white border border-outline-light rounded-xl p-4 flex items-center justify-between shadow-2xs">
              <div>
                <span className="text-xs font-medium text-on-surface-muted">Inactivos (Baja)</span>
                <p className="font-headline text-2xl text-secondary mt-1">{inactivosCount}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-secondary-light text-secondary flex items-center justify-center">
                <span className="material-symbols-outlined">person_off</span>
              </div>
            </div>
          </div>

          {/* Filtros de rol */}
          <div className="flex flex-wrap items-center gap-2">
            {['todos', 'doctor', 'secretaria', 'admin', 'enfermera', 'soporte', 'paciente'].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setFiltroRol(r)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors border ${
                  filtroRol === r
                    ? 'bg-primary text-white border-primary'
                    : 'bg-white text-secondary border-outline-light hover:bg-primary-light/60'
                }`}
              >
                {r === 'todos' ? 'Todos los roles' : r}
              </button>
            ))}
          </div>

          {/* Tabla de usuarios */}
          <div className="bg-white border border-outline-light rounded-xl overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-light bg-background text-[11px] font-semibold text-secondary uppercase">
                    <th className="py-3 px-4">Usuario</th>
                    <th className="py-3 px-4">Rol / ID</th>
                    <th className="py-3 px-4">Contacto</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-light text-xs">
                  {usuariosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="py-8 text-center text-on-surface-muted">
                        No se encontraron usuarios con los filtros actuales.
                      </td>
                    </tr>
                  ) : (
                    usuariosFiltrados.map((u) => {
                      const inactivo = (u.estado || '').toLowerCase() === 'inactivo';
                      return (
                        <tr key={u.id_usuario} className="hover:bg-background/60">
                          <td className="py-3 px-4">
                            <span className="font-semibold text-on-surface block">{u.nombre_completo}</span>
                            <span className="text-[11px] text-on-surface-muted">{u.correo || 'Sin correo'}</span>
                          </td>
                          <td className="py-3 px-4">
                            <span className="capitalize font-semibold text-primary block">{u.rol}</span>
                            <span className="text-[11px] font-mono text-secondary">
                              {u.num_empleado || u.num_paciente || '—'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-secondary">
                            {u.telefono || 'No registrado'}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                inactivo
                                  ? 'bg-red-50 text-red-700 border-red-200'
                                  : (u.estado || '').toLowerCase() === 'activo'
                                  ? 'bg-primary-light text-primary border-sage'
                                  : 'bg-sand-light text-sand-dark border-sand'
                              }`}
                            >
                              {u.estado}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => abrirModalEditar(u)}
                                className="px-2.5 py-1 bg-sand-light border border-sand text-sand-dark rounded-lg text-[11px] font-semibold hover:bg-sand/20"
                              >
                                Editar perfil
                              </button>
                              <button
                                type="button"
                                disabled={inactivo || u.id_usuario === usuario?.id}
                                onClick={() => handleDesactivarUsuario(u)}
                                className="px-2.5 py-1 bg-red-50 border border-red-200 text-red-700 rounded-lg text-[11px] font-semibold hover:bg-red-100 disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                Eliminar
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>

      {/* Modal Crear Usuario */}
      {mostrarCrear && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !creando && setMostrarCrear(false)}
        >
          <div
            className="w-full max-w-md bg-white border border-outline-light rounded-2xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-primary text-white flex items-center justify-between">
              <h2 className="font-headline text-base">Crear Usuario Nuevo</h2>
              <button type="button" onClick={() => setMostrarCrear(false)} className="text-white/80 hover:text-white">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleCrearUsuario} className="p-5 flex flex-col gap-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Nombre *</label>
                  <input type="text" required value={nuevoNombre} onChange={(e) => setNuevoNombre(e.target.value)} className="w-full px-3 py-2 bg-background border border-outline-light rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Apellidos *</label>
                  <input type="text" required value={nuevoApellidos} onChange={(e) => setNuevoApellidos(e.target.value)} className="w-full px-3 py-2 bg-background border border-outline-light rounded-lg" />
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Correo electrónico *</label>
                <input type="email" required value={nuevoCorreo} onChange={(e) => setNuevoCorreo(e.target.value)} placeholder="nombre@clinicadoma.com" className="w-full px-3 py-2 bg-background border border-outline-light rounded-lg" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Rol *</label>
                  <select value={nuevoRol} onChange={(e) => setNuevoRol(e.target.value)} className="w-full px-3 py-2 bg-background border border-outline-light rounded-lg">
                    {ROLES_CATALOGO.map((r) => (
                      <option key={r.valor} value={r.valor}>{r.etiqueta}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Teléfono</label>
                  <input type="text" value={nuevoTelefono} onChange={(e) => setNuevoTelefono(e.target.value)} placeholder="55 1234 5678" className="w-full px-3 py-2 bg-background border border-outline-light rounded-lg" />
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Contraseña (opcional: si se deja vacía se genera automáticamente)</label>
                <input type="text" value={nuevaContrasena} onChange={(e) => setNuevaContrasena(e.target.value)} placeholder="Mín. 8 chars, Mayús, Minús, Número y !@#$%^&*" className="w-full px-3 py-2 bg-background border border-outline-light rounded-lg" />
              </div>
              {errorCrear && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2">{errorCrear}</div>}
              <div className="flex justify-end gap-2 pt-2 border-t border-outline-light">
                <button type="button" onClick={() => setMostrarCrear(false)} className="px-4 py-2 bg-white border border-outline-light rounded-lg font-semibold text-secondary">Cancelar</button>
                <button type="submit" disabled={creando} className="px-4 py-2 bg-primary text-white rounded-lg font-semibold hover:bg-primary-hover disabled:bg-sage">
                  {creando ? 'Guardando...' : 'Guardar Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Editar Perfil */}
      {usuarioEditando && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !guardandoEdit && setUsuarioEditando(null)}
        >
          <div
            className="w-full max-w-md bg-white border border-outline-light rounded-2xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-primary text-white flex items-center justify-between">
              <h2 className="font-headline text-base">Editar Perfil de Usuario</h2>
              <button type="button" onClick={() => setUsuarioEditando(null)} className="text-white/80 hover:text-white">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleGuardarEdicion} className="p-5 flex flex-col gap-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Nombre *</label>
                  <input type="text" required value={editNombre} onChange={(e) => setEditNombre(e.target.value)} className="w-full px-3 py-2 bg-background border border-outline-light rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Apellidos *</label>
                  <input type="text" required value={editApellidos} onChange={(e) => setEditApellidos(e.target.value)} className="w-full px-3 py-2 bg-background border border-outline-light rounded-lg" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Rol</label>
                  <select value={editRol} onChange={(e) => setEditRol(e.target.value)} className="w-full px-3 py-2 bg-background border border-outline-light rounded-lg">
                    {ROLES_CATALOGO.map((r) => (
                      <option key={r.valor} value={r.valor}>{r.etiqueta}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Estado</label>
                  <select value={editEstado} onChange={(e) => setEditEstado(e.target.value)} className="w-full px-3 py-2 bg-background border border-outline-light rounded-lg">
                    <option value="Activo">Activo</option>
                    <option value="Inactivo">Inactivo</option>
                    <option value="Dado de alta">Dado de alta</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Teléfono</label>
                <input type="text" value={editTelefono} onChange={(e) => setEditTelefono(e.target.value)} className="w-full px-3 py-2 bg-background border border-outline-light rounded-lg" />
              </div>
              {errorEdit && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2">{errorEdit}</div>}
              <div className="flex justify-end gap-2 pt-2 border-t border-outline-light">
                <button type="button" onClick={() => setUsuarioEditando(null)} className="px-4 py-2 bg-white border border-outline-light rounded-lg font-semibold text-secondary">Cancelar</button>
                <button type="submit" disabled={guardandoEdit} className="px-4 py-2 bg-primary text-white rounded-lg font-semibold hover:bg-primary-hover disabled:bg-sage">
                  {guardandoEdit ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DashboardAdmin;
