import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import SidebarHospital from '../components/SidebarHospital';
import HeaderHospital from '../components/HeaderHospital';
import CalendarioSemanal from '../components/CalendarioSemanal';
import { imprimirRecetaPDF } from '../utils/imprimirRecetaPDF';

const crearFilaTratamiento = () => ({
  nombre_farmaco: '',
  dosis: '',
  frecuencia: '',
  duracion: '',
});

const formatearHora12 = (hora24) => {
  if (!hora24) return '';
  if (String(hora24).includes('AM') || String(hora24).includes('PM')) return hora24;
  const partes = String(hora24).split(':');
  let h = parseInt(partes[0], 10);
  const m = partes[1] || '00';
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
};

const obtenerIniciales = (nombre) => {
  if (!nombre) return 'PA';
  const partes = nombre.trim().split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[1][0]).toUpperCase();
};

const prioridadEstadoCita = (estado) => {
  const norm = (estado || '').trim().toLowerCase();
  if (norm === 'en consulta') return 0;
  if (norm === 'en sala') return 1;
  return 2;
};

const estiloBadgeCita = (estado) => {
  const norm = (estado || '').trim().toLowerCase();
  if (norm === 'en consulta') {
    return 'text-sky-700 bg-sky-50 border-sky-200';
  }
  if (norm === 'en sala') {
    return 'text-emerald-700 bg-emerald-50 border-emerald-200';
  }
  return 'text-amber-700 bg-amber-50 border-amber-200';
};

