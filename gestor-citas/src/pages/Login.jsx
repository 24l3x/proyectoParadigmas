import { useState } from 'react';
import './Login.css';
import LogoDoma from '../components/LogoDoma';
import RecuperarContrasenaModal from '../components/RecuperarContrasenaModal';

const REMEMBER_KEY = 'doma_correo_recordado';

const leerCorreoRecordado = () => {
  try {
    return localStorage.getItem(REMEMBER_KEY) || '';
  } catch {
    return '';
  }
};

const tieneLongitud = (contrasena) => contrasena.length >= 8;
const tieneNumero = (contrasena) => /\d/.test(contrasena);
const tieneMayuscula = (contrasena) => /[A-Z]/.test(contrasena);
const tieneMinuscula = (contrasena) => /[a-z]/.test(contrasena);
const tieneEspecial = (contrasena) => /[!@#$%^&*]/.test(contrasena);
const tienearroba = (usuario) => /@/.test(usuario);
const tieneDominio = (usuario) => /\.[a-z]{2,}$/i.test((usuario || '').trim());

const reglasUsuario = [tienearroba, tieneDominio];
const reglasSeguridad = [tieneLongitud, tieneNumero, tieneMayuscula, tieneMinuscula, tieneEspecial];

const evaluarContrasena = (contrasena, listaDeReglas) => listaDeReglas.every(regla => regla(contrasena));
const evaluarCorreo = (usuario, reglasUsuario) => reglasUsuario.every(regla => regla(usuario));

const Login = ({ onLoginSuccess, avisoSesion = '' }) => {
  const [usuario, setUsuario] = useState(() => leerCorreoRecordado());
  const [contrasena, setContrasena] = useState("");
  const [recordarme, setRecordarme] = useState(() => Boolean(leerCorreoRecordado()));
  const [mensajeError, setMensajeError] = useState("");
  const [mensajeExito, setMensajeExito] = useState("");
  const [cargando, setCargando] = useState(false);
  const [mostrarRecuperar, setMostrarRecuperar] = useState(false);
  
  // Nuevo estado para alternar la visibilidad de la contraseña
  const [mostrarContrasena, setMostrarContrasena] = useState(false);

  const manejarIngreso = async (e) => {
    e.preventDefault();
    setMensajeExito("");
    const accesoContransena = evaluarContrasena(contrasena, reglasSeguridad);
    const accesoCorreo = evaluarCorreo(usuario, reglasUsuario);

    if (accesoContransena && accesoCorreo) {
      setCargando(true);
      setMensajeError("");
      
      try {
        const response = await fetch('/api/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ 
            correo: usuario.trim(), 
            contrasena: contrasena 
          }),
        });

        if (response.ok) {
          try {
            if (recordarme) {
              localStorage.setItem(REMEMBER_KEY, usuario.trim());
            } else {
              localStorage.removeItem(REMEMBER_KEY);
            }
          } catch {
            // Ignorar si localStorage no está disponible
          }
          const data = await response.json();
          onLoginSuccess({
            nombre: data.nombre,
            apellidos: data.apellidos,
            rol: data.rol,
            id: data.id_usuario,
            num_paciente: data.num_paciente,
            num_empleado: data.num_empleado
          });
        } else {
          const errorData = await response.json();
          if (typeof errorData.detail === 'string') {
            setMensajeError(errorData.detail);
          } else {
            setMensajeError("Error de validación con el servidor (Revisa F12).");
            console.error("Detalle del error:", errorData.detail);
          }
        }
      } catch (error) {
        console.error("Error al conectar:", error);
        setMensajeError("No se pudo conectar con el servidor.");
      } finally {
        setCargando(false);
      }
    } else {
      setMensajeError("La contraseña o correo no cumplen los requisitos.");
    }
  };

  return (
    <div className="login-layout">
      <div className="login-form-section">
        <div className="login-box">
          <div className="login-header">
            <LogoDoma tamano="lg" centrado={true} />
            <p>Ingresa tus credenciales para acceder al portal clínico</p>
          </div>
          
          <form onSubmit={manejarIngreso}>
            <div className="input-group">
              <label>Usuario o Correo Electrónico</label>
              <input type="text" value={usuario} onChange={(e) => setUsuario(e.target.value)} required />
            </div>
            
            <div className="input-group">
              <label>Contraseña</label>
              {/* Contenedor relativo para posicionar el icono del ojo */}
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input 
                  type={mostrarContrasena ? "text" : "password"} 
                  value={contrasena} 
                  onChange={(e) => setContrasena(e.target.value)} 
                  required 
                  style={{ width: '100%', paddingRight: '40px' }} 
                />
                <button 
                  type="button" 
                  onClick={() => setMostrarContrasena(!mostrarContrasena)}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#64748b',
                    display: 'flex',
                    alignItems: 'center',
                    padding: 0
                  }}
                  title={mostrarContrasena ? "Ocultar contraseña" : "Mostrar contraseña"}
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {mostrarContrasena ? "visibility_off" : "visibility"}
                  </span>
                </button>
              </div>
            </div>

            {avisoSesion && !mensajeError && !mensajeExito && (
              <p className="mensaje-aviso-sesion">{avisoSesion}</p>
            )}

            {mensajeExito && (
              <p className="mensaje-exito-login">{mensajeExito}</p>
            )}

            {mensajeError && <p className="mensaje-error-login">{mensajeError}</p>}

            <div className="login-options">
              <label>
                <input
                  type="checkbox"
                  checked={recordarme}
                  onChange={(e) => {
                    const marcado = e.target.checked;
                    setRecordarme(marcado);
                    if (!marcado) {
                      try {
                        localStorage.removeItem(REMEMBER_KEY);
                      } catch {
                        // Ignorar
                      }
                    }
                  }}
                />{' '}
                Recordarme
              </label>
              <button
                type="button"
                className="forgot-password-btn"
                onClick={() => {
                  setMensajeError('');
                  setMensajeExito('');
                  setMostrarRecuperar(true);
                }}
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>
            
            <button type="submit" className="login-btn" disabled={cargando}>
              {cargando ? 'Iniciando...' : 'Iniciar Sesión'}
            </button>
          </form>
          <div className="login-footer">
            <p>Clínica DOMA · Cuidado, Calma y Profesionalismo</p>
          </div>
        </div>
      </div>
      <div className="login-image-section">
        <div className="login-brand-panel">
          <h2>Clínica DOMA</h2>
          <p>
            Plataforma integral de gestión médica, expedientes clínicos, consultas y seguimiento de tratamientos.
          </p>
          <div className="login-brand-pills">
            <span className="login-brand-pill">Cuidado &amp; Confianza</span>
            <span className="login-brand-pill">Calma &amp; Bienestar</span>
            <span className="login-brand-pill">Cálido &amp; Humano</span>
          </div>
        </div>
      </div>

      {mostrarRecuperar && (
        <RecuperarContrasenaModal
          correoInicial={usuario}
          onCerrar={() => setMostrarRecuperar(false)}
          onExito={(msg, correoRecuperado) => {
            setMensajeExito(msg);
            setMensajeError('');
            if (correoRecuperado) setUsuario(correoRecuperado);
            setContrasena('');
          }}
        />
      )}
    </div>
  );
};

export default Login;