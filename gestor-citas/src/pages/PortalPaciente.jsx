import { useState, useEffect, useCallback, useRef } from 'react';
import CambiarContrasenaModal from '../components/CambiarContrasenaModal';
import EditarCitaModal from '../components/EditarCitaModal';
import LogoDoma from '../components/LogoDoma';
import { imprimirRecetaPDF } from '../utils/imprimirRecetaPDF';

const doctoresGuardia = [
  { id: 1, num_empleado: 'EMP-001', nombre: 'Dr. Alejandro Ruiz', especialidad: 'Medicina General', consultorio: 'Consultorio 101', recomendado: true },
  { id: 2, num_empleado: 'EMP-002', nombre: 'Dra. Valeria Salas', especialidad: 'Medicina General', consultorio: 'Consultorio 104', recomendado: false }
];

const HORARIOS_DIA = [
  '08:00 AM',
  '09:30 AM',
  '11:00 AM',
  '12:30 PM',
  '02:00 PM',
  '03:30 PM',
  '05:00 PM',
  '06:30 PM',
  '08:00 PM',
  '09:30 PM'
];

const convertirHoraA24 = (hora12) => {
  const [tiempo, periodo] = hora12.split(' ');
  let [horas, minutos] = tiempo.split(':').map(Number);
  if (periodo === 'PM' && horas !== 12) horas += 12;
  if (periodo === 'AM' && horas === 12) horas = 0;
  return `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}:00`;
};

const formatearHora12 = (hora24) => {
  if (!hora24) return '';
  if (hora24.includes('AM') || hora24.includes('PM')) return hora24;
  const partes = String(hora24).split(':');
  let h = parseInt(partes[0], 10);
  const m = partes[1] || '00';
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
};

const generarDiasDisponibles = (fechaBase) => {
  const diasSemana = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const lista = [];

  for (let i = 0; i < 7; i++) {
    const fecha = new Date(fechaBase);
    fecha.setHours(0, 0, 0, 0);
    fecha.setDate(fecha.getDate() + i);

    const yyyy = fecha.getFullYear();
    const mm = String(fecha.getMonth() + 1).padStart(2, '0');
    const dd = String(fecha.getDate()).padStart(2, '0');
    const fechaISO = `${yyyy}-${mm}-${dd}`;

    const nombreDia = diasSemana[fecha.getDay()];
    const nombreMes = meses[fecha.getMonth()];
    const prefijo = i === 0 ? 'Hoy • ' : i === 1 ? 'Mañana • ' : '';
    const etiqueta = `${prefijo}${nombreDia} ${fecha.getDate()} ${nombreMes}`;

    lista.push({
      dia: etiqueta,
      fechaISO,
      cupo: true,
      horas: HORARIOS_DIA
    });
  }
  return lista;
};

const calcularHorasRestantes = (fechaISO, hora24, ahora) => {
  if (!fechaISO || !hora24) return 0;
  const [yyyy, mm, dd] = String(fechaISO).split('-').map(Number);
  const partesHora = String(hora24).split(':').map(Number);
  const fechaCita = new Date(yyyy, mm - 1, dd, partesHora[0] || 0, partesHora[1] || 0, 0);
  return (fechaCita.getTime() - ahora.getTime()) / (1000 * 60 * 60);
};

