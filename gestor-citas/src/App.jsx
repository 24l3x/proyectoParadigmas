import { useState, useEffect, useRef, useCallback } from 'react';
import Login from './pages/Login';
import DashboardSecretaria from './pages/DashboardSecretaria';
import PortalPaciente from './pages/PortalPaciente';
import DashboardDoctor from './pages/DashboardDoctor';
import DashboardAdmin from './pages/DashboardAdmin';

const SESSION_KEY = 'carepoint_sesion';
const TIEMPO_INACTIVIDAD_MS = 15 * 60 * 1000; // 15 minutos sin uso

const leerSesionGuardada = () => {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const sesion = JSON.parse(raw);
    if (!sesion?.usuario) return null;

    if (sesion.ultimaActividad && Date.now() - sesion.ultimaActividad >= TIEMPO_INACTIVIDAD_MS) {
      sessionStorage.removeItem(SESSION_KEY);
      return { expirada: true };
    }

    return sesion;
  } catch {
    sessionStorage.removeItem(SESSION_KEY);
    return null;
  }
};

function App() {
  const [sesionInicial] = useState(() => leerSesionGuardada());
  const [usuarioActual, setUsuarioActual] = useState(() => sesionInicial?.usuario || null);
  const [vistaActual, setVistaActual] = useState(() => sesionInicial?.vista || 'login');
  const [avisoSesion, setAvisoSesion] = useState(() =>
    sesionInicial?.expirada ? 'Tu sesión se cerró automáticamente por inactividad.' : ''
  );

  const ultimaActividadRef = useRef(0);
  const ultimoGuardadoRef = useRef(0);

  const cerrarSesion = useCallback((motivo = '') => {
    sessionStorage.removeItem(SESSION_KEY);
    setUsuarioActual(null);
    setVistaActual('login');
    setAvisoSesion(motivo);
  }, []);

  const handleLogout = useCallback(() => {
    cerrarSesion('');
  }, [cerrarSesion]);

  const handleLoginSuccess = (usuario) => {
    const rolSeguro = usuario.rol ? String(usuario.rol).toLowerCase().trim() : 'login';
    const ahora = Date.now();
    ultimaActividadRef.current = ahora;
    ultimoGuardadoRef.current = ahora;
    setAvisoSesion('');
    setUsuarioActual(usuario);
    setVistaActual(rolSeguro);
    try {
      sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ usuario, vista: rolSeguro, ultimaActividad: ahora })
      );
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
  };

  // Mantener sincronizada la vista y el usuario en sessionStorage (se limpia al cerrar la pestaña/ventana)
  useEffect(() => {
    if (!usuarioActual) return;
    try {
      const ahora = Date.now();
      if (!ultimaActividadRef.current) {
        ultimaActividadRef.current = ahora;
      }
      sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify({
          usuario: usuarioActual,
          vista: vistaActual,
          ultimaActividad: ultimaActividadRef.current,
        })
      );
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
  }, [usuarioActual, vistaActual]);

  // Cierre automático por inactividad
  useEffect(() => {
    if (!usuarioActual) return;

    if (!ultimaActividadRef.current) {
      ultimaActividadRef.current = Date.now();
    }

    const registrarActividad = () => {
      const ahora = Date.now();
      ultimaActividadRef.current = ahora;

      // Actualizamos sessionStorage como máximo cada 5s para evitar escrituras excesivas
      if (ahora - ultimoGuardadoRef.current >= 5000) {
        ultimoGuardadoRef.current = ahora;
        try {
          const raw = sessionStorage.getItem(SESSION_KEY);
          if (raw) {
            const sesion = JSON.parse(raw);
            sesion.ultimaActividad = ahora;
            sessionStorage.setItem(SESSION_KEY, JSON.stringify(sesion));
          }
        } catch {
          // Ignorar errores de almacenamiento
        }
      }
    };

    const verificarInactividad = () => {
      if (Date.now() - ultimaActividadRef.current >= TIEMPO_INACTIVIDAD_MS) {
        cerrarSesion('Tu sesión se cerró automáticamente por inactividad.');
      }
    };

    const manejarVisibilidad = () => {
      if (document.visibilityState === 'visible') {
        verificarInactividad();
      }
    };

    const eventos = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
    eventos.forEach((ev) => window.addEventListener(ev, registrarActividad, { passive: true }));
    document.addEventListener('visibilitychange', manejarVisibilidad);
    const intervalo = setInterval(verificarInactividad, 15000);

    return () => {
      eventos.forEach((ev) => window.removeEventListener(ev, registrarActividad));
      document.removeEventListener('visibilitychange', manejarVisibilidad);
      clearInterval(intervalo);
    };
  }, [usuarioActual, cerrarSesion]);

  /* ==================== INICIO FUNCIÓN VISTA DEMO ====================
  const setDemoUser = (rol) => {
    if (rol === 'login') handleLogout();
    else if (rol === 'secretaria') { setUsuarioActual({ nombre: 'Sarah Jenkins', rol: 'secretaria' }); setVistaActual('secretaria'); }
    else if (rol === 'doctor') { setUsuarioActual({ nombre: 'Dr. Ruiz', rol: 'doctor' }); setVistaActual('doctor'); }
    else if (rol === 'paciente') { setUsuarioActual({ nombre: 'Elena Rostova', rol: 'paciente' }); setVistaActual('paciente'); }
  };
  ===================== FIN FUNCIÓN VISTA DEMO ===================== */

  return (
    <div>
      {(!usuarioActual || vistaActual === 'login') && (
        <Login onLoginSuccess={handleLoginSuccess} avisoSesion={avisoSesion} />
      )}
      
      {usuarioActual && vistaActual === 'secretaria' && (
        <DashboardSecretaria usuario={usuarioActual} onCambiarVista={setVistaActual} onLogout={handleLogout} />
      )}

      {usuarioActual && vistaActual === 'doctor' && (
        <DashboardDoctor usuario={usuarioActual} onLogout={handleLogout} />
      )}

      {usuarioActual && vistaActual === 'admin' && (
        <DashboardAdmin usuario={usuarioActual} onLogout={handleLogout} />
      )}
      
      {/* Vista de "Mis Citas" del Paciente (El Dashboard principal) */}
      {usuarioActual && vistaActual === 'paciente' && (
        <PortalPaciente 
          usuario={usuarioActual}
          rol="paciente" 
          onCambiarVista={setVistaActual}
          onLogout={handleLogout}
          mostrarSoloAgendar={false} // Nueva prop
        />
      )}

      {/* Vistas Temporales para "Agendar Nueva Cita" (Tanto Paciente como Secretaria) */}
      {usuarioActual && (vistaActual === 'nueva-cita-secretaria' || vistaActual === 'nueva-cita-paciente') && (
        <PortalPaciente 
          usuario={usuarioActual}
          rol={vistaActual === 'nueva-cita-secretaria' ? 'secretaria' : 'paciente'} 
          onCambiarVista={setVistaActual}
          onLogout={handleLogout}
          mostrarSoloAgendar={true} // Nueva prop
        />
      )}

      {/* ==================== INICIO VISTA DEMO ==================== */}
      {/*
      <div className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:bottom-4 z-50 bg-slate-900/95 backdrop-blur-sm text-white p-1.5 rounded-xl shadow-lg flex items-center justify-between sm:justify-start gap-1 text-xs">
        <span className="hidden sm:inline px-2 text-slate-400 font-medium">Vista Demo:</span>
        <button onClick={() => setDemoUser('login')} className={`flex-1 sm:flex-none px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-lg font-medium transition-colors text-center ${!usuarioActual ? 'bg-primary text-white' : 'hover:bg-slate-800 text-slate-300'}`}>Login</button>
        <button onClick={() => setDemoUser('secretaria')} className={`flex-1 sm:flex-none px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-lg font-medium transition-colors text-center ${vistaActual === 'secretaria' || vistaActual === 'nueva-cita-secretaria' ? 'bg-primary text-white' : 'hover:bg-slate-800 text-slate-300'}`}>Secretaria</button>
        <button onClick={() => setDemoUser('doctor')} className={`flex-1 sm:flex-none px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-lg font-medium transition-colors text-center ${vistaActual === 'doctor' ? 'bg-primary text-white' : 'hover:bg-slate-800 text-slate-300'}`}>Doctor</button>
        <button onClick={() => setDemoUser('paciente')} className={`flex-1 sm:flex-none px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-lg font-medium transition-colors text-center ${vistaActual === 'paciente' || vistaActual === 'nueva-cita-paciente' ? 'bg-primary text-white' : 'hover:bg-slate-800 text-slate-300'}`}>Paciente</button>
      </div>
      */}
      {/* ===================== FIN VISTA DEMO ===================== */}
    </div>
  );
}

export default App;