const DashboardDoctor = ({ usuario, onLogout }) => {
  const [pestañaActiva, setPestañaActiva] = useState('citas');
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');

  // Datos sincronizados con la BD
  const [citas, setCitas] = useState([]);
  const [pacientes, setPacientes] = useState([]);
  const [medicamentos, setMedicamentos] = useState([]);
  const [recetas, setRecetas] = useState([]);

  // Navegación del panel izquierdo ('espera' | 'pacientes')
  const [modoLista, setModoLista] = useState('espera');
  const inicializadoRef = useRef(false);
  const numEmpleadoUsuario = usuario?.num_empleado || '';

  // Paciente / cita seleccionada
  const [citaSeleccionada, setCitaSeleccionada] = useState(null);
  const [pacienteSeleccionado, setPacienteSeleccionado] = useState(null);

  // Acciones de consulta
  const [cambiandoEstadoCita, setCambiandoEstadoCita] = useState(false);
  const [errorAccionCita, setErrorAccionCita] = useState('');
  const [avisoConsulta, setAvisoConsulta] = useState('');

  // Formulario de receta
  const [diagnostico, setDiagnostico] = useState('');
  const [motAlta, setMotAlta] = useState('');
  const [tratamientos, setTratamientos] = useState([crearFilaTratamiento()]);
  const [guardandoReceta, setGuardandoReceta] = useState(false);
  const [errorFormulario, setErrorFormulario] = useState('');

  // Modal emergente de confirmación
  const [alertaRecetaExitosa, setAlertaRecetaExitosa] = useState(null);

  // Modal de edición de tratamiento (CU 7 - conserva historial original)
  const [recetaEditando, setRecetaEditando] = useState(null);
  const [editDiagnostico, setEditDiagnostico] = useState('');
  const [editMotAlta, setEditMotAlta] = useState('');
  const [editTratamientos, setEditTratamientos] = useState([crearFilaTratamiento()]);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [errorEdicion, setErrorEdicion] = useState('');

  const cargarDatosBackend = useCallback(async () => {
    try {
      const filtroMedico = numEmpleadoUsuario
        ? `?num_empleado_medico=${encodeURIComponent(numEmpleadoUsuario)}`
        : '';
      const [resCitas, resPacientes, resMedicamentos, resRecetas] = await Promise.all([
        fetch(`/api/citas${filtroMedico}`),
        fetch(`/api/pacientes${filtroMedico}`),
        fetch('/api/medicamentos'),
        fetch(`/api/recetas${filtroMedico}`),
      ]);

      const citasDataRaw = resCitas.ok ? await resCitas.json() : [];
      const pacientesDataRaw = resPacientes.ok ? await resPacientes.json() : [];
      const medicamentosData = resMedicamentos.ok ? await resMedicamentos.json() : [];
      const recetasDataRaw = resRecetas.ok ? await resRecetas.json() : [];

      // Defensa en profundidad: asegurar que el médico solo vea sus citas y pacientes con cita asignada con él
      const citasData = numEmpleadoUsuario
        ? citasDataRaw.filter(
            (c) =>
              (c.num_empleado_medico || '').trim().toLowerCase() ===
              numEmpleadoUsuario.trim().toLowerCase()
          )
        : citasDataRaw;

      const pacientesConCitaSet = new Set(
        citasData.map((c) => (c.num_paciente || '').trim().toLowerCase()).filter(Boolean)
      );

      const pacientesData = numEmpleadoUsuario
        ? pacientesDataRaw.filter((p) =>
            pacientesConCitaSet.has((p.num_paciente || '').trim().toLowerCase())
          )
        : pacientesDataRaw;

      const recetasData = numEmpleadoUsuario
        ? recetasDataRaw.filter((r) =>
            pacientesConCitaSet.has((r.num_paciente || '').trim().toLowerCase())
          )
        : recetasDataRaw;

      setCitas(citasData);
      setPacientes(pacientesData);
      setMedicamentos(medicamentosData);
      setRecetas(recetasData);

      // Selección inicial automática priorizando En consulta -> En sala -> Pendiente
      if (!inicializadoRef.current) {
        inicializadoRef.current = true;
        const activas = citasData
          .filter((c) =>
            ['en consulta', 'en sala', 'pendiente', 'en espera'].includes(
              (c.estado || '').trim().toLowerCase()
            )
          )
          .sort((a, b) => {
            const diff = prioridadEstadoCita(a.estado) - prioridadEstadoCita(b.estado);
            if (diff !== 0) return diff;
            return `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`);
          });

        if (activas.length > 0) {
          const primeraCita = activas[0];
          const pacObj =
            pacientesData.find((p) => p.num_paciente === primeraCita.num_paciente) || null;
          setModoLista('espera');
          setCitaSeleccionada(primeraCita);
          setPacienteSeleccionado(
            pacObj || {
              num_paciente: primeraCita.num_paciente,
              nombre: primeraCita.nombre_paciente || primeraCita.num_paciente,
              apellidos: '',
              estado: 'Activo',
              estado_clinico: 'En consulta',
              activo: true,
              id_expediente: null,
            }
          );
        } else if (pacientesData.length > 0) {
          setModoLista('pacientes');
          setCitaSeleccionada(null);
          setPacienteSeleccionado(pacientesData[0]);
        }
      } else {
        // Sincronizar la cita seleccionada en tiempo real (ej. si secretaría hizo Check-In)
        setCitaSeleccionada((prev) => {
          if (!prev) return prev;
          const actualizada = citasData.find((c) => c.num_cita === prev.num_cita);
          if (!actualizada) return null;
          const est = (actualizada.estado || '').trim().toLowerCase();
          if (est === 'atendido' || est === 'cancelada' || est === 'completada') {
            return null;
          }
          return actualizada;
        });

        setPacienteSeleccionado((prev) => {
          if (!prev) return prev;
          const actualizado = pacientesData.find((p) => p.num_paciente === prev.num_paciente);
          return actualizado || prev;
        });
      }
    } catch (error) {
      console.error('Error al cargar datos del consultorio:', error);
    }
  }, [numEmpleadoUsuario]);

  useEffect(() => {
    const inicial = setTimeout(() => {
      cargarDatosBackend();
    }, 0);
    const intervalo = setInterval(() => {
      cargarDatosBackend();
    }, 5000);
    return () => {
      clearTimeout(inicial);
      clearInterval(intervalo);
    };
  }, [cargarDatosBackend]);

  const citasEnCola = useMemo(() => {
    const termino = busqueda.trim().toLowerCase();
    return citas
      .filter((c) => {
        const estado = (c.estado || '').trim().toLowerCase();
        if (!['en consulta', 'en sala', 'pendiente', 'en espera'].includes(estado)) return false;
        if (numEmpleadoUsuario) {
          if ((c.num_empleado_medico || '').toLowerCase() !== numEmpleadoUsuario.toLowerCase()) {
            return false;
          }
        }
        if (termino) {
          const texto = `${c.nombre_paciente || ''} ${c.num_paciente || ''} #${c.num_cita}`.toLowerCase();
          return texto.includes(termino);
        }
        return true;
      })
      .sort((a, b) => {
        const diff = prioridadEstadoCita(a.estado) - prioridadEstadoCita(b.estado);
        if (diff !== 0) return diff;
        return `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`);
      });
  }, [citas, numEmpleadoUsuario, busqueda]);

  const citasListasCount = useMemo(
    () =>
      citasEnCola.filter((c) =>
        ['en consulta', 'en sala'].includes((c.estado || '').trim().toLowerCase())
      ).length,
    [citasEnCola]
  );

  const pacientesFiltrados = useMemo(() => {
    const termino = busqueda.trim().toLowerCase();
    if (!termino) return pacientes;
    return pacientes.filter((p) => {
      const texto = `${p.nombre} ${p.apellidos} ${p.num_paciente} ${p.correo || ''}`.toLowerCase();
      return texto.includes(termino);
    });
  }, [pacientes, busqueda]);

  const recetasPacienteActual = useMemo(() => {
    if (!pacienteSeleccionado?.num_paciente) return [];
    return recetas.filter(
      (r) => (r.num_paciente || '').toLowerCase() === pacienteSeleccionado.num_paciente.toLowerCase()
    );
  }, [recetas, pacienteSeleccionado]);

  const recetasFiltradasHistorial = useMemo(() => {
    const termino = busqueda.trim().toLowerCase();
    if (!termino) return recetas;
    return recetas.filter((r) => {
      const meds = (r.tratamientos || []).map((t) => t.nombre_farmaco).join(' ');
      const texto = `${r.nombre_paciente} ${r.num_paciente} ${r.sintomas_diagnostico} ${meds} #${r.id_consulta}`.toLowerCase();
      return texto.includes(termino);
    });
  }, [recetas, busqueda]);

  // Cita activa relacionada al paciente seleccionado (por si se eligió desde la pestaña Pacientes)
  const citaActivaDelPaciente = useMemo(() => {
    if (!pacienteSeleccionado?.num_paciente) return null;
    const candidatas = citas
      .filter(
        (c) =>
          (c.num_paciente || '').toLowerCase() === pacienteSeleccionado.num_paciente.toLowerCase() &&
          ['en consulta', 'en sala', 'pendiente', 'en espera'].includes(
            (c.estado || '').trim().toLowerCase()
          )
      )
      .sort((a, b) => prioridadEstadoCita(a.estado) - prioridadEstadoCita(b.estado));
    return candidatas[0] || null;
  }, [citas, pacienteSeleccionado]);

  const citaEfectiva = citaSeleccionada || citaActivaDelPaciente;
  const estadoCitaEfectiva = (citaEfectiva?.estado || '').trim().toLowerCase();
  const estaEnConsulta = estadoCitaEfectiva === 'en consulta';
  const estaEnSala = estadoCitaEfectiva === 'en sala';
  const estaPendienteCheckIn =
    estadoCitaEfectiva === 'pendiente' || estadoCitaEfectiva === 'en espera';

  const seleccionarCita = (cita) => {
    setCitaSeleccionada(cita);
    const pacObj = pacientes.find((p) => p.num_paciente === cita.num_paciente);
    setPacienteSeleccionado(
      pacObj || {
        num_paciente: cita.num_paciente,
        nombre: cita.nombre_paciente || cita.num_paciente,
        apellidos: '',
        estado: 'Activo',
        estado_clinico: 'En consulta',
        activo: true,
        id_expediente: null,
      }
    );
    setErrorFormulario('');
    setErrorAccionCita('');
    setAvisoConsulta('');
  };

  const seleccionarPacienteDirecto = (paciente) => {
    setPacienteSeleccionado(paciente);
    // Si tiene cita en consulta o en sala, vincularla para que el médico vea el estado real
    const citaPac = citas
      .filter(
        (c) =>
          (c.num_paciente || '').toLowerCase() === paciente.num_paciente.toLowerCase() &&
          ['en consulta', 'en sala'].includes((c.estado || '').trim().toLowerCase())
      )
      .sort((a, b) => prioridadEstadoCita(a.estado) - prioridadEstadoCita(b.estado))[0];
    setCitaSeleccionada(citaPac || null);
    setErrorFormulario('');
    setErrorAccionCita('');
    setAvisoConsulta('');
  };

  const handleIniciarConsulta = async (citaObjetivo) => {
    if (!citaObjetivo) return;
    setCambiandoEstadoCita(true);
    setErrorAccionCita('');
    setAvisoConsulta('');

    try {
      const res = await fetch(`/api/citas/${citaObjetivo.num_cita}/iniciar-consulta`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_usuario_medico: usuario?.id || '00000000-0000-0000-0000-000000000000',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorAccionCita(
          typeof data.detail === 'string'
            ? data.detail
            : 'No se pudo iniciar la consulta para esta cita.'
        );
        return;
      }

      setCitaSeleccionada(data);
      setAvisoConsulta(`Consulta iniciada para la Cita #${data.num_cita}. Ya puedes emitir la receta médica.`);
      await cargarDatosBackend(true);
    } catch (error) {
      console.error('Error al iniciar consulta:', error);
      setErrorAccionCita('Error de conexión con el servidor al iniciar la consulta.');
    } finally {
      setCambiandoEstadoCita(false);
    }
  };

  const handleFinalizarSinReceta = async (citaObjetivo) => {
    if (!citaObjetivo) return;
    if (
      !confirm(
        `¿Confirmas finalizar la consulta de la Cita #${citaObjetivo.num_cita} sin emitir receta médica? La cita pasará a estado "Atendido".`
      )
    ) {
      return;
    }

    setCambiandoEstadoCita(true);
    setErrorAccionCita('');
    setAvisoConsulta('');

    try {
      const res = await fetch(`/api/citas/${citaObjetivo.num_cita}/finalizar-consulta`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_usuario_medico: usuario?.id || '00000000-0000-0000-0000-000000000000',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorAccionCita(
          typeof data.detail === 'string'
            ? data.detail
            : 'No se pudo finalizar la consulta.'
        );
        return;
      }

      setCitaSeleccionada(null);
      limpiarFormulario();
      setAvisoConsulta(`La Cita #${data.num_cita} fue finalizada y marcada como "Atendido".`);
      await cargarDatosBackend(true);
    } catch (error) {
      console.error('Error al finalizar consulta:', error);
      setErrorAccionCita('Error de conexión con el servidor al finalizar la consulta.');
    } finally {
      setCambiandoEstadoCita(false);
    }
  };

  const actualizarTratamiento = (indice, campo, valor) => {
    setTratamientos((prev) =>
      prev.map((item, idx) => (idx === indice ? { ...item, [campo]: valor } : item))
    );
  };

  const agregarFilaTratamiento = () => {
    setTratamientos((prev) => [...prev, crearFilaTratamiento()]);
  };

  const eliminarFilaTratamiento = (indice) => {
    setTratamientos((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== indice) : prev));
  };

  const limpiarFormulario = () => {
    setDiagnostico('');
    setMotAlta('');
    setTratamientos([crearFilaTratamiento()]);
    setErrorFormulario('');
  };

  const abrirEdicionTratamiento = (receta) => {
    setRecetaEditando(receta);
    setEditDiagnostico(receta.sintomas_diagnostico || '');
    setEditMotAlta('');
    setEditTratamientos(
      receta.tratamientos && receta.tratamientos.length > 0
        ? receta.tratamientos.map((t) => ({
            nombre_farmaco: t.nombre_farmaco || '',
            dosis: t.dosis || '',
            frecuencia: t.frecuencia || '',
            duracion: t.duracion || '',
          }))
        : [crearFilaTratamiento()]
    );
    setErrorEdicion('');
  };

  const actualizarEditTratamiento = (indice, campo, valor) => {
    setEditTratamientos((prev) =>
      prev.map((item, idx) => (idx === indice ? { ...item, [campo]: valor } : item))
    );
  };

  const handleGuardarEdicionTratamiento = async (e) => {
    e.preventDefault();
    if (!recetaEditando) return;
    setErrorEdicion('');

    if (!editDiagnostico.trim()) {
      setErrorEdicion('El diagnóstico es obligatorio.');
      return;
    }

    const validos = editTratamientos.filter(
      (t) => t.nombre_farmaco.trim() || t.dosis.trim() || t.frecuencia.trim() || t.duracion.trim()
    );
    if (validos.length === 0) {
      setErrorEdicion('Incluye al menos un medicamento.');
      return;
    }
    for (let i = 0; i < validos.length; i++) {
      const t = validos[i];
      if (!t.nombre_farmaco.trim() || !t.dosis.trim() || !t.frecuencia.trim() || !t.duracion.trim()) {
        setErrorEdicion(`Completa todos los campos del medicamento #${i + 1}.`);
        return;
      }
    }

    setGuardandoEdicion(true);
    try {
      const res = await fetch(`/api/recetas/${recetaEditando.id_consulta}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_usuario_medico: usuario?.id || '00000000-0000-0000-0000-000000000000',
          sintomas_diagnostico: editDiagnostico.trim(),
          mot_alta: editMotAlta.trim() || null,
          tratamientos: validos.map((t) => ({
            nombre_farmaco: t.nombre_farmaco.trim(),
            dosis: t.dosis.trim(),
            frecuencia: t.frecuencia.trim(),
            duracion: t.duracion.trim(),
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorEdicion(
          typeof data.detail === 'string'
            ? data.detail
            : 'No se pudo guardar la nueva versión del tratamiento.'
        );
        return;
      }
      setRecetaEditando(null);
      setAlertaRecetaExitosa(data);
      await cargarDatosBackend(true);
    } catch (err) {
      console.error('Error al editar tratamiento:', err);
      setErrorEdicion('Error de conexión con el servidor.');
    } finally {
      setGuardandoEdicion(false);
    }
  };

  const handleEmitirReceta = async (e) => {
    e.preventDefault();
    setErrorFormulario('');

    if (!estaEnConsulta || !citaEfectiva?.num_cita) {
      setErrorFormulario(
        'Solo se pueden emitir recetas médicas cuando el paciente está en consulta activa.'
      );
      return;
    }

    if (!pacienteSeleccionado?.num_paciente) {
      setErrorFormulario('Selecciona un paciente antes de emitir la receta.');
      return;
    }

    if (!diagnostico.trim()) {
      setErrorFormulario('Por favor ingresa el diagnóstico y las notas clínicas del paciente.');
      return;
    }

    const tratamientosValidos = tratamientos.filter(
      (t) =>
        t.nombre_farmaco.trim() ||
        t.dosis.trim() ||
        t.frecuencia.trim() ||
        t.duracion.trim()
    );

    if (tratamientosValidos.length === 0) {
      setErrorFormulario('Agrega al menos un medicamento con su dosis, frecuencia y duración.');
      return;
    }

    for (let i = 0; i < tratamientosValidos.length; i++) {
      const t = tratamientosValidos[i];
      if (!t.nombre_farmaco.trim() || !t.dosis.trim() || !t.frecuencia.trim() || !t.duracion.trim()) {
        setErrorFormulario(
          `Completa todos los campos (medicamento, dosis, frecuencia y duración) en el medicamento #${i + 1}.`
        );
        return;
      }
    }

    setGuardandoReceta(true);
    try {
      const res = await fetch('/api/recetas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_usuario_medico: usuario?.id || '00000000-0000-0000-0000-000000000000',
          num_paciente: pacienteSeleccionado.num_paciente,
          num_cita: citaEfectiva.num_cita,
          sintomas_diagnostico: diagnostico.trim(),
          mot_alta: motAlta.trim() || null,
          tratamientos: tratamientosValidos.map((t) => ({
            nombre_farmaco: t.nombre_farmaco.trim(),
            dosis: t.dosis.trim(),
            frecuencia: t.frecuencia.trim(),
            duracion: t.duracion.trim(),
          })),
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setErrorFormulario(
          typeof data.detail === 'string'
            ? data.detail
            : 'No se pudo guardar la receta en la base de datos.'
        );
        return;
      }

      setAlertaRecetaExitosa(data);
      limpiarFormulario();
      setCitaSeleccionada(null);
      setAvisoConsulta('');
      await cargarDatosBackend(true);
    } catch (error) {
      console.error('Error al emitir receta:', error);
      setErrorFormulario('Error de conexión con el servidor. Verifica que el Backend esté encendido.');
    } finally {
      setGuardandoReceta(false);
    }
  };

  const nombreCompletoDoctor = [usuario?.nombre, usuario?.apellidos].filter(Boolean).join(' ') || 'Médico';
  const nombreCompletoPaciente = pacienteSeleccionado
    ? [pacienteSeleccionado.nombre, pacienteSeleccionado.apellidos].filter(Boolean).join(' ')
    : '';

  return (
    <div className="bg-slate-50/50 font-body text-on-surface antialiased text-sm min-h-screen flex overflow-x-hidden">
      <SidebarHospital
        pestañaActiva={pestañaActiva}
        setPestañaActiva={setPestañaActiva}
        onLogout={onLogout}
        menuAbierto={menuAbierto}
        onCerrarMenu={() => setMenuAbierto(false)}
        mostrarRecetas={true}
        etiquetaCitas="Consultorio"
      />

      <div className="lg:pl-56 w-full min-w-0 flex flex-col">
        <HeaderHospital
          usuario={usuario}
          onAbrirMenu={() => setMenuAbierto(true)}
          onLogout={onLogout}
          busqueda={busqueda}
          onBusquedaChange={setBusqueda}
          placeholderBusqueda={
            pestañaActiva === 'recetas'
              ? 'Buscar receta por paciente, fármaco o folio...'
              : 'Buscar paciente por nombre o ID...'
          }
        />

        <main className="w-full pt-20 px-4 pb-8 lg:pt-24 lg:px-8 max-w-6xl mx-auto flex-1">
          {pestañaActiva === 'calendario' ? (
            <CalendarioSemanal
              numEmpleadoMedico={numEmpleadoUsuario || null}
              nombreMedico={`Dr. ${nombreCompletoDoctor}`}
            />
          ) : pestañaActiva === 'recetas' ? (
            /* VISTA: HISTORIAL GLOBAL DE RECETAS EN BD */
            <div className="flex flex-col gap-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="font-headline text-xl sm:text-2xl font-bold tracking-tight">
                    Historial de Recetas Médicas
                  </h1>
                  <p className="text-xs text-slate-500 mt-1">
                    Recetas emitidas y guardadas en la base de datos ({recetasFiltradasHistorial.length} registros)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPestañaActiva('citas')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary-hover shadow-xs transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">stethoscope</span>
                    <span>Ir al Consultorio</span>
                  </button>
                </div>
              </div>

              {recetasFiltradasHistorial.length === 0 ? (
                <div className="bg-white border border-outline-light rounded-xl p-10 text-center text-slate-500">
                  <span className="material-symbols-outlined text-4xl text-slate-300 mb-2">prescriptions</span>
                  <p className="text-sm font-semibold text-slate-600">No hay recetas registradas todavía</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Inicia una consulta desde el Consultorio para emitir una receta médica.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-3.5">
                  {recetasFiltradasHistorial.map((receta) => (
                    <div
                      key={receta.id_consulta}
                      className="bg-white border border-outline-light rounded-xl p-4 sm:p-5 shadow-2xs flex flex-col gap-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-outline-light/70 pb-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 flex items-center justify-center font-bold text-xs shrink-0">
                            {obtenerIniciales(receta.nombre_paciente)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-bold text-sm text-slate-900">{receta.nombre_paciente}</h3>
                              <span className="text-[11px] font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                                {receta.num_paciente}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Expediente #{receta.id_expediente}
                              {receta.num_cita
                                ? ` • Cita #${receta.num_cita}${receta.fecha_cita ? ` (${receta.fecha_cita} ${formatearHora12(receta.hora_cita)})` : ''}`
                                : ' • Consulta médica'}
                              {receta.nombre_medico ? ` • ${receta.nombre_medico}` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => abrirEdicionTratamiento(receta)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-sand-light border border-sand text-sand-dark rounded-lg text-[11px] font-semibold hover:bg-sand/20 transition-colors"
                          >
                            <span className="material-symbols-outlined text-[14px]">edit</span>
                            <span>Editar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => imprimirRecetaPDF(receta)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-primary-light border border-sage text-primary rounded-lg text-[11px] font-semibold hover:bg-sage-light transition-colors"
                          >
                            <span className="material-symbols-outlined text-[14px]">picture_as_pdf</span>
                            <span>PDF</span>
                          </button>
                          <span className="px-2.5 py-1 bg-primary-light text-primary border border-sage/60 rounded-full text-[11px] font-bold font-mono">
                            Receta #{receta.id_consulta}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                        <div className="md:col-span-5 flex flex-col gap-2">
                          <div>
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">
                              Diagnóstico y Notas Clínicas
                            </span>
                            <p className="text-xs text-slate-800 mt-0.5 whitespace-pre-line">
                              {receta.sintomas_diagnostico}
                            </p>
                          </div>
                          {receta.mot_alta && (
                            <div>
                              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                Indicaciones / Alta
                              </span>
                              <p className="text-xs text-slate-600 mt-0.5 whitespace-pre-line">{receta.mot_alta}</p>
                            </div>
                          )}
                        </div>

                        <div className="md:col-span-7">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1.5">
                            Medicamentos Recetados ({receta.tratamientos?.length || 0})
                          </span>
                          <div className="flex flex-col gap-2">
                            {(receta.tratamientos || []).map((t) => (
                              <div
                                key={t.id_tratamiento}
                                className="bg-teal-50/40 border border-teal-200/70 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="material-symbols-outlined text-primary text-[16px] shrink-0">
                                    medication
                                  </span>
                                  <span className="font-bold text-xs text-slate-900">{t.nombre_farmaco}</span>
                                </div>
                                <span className="text-[11px] text-teal-900 font-medium">
                                  {t.dosis} • {t.frecuencia} • {t.duracion}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* VISTA PRINCIPAL: CONSULTORIO MÉDICO */
            <>
              <div className="mb-5 sm:mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="font-headline text-xl sm:text-2xl font-bold tracking-tight">
                    Consultorio Médico
                  </h1>
                  <p className="text-xs text-slate-500 mt-1">
                    Dr. {nombreCompletoDoctor}
                    {usuario?.num_empleado ? ` (${usuario.num_empleado})` : ''} • Inicia la consulta de pacientes en sala para emitir recetas y cerrar la atención.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-12 gap-5 lg:gap-6 items-start">
                {/* Columna Izquierda: Cola del Consultorio y Directorio de Pacientes */}
                <div className="col-span-12 lg:col-span-4 bg-white border border-outline-light rounded-xl overflow-hidden shadow-2xs flex flex-col">
                  <div className="bg-slate-50 border-b border-outline-light p-2.5 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setModoLista('espera')}
                      className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                        modoLista === 'espera'
                          ? 'bg-primary text-white shadow-xs'
                          : 'bg-white text-slate-600 border border-outline-light hover:bg-slate-100'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]">schedule</span>
                      <span>Citas ({citasEnCola.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setModoLista('pacientes')}
                      className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                        modoLista === 'pacientes'
                          ? 'bg-primary text-white shadow-xs'
                          : 'bg-white text-slate-600 border border-outline-light hover:bg-slate-100'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]">group</span>
                      <span>Pacientes ({pacientesFiltrados.length})</span>
                    </button>
                  </div>

                  {modoLista === 'espera' && (
                    <div className="px-3 py-2 flex items-center justify-between bg-slate-50/50 border-b border-outline-light/60 text-[11px]">
                      <span className="font-medium text-slate-500">
                        Listos / en consulta: <strong className="text-primary">{citasListasCount}</strong>
                      </span>
                      {usuario?.num_empleado && (
                        <span className="font-semibold text-primary">
                          Solo mis citas ({usuario.num_empleado})
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 p-3 bg-slate-50/30 max-h-[540px] overflow-y-auto">
                    {modoLista === 'espera' ? (
                      citasEnCola.length === 0 ? (
                        <div className="p-6 text-center text-slate-500 flex flex-col items-center gap-2">
                          <span className="material-symbols-outlined text-3xl text-slate-300">event_available</span>
                          <p className="text-xs font-semibold text-slate-600">
                            No hay citas activas por el momento.
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Cuando recepción realice Check-In a un paciente aparecerá aquí listo para iniciar consulta.
                          </p>
                          <button
                            type="button"
                            onClick={() => setModoLista('pacientes')}
                            className="mt-1 px-3 py-1.5 bg-teal-50 border border-teal-200 text-primary rounded-lg text-xs font-semibold hover:bg-teal-100/70 transition-colors"
                          >
                            Consultar expedientes ({pacientes.length})
                          </button>
                        </div>
                      ) : (
                        citasEnCola.map((cita) => {
                          const activo = citaEfectiva?.num_cita === cita.num_cita;
                          const estNorm = (cita.estado || '').trim().toLowerCase();
                          const esPendiente = estNorm === 'pendiente' || estNorm === 'en espera';
                          return (
                            <div
                              key={cita.num_cita}
                              onClick={() => seleccionarCita(cita)}
                              className={`p-3.5 rounded-lg cursor-pointer transition-all border ${
                                activo
                                  ? 'bg-teal-50/70 border-primary shadow-sm ring-1 ring-primary/20'
                                  : esPendiente
                                  ? 'bg-slate-50/80 border-outline-light/80 hover:border-slate-300'
                                  : 'bg-white border-outline-light hover:border-slate-300 shadow-2xs'
                              }`}
                            >
                              <div className="flex justify-between items-start gap-2 mb-1">
                                <h3 className={`font-bold text-sm truncate ${activo ? 'text-teal-900' : 'text-slate-800'}`}>
                                  {cita.nombre_paciente || cita.num_paciente}
                                </h3>
                                <span className="text-xs font-bold text-primary shrink-0">
                                  {formatearHora12(cita.hora)}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 font-mono mb-2">
                                {cita.num_paciente} • Cita #{cita.num_cita} • {cita.fecha}
                              </p>
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${estiloBadgeCita(
                                    cita.estado
                                  )}`}
                                >
                                  {cita.estado}
                                </span>
                                {esPendiente && (
                                  <span className="text-[10px] text-slate-400 font-medium">
                                    Sin Check-In
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )
                    ) : pacientesFiltrados.length === 0 ? (
                      <div className="p-6 text-center text-slate-500 text-xs font-medium">
                        No se encontraron pacientes con ese criterio.
                      </div>
                    ) : (
                      pacientesFiltrados.map((pac) => {
                        const activo =
                          !citaSeleccionada && pacienteSeleccionado?.num_paciente === pac.num_paciente;
                        const totalRecetasPac = recetas.filter(
                          (r) => (r.num_paciente || '').toLowerCase() === pac.num_paciente.toLowerCase()
                        ).length;
                        const citaPac = citas.find(
                          (c) =>
                            (c.num_paciente || '').toLowerCase() === pac.num_paciente.toLowerCase() &&
                            ['en consulta', 'en sala'].includes((c.estado || '').trim().toLowerCase())
                        );
                        return (
                          <div
                            key={pac.num_paciente}
                            onClick={() => seleccionarPacienteDirecto(pac)}
                            className={`p-3.5 rounded-lg cursor-pointer transition-all border ${
                              activo
                                ? 'bg-teal-50/70 border-primary shadow-sm ring-1 ring-primary/20'
                                : 'bg-white border-outline-light hover:border-slate-300 shadow-2xs'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <h3 className={`font-bold text-sm truncate ${activo ? 'text-teal-900' : 'text-slate-800'}`}>
                                {pac.nombre} {pac.apellidos}
                              </h3>
                              <span className="text-[11px] font-mono font-bold text-primary shrink-0">
                                {pac.num_paciente}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-1.5 mt-1.5">
                              <span className="text-[11px] text-slate-500 truncate">
                                {pac.id_expediente ? `Exp. #${pac.id_expediente}` : 'Sin expediente aún'}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {citaPac && (
                                  <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${estiloBadgeCita(citaPac.estado)}`}>
                                    {citaPac.estado}
                                  </span>
                                )}
                                {pac.activo === false && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200">
                                    Alta
                                  </span>
                                )}
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                  {totalRecetasPac} {totalRecetasPac === 1 ? 'receta' : 'recetas'}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Columna Derecha: Control de Consulta, Receta y Expediente */}
                {pacienteSeleccionado ? (
                  <div className="col-span-12 lg:col-span-8 flex flex-col gap-5">
                    <div className="bg-white border border-outline-light rounded-xl p-4 sm:p-6 shadow-2xs flex flex-col gap-5">
                      {/* Encabezado del Paciente Seleccionado */}
                      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 border-b border-outline-light pb-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 flex items-center justify-center font-bold text-sm shrink-0">
                            {obtenerIniciales(nombreCompletoPaciente)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
                                {nombreCompletoPaciente}
                              </h2>
                              {pacienteSeleccionado.activo === false && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                  Dado de alta
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-slate-500">
                              <span className="font-mono font-semibold text-primary">
                                {pacienteSeleccionado.num_paciente}
                              </span>
                              <span>•</span>
                              <span>Estado clínico: {pacienteSeleccionado.estado_clinico || 'Estable'}</span>
                              {citaEfectiva && (
                                <>
                                  <span>•</span>
                                  <span className="font-semibold text-slate-700">
                                    Cita #{citaEfectiva.num_cita} ({citaEfectiva.fecha}{' '}
                                    {formatearHora12(citaEfectiva.hora)})
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                          {citaEfectiva && (
                            <span
                              className={`px-2.5 py-1 text-xs font-bold rounded-lg border ${estiloBadgeCita(
                                citaEfectiva.estado
                              )}`}
                            >
                              {citaEfectiva.estado}
                            </span>
                          )}
                          <span className="px-3 py-1 bg-slate-100 text-slate-700 font-mono text-xs rounded-lg border border-outline-light">
                            {pacienteSeleccionado.id_expediente
                              ? `Expediente #${pacienteSeleccionado.id_expediente}`
                              : 'Expediente automático'}
                          </span>
                        </div>
                      </div>

                      {avisoConsulta && (
                        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-[18px] text-emerald-600 shrink-0">
                              check_circle
                            </span>
                            <span>{avisoConsulta}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAvisoConsulta('')}
                            className="p-0.5 rounded hover:bg-emerald-100 text-emerald-700 flex items-center"
                          >
                            <span className="material-symbols-outlined text-[16px]">close</span>
                          </button>
                        </div>
                      )}

                      {errorAccionCita && (
                        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3.5 py-2.5 text-xs font-medium flex items-center gap-2">
                          <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
                          <span>{errorAccionCita}</span>
                        </div>
                      )}

                      {/* COMPUERTA DE FLUJO CLÍNICO */}
                      {estaEnConsulta ? (
                        <form onSubmit={handleEmitirReceta} className="flex flex-col gap-5">
                          <div className="bg-sky-50/80 border border-sky-200 rounded-xl px-4 py-3 text-xs text-sky-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start sm:items-center gap-2.5">
                              <span className="material-symbols-outlined text-[20px] text-sky-700 shrink-0">
                                stethoscope
                              </span>
                              <span>
                                <strong>Consulta en curso (Cita #{citaEfectiva.num_cita}).</strong> Al emitir la receta se guardará en el expediente y la cita pasará a <strong>Atendido</strong>.
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={cambiandoEstadoCita || guardandoReceta}
                              onClick={() => handleFinalizarSinReceta(citaEfectiva)}
                              className="self-start sm:self-auto px-3 py-1.5 bg-white border border-sky-200 text-sky-800 rounded-lg text-[11px] font-semibold hover:bg-sky-100/60 transition-colors whitespace-nowrap disabled:opacity-60"
                            >
                              Finalizar sin receta
                            </button>
                          </div>

                          {/* 1. Diagnóstico y Notas Clínicas */}
                          <div>
                            <label className="text-xs font-bold uppercase text-slate-500 flex items-center gap-2 mb-2">
                              <span className="material-symbols-outlined text-[16px] text-primary">monitor_heart</span>
                              Diagnóstico y Notas Clínicas *
                            </label>
                            <textarea
                              rows="3"
                              required
                              placeholder="Escribe la valoración del paciente, síntomas observados y diagnóstico médico..."
                              value={diagnostico}
                              onChange={(e) => setDiagnostico(e.target.value)}
                              className="w-full p-3 bg-slate-50 border border-outline-light rounded-lg text-sm focus:bg-white focus:border-primary focus:outline-none resize-none"
                            />
                          </div>

                          {/* 2. Medicamentos y Tratamiento */}
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <label className="text-xs font-bold uppercase text-slate-500 flex items-center gap-2">
                                <span className="material-symbols-outlined text-[16px] text-primary">prescriptions</span>
                                Medicamentos / Tratamiento *
                              </label>
                              <button
                                type="button"
                                onClick={agregarFilaTratamiento}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-teal-50 border border-teal-200 text-primary rounded-lg text-xs font-bold hover:bg-teal-100/70 transition-colors"
                              >
                                <span className="material-symbols-outlined text-[15px]">add</span>
                                <span>Agregar medicamento</span>
                              </button>
                            </div>

                            <datalist id="catalogo-medicamentos">
                              {medicamentos.map((m) => (
                                <option key={m.id_medicamento} value={m.nombre_farmaco} />
                              ))}
                            </datalist>

                            <div className="flex flex-col gap-3">
                              {tratamientos.map((item, idx) => (
                                <div
                                  key={idx}
                                  className="bg-teal-50/30 border border-teal-200/80 rounded-xl p-3.5 flex flex-col gap-3"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold uppercase text-teal-800">
                                      Medicamento #{idx + 1}
                                    </span>
                                    {tratamientos.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => eliminarFilaTratamiento(idx)}
                                        className="text-red-600 hover:bg-red-50 px-2 py-0.5 rounded text-xs font-semibold flex items-center gap-1 transition-colors"
                                      >
                                        <span className="material-symbols-outlined text-[15px]">delete</span>
                                        <span>Quitar</span>
                                      </button>
                                    )}
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="sm:col-span-2">
                                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        Nombre del fármaco
                                      </label>
                                      <input
                                        type="text"
                                        list="catalogo-medicamentos"
                                        required
                                        placeholder="Ej. Paracetamol 500mg, Ibuprofeno 400mg, Amoxicilina 500mg..."
                                        value={item.nombre_farmaco}
                                        onChange={(e) => actualizarTratamiento(idx, 'nombre_farmaco', e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-outline-light rounded-lg text-xs focus:border-primary focus:outline-none"
                                      />
                                    </div>

                                    <div>
                                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        Dosis
                                      </label>
                                      <input
                                        type="text"
                                        required
                                        placeholder="Ej. 1 tableta (500 mg)"
                                        value={item.dosis}
                                        onChange={(e) => actualizarTratamiento(idx, 'dosis', e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-outline-light rounded-lg text-xs focus:border-primary focus:outline-none"
                                      />
                                    </div>

                                    <div>
                                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        Frecuencia
                                      </label>
                                      <input
                                        type="text"
                                        required
                                        placeholder="Ej. Cada 8 horas"
                                        value={item.frecuencia}
                                        onChange={(e) => actualizarTratamiento(idx, 'frecuencia', e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-outline-light rounded-lg text-xs focus:border-primary focus:outline-none"
                                      />
                                    </div>

                                    <div className="sm:col-span-2">
                                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        Duración
                                      </label>
                                      <input
                                        type="text"
                                        required
                                        placeholder="Ej. Durante 5 días"
                                        value={item.duracion}
                                        onChange={(e) => actualizarTratamiento(idx, 'duracion', e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-outline-light rounded-lg text-xs focus:border-primary focus:outline-none"
                                      />
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* 3. Indicaciones Adicionales / Motivo de Alta */}
                          <div>
                            <label className="text-xs font-bold uppercase text-slate-500 flex items-center gap-2 mb-2">
                              <span className="material-symbols-outlined text-[16px] text-primary">clinical_notes</span>
                              Indicaciones Adicionales / Motivo de Alta (Opcional)
                            </label>
                            <input
                              type="text"
                              placeholder="Ej. Reposo relativo, abundante hidratación y revisión en 7 días..."
                              value={motAlta}
                              onChange={(e) => setMotAlta(e.target.value)}
                              className="w-full px-3.5 py-2.5 bg-slate-50 border border-outline-light rounded-lg text-xs focus:bg-white focus:border-primary focus:outline-none"
                            />
                          </div>

                          {errorFormulario && (
                            <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3.5 py-2.5 text-xs font-medium flex items-start gap-2">
                              <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">error</span>
                              <span>{errorFormulario}</span>
                            </div>
                          )}

                          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3 pt-4 border-t border-outline-light">
                            <button
                              type="button"
                              onClick={limpiarFormulario}
                              disabled={guardandoReceta}
                              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 border border-outline-light text-slate-600 rounded-lg text-xs font-bold hover:bg-slate-50 transition-colors"
                            >
                              Limpiar
                            </button>
                            <button
                              type="submit"
                              disabled={guardandoReceta}
                              className="w-full sm:w-auto px-5 py-2.5 sm:py-2 bg-primary text-white rounded-lg text-xs font-bold hover:bg-primary-hover shadow-xs flex items-center justify-center gap-1.5 transition-colors disabled:bg-slate-400 disabled:cursor-not-allowed"
                            >
                              <span className="material-symbols-outlined text-[16px]">check_circle</span>
                              <span>
                                {guardandoReceta
                                  ? 'Guardando receta en BD...'
                                  : 'Emitir Receta y Finalizar Consulta'}
                              </span>
                            </button>
                          </div>
                        </form>
                      ) : estaEnSala ? (
                        <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex items-start gap-3">
                            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                              <span className="material-symbols-outlined text-[22px]">meeting_room</span>
                            </div>
                            <div>
                              <h3 className="font-headline font-bold text-sm text-emerald-950">
                                Paciente en sala de espera (Check-In confirmado)
                              </h3>
                              <p className="text-xs text-emerald-800 mt-1 leading-relaxed">
                                Recepción ya registró la llegada de <strong>{nombreCompletoPaciente}</strong> para la <strong>Cita #{citaEfectiva.num_cita}</strong>. Inicia la consulta para habilitar el diagnóstico y la emisión de recetas.
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={cambiandoEstadoCita}
                            onClick={() => handleIniciarConsulta(citaEfectiva)}
                            className="w-full sm:w-auto px-5 py-2.5 bg-primary text-white rounded-xl text-xs font-bold hover:bg-primary-hover shadow-xs transition-colors flex items-center justify-center gap-2 shrink-0 disabled:bg-slate-400"
                          >
                            <span className="material-symbols-outlined text-[18px]">play_arrow</span>
                            <span>{cambiandoEstadoCita ? 'Iniciando...' : 'Iniciar Consulta'}</span>
                          </button>
                        </div>
                      ) : estaPendienteCheckIn ? (
                        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-5 flex items-start gap-3">
                          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[22px]">hourglass_top</span>
                          </div>
                          <div>
                            <h3 className="font-headline font-bold text-sm text-amber-950">
                              Esperando Check-In en recepción
                            </h3>
                            <p className="text-xs text-amber-900/90 mt-1 leading-relaxed">
                              La <strong>Cita #{citaEfectiva.num_cita}</strong> ({citaEfectiva.fecha} a las {formatearHora12(citaEfectiva.hora)}) aún se encuentra en estado <strong>{citaEfectiva.estado}</strong>. Solicita a recepción confirmar la llegada (Check-In) para pasar al paciente a consulta y emitir recetas.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-slate-50 border border-outline-light rounded-xl p-5 flex items-start gap-3">
                          <div className="w-10 h-10 rounded-xl bg-slate-200/70 text-slate-600 flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[22px]">lock</span>
                          </div>
                          <div>
                            <h3 className="font-headline font-bold text-sm text-slate-800">
                              Consulta no iniciada (Solo visualización de historial)
                            </h3>
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                              Solo es posible emitir recetas médicas cuando el paciente tiene una cita con Check-In confirmado y se encuentra <strong>En consulta</strong>. Mientras tanto, puedes revisar sus recetas anteriores abajo.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Historial de Recetas del Paciente Seleccionado */}
                    <div className="bg-white border border-outline-light rounded-xl p-4 sm:p-5 shadow-2xs">
                      <div className="flex items-center justify-between gap-2 border-b border-outline-light pb-3 mb-3.5">
                        <div className="flex items-center gap-2">
                          <span className="material-symbols-outlined text-primary text-[18px]">history</span>
                          <h3 className="font-headline font-bold text-sm text-on-surface">
                            Recetas Guardadas de {nombreCompletoPaciente}
                          </h3>
                        </div>
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          {recetasPacienteActual.length}{' '}
                          {recetasPacienteActual.length === 1 ? 'receta' : 'recetas'}
                        </span>
                      </div>

                      {recetasPacienteActual.length === 0 ? (
                        <p className="text-xs text-slate-400 text-center py-4">
                          Este paciente aún no tiene recetas registradas en la base de datos.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-3">
                          {recetasPacienteActual.map((rec) => (
                            <div
                              key={rec.id_consulta}
                              className="p-3.5 rounded-lg border border-outline-light bg-slate-50/60 flex flex-col gap-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-primary font-mono">
                                  Receta #{rec.id_consulta} • Expediente #{rec.id_expediente}
                                </span>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[11px] text-slate-500">
                                    {rec.num_cita
                                      ? `Cita #${rec.num_cita}${rec.fecha_cita ? ` • ${rec.fecha_cita}` : ''}`
                                      : 'Consulta médica'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => abrirEdicionTratamiento(rec)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-sand-light border border-sand text-sand-dark rounded text-[11px] font-semibold hover:bg-sand/20 transition-colors"
                                  >
                                    <span className="material-symbols-outlined text-[13px]">edit</span>
                                    <span>Editar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => imprimirRecetaPDF(rec)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-primary-light border border-sage text-primary rounded text-[11px] font-semibold hover:bg-sage-light transition-colors"
                                  >
                                    <span className="material-symbols-outlined text-[13px]">picture_as_pdf</span>
                                    <span>PDF</span>
                                  </button>
                                </div>
                              </div>
                              <p className="text-xs text-slate-800">
                                <strong className="text-slate-600">Diagnóstico:</strong> {rec.sintomas_diagnostico}
                              </p>
                              <div className="flex flex-wrap gap-1.5 mt-0.5">
                                {(rec.tratamientos || []).map((t) => (
                                  <span
                                    key={t.id_tratamiento}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-teal-200 text-teal-900 rounded-md text-[11px] font-medium"
                                  >
                                    <span className="material-symbols-outlined text-[14px] text-primary">
                                      medication
                                    </span>
                                    <strong>{t.nombre_farmaco}</strong> — {t.dosis} ({t.frecuencia}, {t.duracion})
                                  </span>
                                ))}
                              </div>
                              {rec.mot_alta && (
                                <p className="text-[11px] text-slate-600">
                                  <strong>Indicaciones:</strong> {rec.mot_alta}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="col-span-12 lg:col-span-8 bg-white border border-outline-light rounded-xl p-8 sm:p-12 shadow-2xs flex flex-col items-center justify-center text-center text-slate-400">
                    <span className="material-symbols-outlined text-4xl mb-3 text-slate-300">medical_information</span>
                    <h2 className="text-lg font-bold text-slate-600">Selecciona una cita o paciente</h2>
                    <p className="text-xs mt-1 max-w-sm">
                      Elige una cita en sala para iniciar consulta y emitir recetas médicas, o selecciona un paciente del directorio para revisar su historial.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      </div>

      {/* ALERTA EMERGENTE (MODAL) DE RECETA EMITIDA EXITOSAMENTE — CLÍNICA DOMA */}
      {alertaRecetaExitosa && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setAlertaRecetaExitosa(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-alerta-receta"
        >
          <div
            className="w-full max-w-lg bg-white border border-sage/60 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-primary text-white px-6 py-5 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-full bg-sage/25 text-sage-light flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[28px]">check_circle</span>
              </div>
              <div className="min-w-0">
                <h2 id="titulo-alerta-receta" className="font-headline text-base sm:text-lg leading-tight">
                  ¡Receta guardada exitosamente!
                </h2>
                <p className="text-xs text-sage-light/90 mt-0.5">
                  {alertaRecetaExitosa.mensaje || 'Guardada en el expediente clínico de Clínica DOMA y lista para imprimir.'}
                </p>
              </div>
            </div>

            <div className="p-6 flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3 bg-background border border-outline-light rounded-xl p-3.5 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-secondary block">Paciente</span>
                  <span className="font-bold text-on-surface block mt-0.5">
                    {alertaRecetaExitosa.nombre_paciente}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-primary">
                    {alertaRecetaExitosa.num_paciente}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold uppercase text-secondary block">Folio en BD</span>
                  <span className="font-mono font-bold text-on-surface block mt-0.5">
                    Receta #{alertaRecetaExitosa.id_consulta}
                  </span>
                  <span className="font-mono text-[11px] text-secondary">
                    Expediente #{alertaRecetaExitosa.id_expediente}
                  </span>
                </div>
              </div>

              {alertaRecetaExitosa.cita_actualizada && alertaRecetaExitosa.num_cita && (
                <div className="bg-primary-light border border-sage text-primary rounded-lg px-3.5 py-2 text-xs font-semibold flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">event_available</span>
                  <span>
                    La Cita #{alertaRecetaExitosa.num_cita} se actualizó automáticamente a estado <strong>Atendido</strong>.
                  </span>
                </div>
              )}

              <div>
                <span className="text-[10px] font-bold uppercase text-secondary block mb-1">Diagnóstico</span>
                <p className="text-xs text-on-surface bg-background border border-outline-light/80 rounded-lg p-3 whitespace-pre-line">
                  {alertaRecetaExitosa.sintomas_diagnostico}
                </p>
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase text-secondary block mb-1.5">
                  Medicamentos guardados ({alertaRecetaExitosa.tratamientos?.length || 0})
                </span>
                <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
                  {(alertaRecetaExitosa.tratamientos || []).map((t) => (
                    <div
                      key={t.id_tratamiento}
                      className="flex items-center justify-between gap-2 bg-sage-light border border-sage/50 rounded-lg px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-on-surface">{t.nombre_farmaco}</span>
                      <span className="text-[11px] text-secondary">
                        {t.dosis} • {t.frecuencia} • {t.duracion}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-outline-light">
                <button
                  type="button"
                  onClick={() => imprimirRecetaPDF(alertaRecetaExitosa)}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-sand-light border border-sand text-sand-dark rounded-lg text-xs font-bold hover:bg-sand/20 transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
                  <span>Imprimir / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAlertaRecetaExitosa(null);
                    setPestañaActiva('recetas');
                  }}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-white border border-outline-light text-secondary rounded-lg text-xs font-bold hover:bg-background transition-colors"
                >
                  Ver Historial
                </button>
                <button
                  type="button"
                  onClick={() => setAlertaRecetaExitosa(null)}
                  className="w-full sm:w-auto px-5 py-2.5 sm:py-2 bg-primary text-white rounded-lg text-xs font-bold hover:bg-primary-hover shadow-xs transition-colors"
                >
                  Aceptar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDITAR TRATAMIENTO (CU 7 - CONSERVA HISTORIAL ORIGINAL) */}
      {recetaEditando && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => !guardandoEdicion && setRecetaEditando(null)}
        >
          <div
            className="w-full max-w-2xl bg-white border border-outline-light rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-primary text-white flex items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-base">
                  Editar Tratamiento · Receta #{recetaEditando.id_consulta}
                </h2>
                <p className="text-[11px] text-sage-light/90 mt-0.5">
                  Paciente: {recetaEditando.nombre_paciente} ({recetaEditando.num_paciente}) · Se conservará la receta original en el historial.
                </p>
              </div>
              <button
                type="button"
                disabled={guardandoEdicion}
                onClick={() => setRecetaEditando(null)}
                className="p-1.5 rounded-lg text-white/80 hover:bg-white/10 flex items-center"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <form onSubmit={handleGuardarEdicionTratamiento} className="p-6 overflow-y-auto flex flex-col gap-4">
              <div>
                <label className="text-xs font-bold uppercase text-secondary block mb-1.5">
                  Diagnóstico / Evolución *
                </label>
                <textarea
                  rows="2"
                  required
                  value={editDiagnostico}
                  onChange={(e) => setEditDiagnostico(e.target.value)}
                  className="w-full p-2.5 bg-background border border-outline-light rounded-lg text-xs focus:bg-white focus:border-primary focus:outline-none resize-none"
                />
              </div>

              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase text-secondary">
                    Medicamentos actualizados *
                  </label>
                  <button
                    type="button"
                    onClick={() => setEditTratamientos((prev) => [...prev, crearFilaTratamiento()])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-primary-light border border-sage text-primary rounded-lg text-xs font-semibold hover:bg-sage-light"
                  >
                    <span className="material-symbols-outlined text-[14px]">add</span>
                    <span>Agregar</span>
                  </button>
                </div>

                {editTratamientos.map((item, idx) => (
                  <div key={idx} className="bg-background border border-outline-light rounded-xl p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-primary">Medicamento #{idx + 1}</span>
                      {editTratamientos.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditTratamientos((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-xs text-red-600 font-semibold hover:underline"
                        >
                          Suspender / Quitar
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        placeholder="Nombre del fármaco"
                        value={item.nombre_farmaco}
                        onChange={(e) => actualizarEditTratamiento(idx, 'nombre_farmaco', e.target.value)}
                        className="sm:col-span-2 px-3 py-1.5 bg-white border border-outline-light rounded-lg text-xs focus:border-primary focus:outline-none"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Dosis"
                        value={item.dosis}
                        onChange={(e) => actualizarEditTratamiento(idx, 'dosis', e.target.value)}
                        className="px-3 py-1.5 bg-white border border-outline-light rounded-lg text-xs focus:border-primary focus:outline-none"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Frecuencia"
                        value={item.frecuencia}
                        onChange={(e) => actualizarEditTratamiento(idx, 'frecuencia', e.target.value)}
                        className="px-3 py-1.5 bg-white border border-outline-light rounded-lg text-xs focus:border-primary focus:outline-none"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Duración"
                        value={item.duracion}
                        onChange={(e) => actualizarEditTratamiento(idx, 'duracion', e.target.value)}
                        className="sm:col-span-2 px-3 py-1.5 bg-white border border-outline-light rounded-lg text-xs focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="text-xs font-bold uppercase text-secondary block mb-1.5">
                  Notas de modificación (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej. Ajuste de dosis por evolución favorable del paciente..."
                  value={editMotAlta}
                  onChange={(e) => setEditMotAlta(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-outline-light rounded-lg text-xs focus:bg-white focus:border-primary focus:outline-none"
                />
              </div>

              {errorEdicion && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-xs font-medium">
                  {errorEdicion}
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-outline-light">
                <button
                  type="button"
                  disabled={guardandoEdicion}
                  onClick={() => setRecetaEditando(null)}
                  className="px-4 py-2 bg-white border border-outline-light text-secondary rounded-lg text-xs font-semibold hover:bg-background"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoEdicion}
                  className="px-5 py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary-hover disabled:bg-sage"
                >
                  {guardandoEdicion ? 'Guardando nueva versión...' : 'Guardar Nueva Versión'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DashboardDoctor;