const formatearFechaLegible = (fechaISO) => {
  if (!fechaISO) return '';
  const [yyyy, mm, dd] = String(fechaISO).split('-').map(Number);
  const fecha = new Date(yyyy, mm - 1, dd);
  return fecha.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

const PortalPaciente = ({ usuario, rol, onCambiarVista, onLogout, mostrarSoloAgendar }) => {
  const [ahora, setAhora] = useState(() => new Date());
  const [diasDisponibles] = useState(() => generarDiasDisponibles(new Date()));

  const [citasHistorial, setCitasHistorial] = useState([]);
  const [citasAgendaGlobal, setCitasAgendaGlobal] = useState([]);
  const [recetasHistorial, setRecetasHistorial] = useState([]);
  const [citaEditando, setCitaEditando] = useState(null);

  const [diaElegido, setDiaElegido] = useState(() => diasDisponibles[0]);
  const [horaElegida, setHoraElegida] = useState(() => {
    const primeraDisponible = diasDisponibles[0].horas.find(
      (h) => calcularHorasRestantes(diasDisponibles[0].fechaISO, convertirHoraA24(h), new Date()) >= 2
    );
    return primeraDisponible || diasDisponibles[0].horas[0];
  });
  const [doctoresDisponibles, setDoctoresDisponibles] = useState(doctoresGuardia);
  const [doctorAsignado, setDoctorAsignado] = useState(doctoresGuardia[0]);
  const [mostrarCambioDoctor, setMostrarCambioDoctor] = useState(false);

  useEffect(() => {
    let activo = true;
    fetch('/api/medicos')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (activo && Array.isArray(data) && data.length > 0) {
          const normalizados = data.map((d, idx) => ({
            id: idx + 1,
            num_empleado: d.num_empleado,
            nombre: d.nombre,
            especialidad: d.especialidad || 'Medicina General',
            consultorio: d.consultorio || `Consultorio ${101 + idx}`,
          }));
          setDoctoresDisponibles(normalizados);
          setDoctorAsignado((prev) =>
            normalizados.find((d) => d.num_empleado === prev?.num_empleado) || normalizados[0]
          );
        }
      })
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, []);
  const [motivo, setMotivo] = useState('');
  const [idPaciente, setIdPaciente] = useState('');
  const [pacienteEncontrado, setPacienteEncontrado] = useState(null);
  const [buscandoPaciente, setBuscandoPaciente] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [menuPerfilAbierto, setMenuPerfilAbierto] = useState(false);
  const [mostrarCambiarContrasena, setMostrarCambiarContrasena] = useState(false);
  const [avisoExito, setAvisoExito] = useState('');
  const menuPerfilRef = useRef(null);

  useEffect(() => {
    if (!avisoExito) return;
    const timeout = setTimeout(() => setAvisoExito(''), 4000);
    return () => clearTimeout(timeout);
  }, [avisoExito]);

  useEffect(() => {
    const manejarClickFuera = (e) => {
      if (menuPerfilRef.current && !menuPerfilRef.current.contains(e.target)) {
        setMenuPerfilAbierto(false);
      }
    };
    document.addEventListener('mousedown', manejarClickFuera);
    return () => document.removeEventListener('mousedown', manejarClickFuera);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setAhora(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const obtenerCitasBackend = useCallback(async () => {
    try {
      const filtro = rol === 'paciente' && usuario?.num_paciente
        ? `?num_paciente=${encodeURIComponent(usuario.num_paciente)}`
        : '';
      const peticiones = [
        fetch(`/api/citas${filtro}`),
        fetch('/api/citas'),
      ];
      if (rol === 'paciente' && usuario?.num_paciente) {
        peticiones.push(fetch(`/api/recetas?num_paciente=${encodeURIComponent(usuario.num_paciente)}`));
      }
      const [respuesta, respuestaTodas, respuestaRecetas] = await Promise.all(peticiones);
      if (respuesta.ok) {
        const datos = await respuesta.json();
        setCitasHistorial(datos);
      }
      if (respuestaTodas && respuestaTodas.ok) {
        const datosTodas = await respuestaTodas.json();
        setCitasAgendaGlobal(datosTodas);
      }
      if (respuestaRecetas && respuestaRecetas.ok) {
        const datosRecetas = await respuestaRecetas.json();
        setRecetasHistorial(datosRecetas);
      }
    } catch (error) {
      console.error('Error al obtener datos del backend:', error);
    }
  }, [rol, usuario?.num_paciente]);

  useEffect(() => {
    obtenerCitasBackend();
    const intervalo = setInterval(() => {
      obtenerCitasBackend();
    }, 5000);
    return () => clearInterval(intervalo);
  }, [obtenerCitasBackend]);

  const manejarSeleccionDia = (item) => {
    setDiaElegido(item);
    const primeraHoraValida = item.horas.find(
      (h) => calcularHorasRestantes(item.fechaISO, convertirHoraA24(h), ahora) >= 2
    );
    setHoraElegida(primeraHoraValida || item.horas[0]);
  };

  const manejarBuscarPaciente = async () => {
    if (!idPaciente.trim()) {
      return alert('Por favor ingresa un ID o nombre de paciente para buscar.');
    }

    setBuscandoPaciente(true);
    try {
      const respuesta = await fetch(`/api/pacientes/buscar/${encodeURIComponent(idPaciente.trim())}`);
      if (respuesta.ok) {
        const data = await respuesta.json();
        setPacienteEncontrado(data);
        setIdPaciente(data.num_paciente);
      } else {
        setPacienteEncontrado(null);
        const errorData = await respuesta.json().catch(() => ({}));
        alert(errorData.detail || `No se encontró el paciente '${idPaciente}'.`);
      }
    } catch (error) {
      console.error('Error al buscar paciente:', error);
      alert('Error de conexión al buscar el paciente.');
    } finally {
      setBuscandoPaciente(false);
    }
  };

  const manejarRegresar = () => {
    onCambiarVista(rol === 'secretaria' ? 'secretaria' : 'paciente');
  };

  const manejarConfirmacion = async (e) => {
    e.preventDefault();
    if (!motivo) return alert('Por favor ingresa un motivo breve para la consulta.');
    if (rol === 'secretaria' && !idPaciente.trim()) {
      return alert('Por favor ingresa el ID del paciente.');
    }

    const fechaReal = diaElegido.fechaISO;
    const horaReal = convertirHoraA24(horaElegida);
    const horasParaCita = calcularHorasRestantes(fechaReal, horaReal, ahora);

    if (horasParaCita < 2) {
      return alert('No puedes agendar en este horario. Debes agendar con al menos 2 horas de anticipación.');
    }

    const numPacienteBD = rol === 'secretaria'
      ? (pacienteEncontrado?.num_paciente || idPaciente.trim())
      : (usuario?.num_paciente || 'PAC-001');
    const usuarioCreador = usuario?.id || '00000000-0000-0000-0000-000000000000';

    const datosCita = {
      fecha: fechaReal,
      hora: horaReal,
      num_paciente: numPacienteBD,
      num_empleado_medico: doctorAsignado.num_empleado,
      creada_por_usuario: usuarioCreador
    };

    setCargando(true);

    try {
      const respuesta = await fetch('/api/citas', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(datosCita),
      });

      if (respuesta.ok) {
        const citaCreada = await respuesta.json();
        const etiquetaPaciente = rol === 'secretaria'
          ? (pacienteEncontrado ? `${citaCreada.num_paciente} (${pacienteEncontrado.nombre} ${pacienteEncontrado.apellidos})` : citaCreada.num_paciente)
          : (usuario?.nombre || citaCreada.num_paciente);
        
        const avisoCancelacion = horasParaCita < 48 ? '\n\nNota: Esta cita no podrá ser cancelada.' : '';

        alert(
          `Cita Guardada Exitosamente.\nFolio: #${citaCreada.num_cita}\nPaciente: ${etiquetaPaciente}\nFecha: ${diaElegido.dia}\nHora: ${horaElegida}${avisoCancelacion}`
        );

        setMotivo('');
        await obtenerCitasBackend(true);
        manejarRegresar();
      } else {
        const errorData = await respuesta.json().catch(() => ({}));
        alert(errorData.detail || 'No se pudo crear la cita. Verifique los datos.');
      }
    } catch (error) {
      console.error('Error al conectar con la API:', error);
      alert('Error de conexión. Asegúrese de que el servidor Backend esté corriendo.');
    } finally {
      setCargando(false);
    }
  };

  const handleCancelar = async (cita) => {
    const horasRestantes = calcularHorasRestantes(cita.fecha, cita.hora, ahora);
    if (horasRestantes < 48) {
      return alert('No es posible cancelar esta cita debido a la regla de 48 horas de anticipación.');
    }

    const motivoCancel = window.prompt(
      `Ingresa el motivo de cancelación para la cita #${cita.num_cita}:`,
      'Cancelada por el paciente desde el portal'
    );
    if (motivoCancel === null) {
      return;
    }

    try {
      const respuesta = await fetch(`/api/citas/${cita.num_cita}/cancelar`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mot_cancelacion: motivoCancel.trim() || 'Cancelada por el paciente desde el portal'
        })
      });

      if (respuesta.ok) {
        alert(`La cita #${cita.num_cita} ha sido cancelada exitosamente.`);
        obtenerCitasBackend(true);
      } else {
        const errorData = await respuesta.json().catch(() => ({}));
        alert(errorData.detail || 'No se pudo cancelar la cita.');
      }
    } catch (error) {
      console.error('Error al cancelar cita:', error);
      alert('Error de conexión con el servidor.');
    }
  };

  const fechaHoyTexto = ahora.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  const horaHoyTexto = ahora.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });

  const horasParaSeleccion = calcularHorasRestantes(
    diaElegido.fechaISO,
    convertirHoraA24(horaElegida),
    ahora
  );

  return (
    <div className="min-h-screen bg-slate-50/60 font-body text-on-surface flex flex-col items-center overflow-x-hidden">
      {/* Barra Superior — Clínica DOMA */}
      <header className="fixed top-0 left-0 right-0 h-16 bg-white border-b border-outline-light z-30 px-4 sm:px-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <LogoDoma tamano="sm" mostrarSubtitulo={true} />
          <span className="hidden sm:inline text-xs text-on-surface-muted border-l border-outline-light pl-3 truncate">
            {rol === 'secretaria' ? 'Nueva Cita (Recepción)' : 'Portal de Pacientes'}
          </span>
        </div>

        {rol === 'paciente' && (
          <div className="relative" ref={menuPerfilRef}>
            <button
              type="button"
              onClick={() => setMenuPerfilAbierto((prev) => !prev)}
              className="flex items-center gap-2.5 sm:gap-3 rounded-xl px-1.5 py-1 hover:bg-slate-50 transition-colors focus:outline-none"
              aria-label="Menú de usuario"
              aria-expanded={menuPerfilAbierto}
            >
              <div className="hidden sm:block text-right">
                <span className="block font-headline font-semibold text-xs text-on-surface capitalize">
                  {usuario?.nombre || 'Paciente'}
                </span>
                <span className="block text-[11px] text-on-surface-muted">
                  Paciente{usuario?.num_paciente ? ` • ${usuario.num_paciente}` : ''}
                </span>
              </div>
              <div className="w-9 h-9 rounded-full bg-teal-100 text-teal-800 border border-teal-200/80 flex items-center justify-center font-bold text-xs uppercase shrink-0 hover:ring-2 hover:ring-primary/30 transition-all">
                {usuario?.nombre ? usuario.nombre.trim().charAt(0) : 'P'}
              </div>
            </button>

            {menuPerfilAbierto && (
              <div className="absolute right-0 mt-2 w-56 bg-white border border-outline-light rounded-xl shadow-lg py-1.5 z-40">
                <div className="px-3.5 py-2 border-b border-outline-light/70 sm:hidden">
                  <span className="block font-headline font-semibold text-xs text-on-surface capitalize truncate">
                    {usuario?.nombre || 'Paciente'}
                  </span>
                  <span className="block text-[11px] text-on-surface-muted">
                    Paciente{usuario?.num_paciente ? ` • ${usuario.num_paciente}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMenuPerfilAbierto(false);
                    setMostrarCambiarContrasena(true);
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-on-surface hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px] text-primary">lock_reset</span>
                  <span>Cambiar contraseña</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuPerfilAbierto(false);
                    onLogout();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors border-t border-outline-light/60"
                >
                  <span className="material-symbols-outlined text-[18px]">logout</span>
                  <span>Cerrar sesión</span>
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      <div className="w-full max-w-4xl pt-20 sm:pt-24 pb-8 px-3 sm:px-4 flex flex-col gap-4 sm:gap-5">
        {avisoExito && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-emerald-700 shrink-0">check_circle</span>
              <span>{avisoExito}</span>
            </div>
            <button
              type="button"
              onClick={() => setAvisoExito('')}
              className="text-emerald-700 hover:text-emerald-900 flex items-center justify-center shrink-0"
              aria-label="Cerrar aviso"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          </div>
        )}

        {/* Reloj en Tiempo Real — Clínica DOMA */}
        <div className="bg-primary text-white px-4 sm:px-5 py-3.5 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-sage text-2xl shrink-0">schedule</span>
            <div>
              <p className="text-xs font-bold capitalize tracking-wide">{fechaHoyTexto}</p>
              <p className="text-[11px] text-sage-light/90">
                Hora actual del sistema: <strong className="font-mono text-white">{horaHoyTexto}</strong>
              </p>
            </div>
          </div>
        </div>

        {/* VISTA 1: Dashboard del Paciente (Mis Citas) */}
        {!mostrarSoloAgendar && rol === 'paciente' && (
          <div className="flex flex-col gap-4 sm:gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="font-headline text-xl sm:text-2xl font-bold text-on-surface tracking-tight">Mis Citas</h1>
                <p className="text-xs text-on-surface-muted mt-0.5">
                  Sincronizado dinámicamente con la base de datos
                </p>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button 
                  onClick={() => onCambiarVista('nueva-cita-paciente')} 
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary-hover shadow-xs transition-colors" 
                  type="button"
                >
                  <span className="material-symbols-outlined text-[18px]">add</span>
                  <span>Nueva Cita</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-3.5 w-full">
              {citasHistorial.length === 0 ? (
                <div className="bg-white border border-outline-light rounded-xl p-8 text-center text-slate-500 text-xs">
                  No se encontraron citas registradas. ¡Agenda una nueva cita!
                </div>
              ) : (
                citasHistorial.map((cita) => {
                  const horasRestantes = calcularHorasRestantes(cita.fecha, cita.hora, ahora);
                  const estadoNorm = (cita.estado || '').trim().toLowerCase();
                  const estaCancelada = estadoNorm === 'cancelada';
                  const bloqueadaCancelacion = [
                    'cancelada',
                    'atendido',
                    'atendida',
                    'completada',
                    'en sala',
                    'en consulta',
                  ].includes(estadoNorm);
                  const yaPaso = horasRestantes < 0;
                  const puedeCancelar = !bloqueadaCancelacion && horasRestantes >= 48;
                  const claseBadge = estaCancelada
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : estadoNorm === 'en consulta'
                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                    : estadoNorm === 'pendiente' || estadoNorm === 'en espera'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200';

                  return (
                    <div
                      key={cita.num_cita}
                      className={`bg-white border rounded-xl p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 ${
                        estaCancelada ? 'border-red-200 bg-red-50/20 opacity-75' : 'border-outline-light'
                      }`}
                    >
                      <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
                        <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center shrink-0 ${
                          estaCancelada ? 'bg-red-100 text-red-600' : 'bg-teal-50 text-teal-700'
                        }`}>
                          <span className="material-symbols-outlined text-[20px] sm:text-[24px]">
                            {estaCancelada ? 'event_busy' : 'event_available'}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                              Folio #{cita.num_cita}
                            </span>
                            <h3 className="font-bold text-sm text-slate-900 capitalize">
                              {formatearFechaLegible(cita.fecha)} • {formatearHora12(cita.hora)}
                            </h3>
                          </div>
                          <p className="text-xs text-slate-600 mt-1">
                            {cita.nombre_medico || `Médico (${cita.num_empleado_medico})`} • Paciente: <strong>{cita.num_paciente}</strong>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 pt-3 sm:pt-0 border-t sm:border-t-0 border-outline-light/60 shrink-0">
                        <span className={`px-2.5 py-1 text-[10px] font-bold uppercase rounded-full border ${claseBadge}`}>
                          {cita.estado}
                        </span>

                        {!bloqueadaCancelacion && !yaPaso && (
                          puedeCancelar ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => setCitaEditando(cita)}
                                className="px-3 py-1.5 bg-sand-light border border-sand rounded-lg text-xs font-semibold text-sand-dark hover:bg-sand/20 transition-colors"
                                type="button"
                              >
                                Editar
                              </button>
                              <button
                                onClick={() => handleCancelar(cita)}
                                className="px-3 py-1.5 bg-red-50 border border-red-200 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-100 transition-colors"
                                type="button"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <span className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg font-medium">
                              Cambios no disponibles (&lt;48h)
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Sección: Mis Recetas Médicas */}
            <div className="flex flex-col gap-3.5 w-full pt-3 border-t border-outline-light/80">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-headline text-lg sm:text-xl font-bold text-on-surface tracking-tight flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary text-[22px]">prescriptions</span>
                    <span>Mis Recetas Médicas</span>
                  </h2>
                  <p className="text-xs text-on-surface-muted mt-0.5">
                    Tratamientos y diagnósticos emitidos por tu médico
                  </p>
                </div>
                <span className="px-2.5 py-1 bg-teal-50 text-teal-800 border border-teal-200 rounded-full text-[11px] font-bold">
                  {recetasHistorial.length} {recetasHistorial.length === 1 ? 'receta' : 'recetas'}
                </span>
              </div>

              {recetasHistorial.length === 0 ? (
                <div className="bg-white border border-outline-light rounded-xl p-7 text-center text-slate-500 text-xs">
                  Aún no tienes recetas médicas registradas en tu expediente.
                </div>
              ) : (
                recetasHistorial.map((receta) => (
                  <div
                    key={receta.id_consulta}
                    className="bg-white border border-outline-light rounded-xl p-4 sm:p-5 shadow-2xs flex flex-col gap-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-light/70 pb-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-mono font-bold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
                          Receta #{receta.id_consulta}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                          Expediente #{receta.id_expediente}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-500">
                          {receta.num_cita
                            ? `Cita #${receta.num_cita}${receta.fecha_cita ? ` • ${formatearFechaLegible(receta.fecha_cita)}` : ''}`
                            : 'Consulta médica'}
                          {receta.nombre_medico ? ` • ${receta.nombre_medico}` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => imprimirRecetaPDF(receta)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-primary-light border border-sage text-primary rounded-lg text-[11px] font-semibold hover:bg-sage-light transition-colors"
                        >
                          <span className="material-symbols-outlined text-[14px]">picture_as_pdf</span>
                          <span>PDF</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Diagnóstico</span>
                      <p className="text-xs text-slate-800 mt-0.5 whitespace-pre-line">{receta.sintomas_diagnostico}</p>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Tratamiento Indicado</span>
                      {(receta.tratamientos || []).map((t) => (
                        <div
                          key={t.id_tratamiento}
                          className="bg-teal-50/40 border border-teal-200/70 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-primary text-[16px]">medication</span>
                            <strong className="text-slate-900">{t.nombre_farmaco}</strong>
                          </div>
                          <span className="text-[11px] text-teal-900 font-medium">
                            {t.dosis} • {t.frecuencia} • {t.duracion}
                          </span>
                        </div>
                      ))}
                    </div>

                    {receta.mot_alta && (
                      <div className="bg-slate-50 border border-outline-light/70 rounded-lg px-3 py-2 text-xs text-slate-600">
                        <strong className="text-slate-700">Indicaciones:</strong> {receta.mot_alta}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* VISTA 2: Formulario para Agendar (Pacientes y Secretaria) */}
        {mostrarSoloAgendar && (
          <form onSubmit={manejarConfirmacion} className="bg-white border border-outline-light rounded-xl p-4 sm:p-6 shadow-2xs flex flex-col gap-5 sm:gap-6 w-full">
            
            <div className="border-b border-outline-light pb-4">
              <h2 className="font-headline text-lg sm:text-xl font-bold text-on-surface">Agendar Nueva Consulta</h2>
              <p className="text-xs text-on-surface-muted mt-1">
                Completa los datos para programar la cita en el sistema.
              </p>
            </div>

            {rol === 'secretaria' && (
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted block mb-2">Buscar Paciente (ID o Nombre)</label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={idPaciente}
                    onChange={(e) => {
                      setIdPaciente(e.target.value);
                      if (pacienteEncontrado) setPacienteEncontrado(null);
                    }}
                    required
                    placeholder="Ej. PAC-001 o Juan Pérez"
                    className="w-full px-3.5 py-2.5 sm:py-2 bg-slate-50 border border-outline-light rounded-lg text-sm sm:text-xs focus:bg-white focus:outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={manejarBuscarPaciente}
                    disabled={buscandoPaciente}
                    className="px-4 py-2.5 sm:py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary-hover transition-colors whitespace-nowrap"
                  >
                    {buscandoPaciente ? 'Buscando...' : 'Buscar'}
                  </button>
                </div>
                {pacienteEncontrado && (
                  pacienteEncontrado.activo === false ? (
                    <p className="mt-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5">
                      Paciente <strong>{pacienteEncontrado.num_paciente}</strong> ({pacienteEncontrado.nombre} {pacienteEncontrado.apellidos}) se encuentra <strong>Dado de alta / archivado</strong>. No es posible agendarle nuevas citas.
                    </p>
                  ) : (
                    <p className="mt-2 text-xs font-medium text-teal-700 bg-teal-50 border border-teal-200 rounded-lg px-3 py-1.5">
                      Paciente encontrado: <strong>{pacienteEncontrado.num_paciente}</strong> — {pacienteEncontrado.nombre} {pacienteEncontrado.apellidos}
                    </p>
                  )
                )}
              </div>
            )}
            
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 flex flex-col gap-5">
                {/* 1. Selección de Día */}
                <div>
                  <label className="text-[11px] font-bold uppercase text-slate-500 block mb-2">
                    1. Elige un día
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {diasDisponibles.map((item) => {
                      const seleccionado = diaElegido.fechaISO === item.fechaISO;
                      const tieneAlgunHorarioValido = item.horas.some(
                        (h) => calcularHorasRestantes(item.fechaISO, convertirHoraA24(h), ahora) >= 2
                      );
                      return (
                        <button
                          key={item.fechaISO}
                          type="button"
                          onClick={() => manejarSeleccionDia(item)}
                          className={`px-3 py-2.5 rounded-lg border text-left transition-all ${
                            seleccionado
                              ? 'bg-teal-50 border-primary ring-1 ring-primary text-teal-900'
                              : tieneAlgunHorarioValido
                              ? 'bg-white border-outline-light hover:border-slate-300'
                              : 'bg-slate-100 border-slate-200 text-slate-400'
                          }`}
                        >
                          <span className="block text-xs font-bold">{item.dia}</span>
                          <span className="block text-[10px] text-slate-500 font-mono">{item.fechaISO}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Selección de Horario */}
                <div>
                  <label className="text-[11px] font-bold uppercase text-slate-500 block mb-2">
                    2. Elige un horario
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {diaElegido.horas.map((hora) => {
                      const hora24 = convertirHoraA24(hora);
                      const hrs = calcularHorasRestantes(diaElegido.fechaISO, hora24, ahora);
                      const estaOcupada = citasAgendaGlobal.some(
                        (c) =>
                          c.fecha === diaElegido.fechaISO &&
                          String(c.hora || '').startsWith(hora24.slice(0, 5)) &&
                          (c.num_empleado_medico || '').toLowerCase() === doctorAsignado.num_empleado.toLowerCase() &&
                          (c.estado || '').trim().toLowerCase() !== 'cancelada'
                      );
                      const disponibleParaAgendar = hrs >= 2 && !estaOcupada;
                      const esCancelable = hrs >= 48;
                      const activo = horaElegida === hora && !estaOcupada;

                      return (
                        <button
                          key={hora}
                          type="button"
                          disabled={!disponibleParaAgendar}
                          onClick={() => setHoraElegida(hora)}
                          className={`px-3 py-2 rounded-lg text-left border transition-all ${
                            !disponibleParaAgendar
                              ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                              : activo
                              ? 'bg-primary text-white border-primary shadow-xs'
                              : 'bg-white text-slate-700 border-outline-light hover:border-primary/60'
                          }`}
                        >
                          <span className="block text-xs font-bold">{hora}</span>
                          <span className={`block text-[10px] mt-0.5 ${
                            !disponibleParaAgendar
                              ? 'text-slate-400'
                              : activo
                              ? 'text-sage-light'
                              : 'text-slate-500'
                          }`}>
                            {estaOcupada
                              ? 'Horario ocupado'
                              : !disponibleParaAgendar
                              ? 'No disponible'
                              : !esCancelable
                              ? 'No podrá cancelarse'
                              : 'Disponible'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col gap-4">
                <div className="bg-teal-50/50 border border-teal-200/80 rounded-xl p-4">
                  <div className="flex flex-wrap justify-between items-start gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-teal-700 text-white flex items-center justify-center font-bold text-xs shrink-0">DR</div>
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase text-teal-800">Médico Designado</span>
                        <h3 className="font-bold text-sm mt-0.5">{doctorAsignado.nombre}</h3>
                        <span className="text-[11px] text-slate-600">{doctorAsignado.consultorio} • {doctorAsignado.num_empleado}</span>
                      </div>
                    </div>
                    <button type="button" onClick={() => setMostrarCambioDoctor(!mostrarCambioDoctor)} className="text-[11px] font-bold text-primary hover:underline shrink-0">
                      {mostrarCambioDoctor ? 'Ocultar' : 'Cambiar doctor'}
                    </button>
                  </div>
                  {mostrarCambioDoctor && (
                    <div className="pt-3 border-t border-teal-200/60 mt-3 flex flex-col gap-2">
                      {doctoresDisponibles.map((doc) => (
                        <button key={doc.num_empleado} type="button" onClick={() => { setDoctorAsignado(doc); setMostrarCambioDoctor(false); }} className={`p-2 rounded border text-left text-xs ${doctorAsignado.num_empleado === doc.num_empleado ? 'bg-white border-primary font-bold' : 'bg-white/60 border-slate-200'}`}>
                          {doc.nombre} ({doc.consultorio})
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase text-slate-500 block mb-2">3. Motivo de la consulta</label>
                  <input
                    type="text"
                    required
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    placeholder="Ej. Dolor de cabeza frecuente..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-outline-light rounded-lg text-sm sm:text-xs focus:bg-white focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 border-t border-outline-light pt-6 mt-2">
              <button type="button" onClick={manejarRegresar} disabled={cargando} className="w-full sm:w-1/3 py-3 bg-white border border-outline-light text-on-surface-variant rounded-xl text-xs font-bold hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-all shadow-xs">
                Cancelar y Regresar
              </button>
              <button
                type="submit"
                disabled={cargando || horasParaSeleccion < 2 || pacienteEncontrado?.activo === false}
                className={`w-full sm:w-2/3 py-3 text-white rounded-xl text-xs font-bold shadow-xs transition-colors ${
                  cargando || horasParaSeleccion < 2 || pacienteEncontrado?.activo === false
                    ? 'bg-slate-400 cursor-not-allowed'
                    : 'bg-primary hover:bg-primary-hover'
                }`}
              >
                {cargando ? 'Procesando en BD...' : `Confirmar Cita para ${diaElegido.dia} a las ${horaElegida}`}
              </button>
            </div>
          </form>
        )}
      </div>

      {mostrarCambiarContrasena && (
        <CambiarContrasenaModal
          usuario={usuario}
          onCerrar={() => setMostrarCambiarContrasena(false)}
          onExito={(mensaje) => setAvisoExito(mensaje)}
        />
      )}

      {citaEditando && (
        <EditarCitaModal
          cita={citaEditando}
          onCerrar={() => setCitaEditando(null)}
          onGuardado={() => {
            setAvisoExito(`La cita #${citaEditando.num_cita} fue reprogramada exitosamente.`);
            obtenerCitasBackend(true);
          }}
        />
      )}
    </div>
  );
};

export default PortalPaciente;