import { useState, useRef } from 'react';
import SidebarHospital from '../components/SidebarHospital';
import HeaderHospital from '../components/HeaderHospital';
import CitasDelDia from '../components/CitasDelDia';
import CalendarioSemanal from '../components/CalendarioSemanal';
import RegistrarPaciente from '../components/RegistrarPaciente';
import BuscadorPacientes from '../components/BuscadorPacientes';
import ExpedientePaciente from '../components/ExpedientePaciente';

const DashboardSecretaria = ({ usuario, onCambiarVista, onLogout }) => {
  const [pestañaActiva, setPestañaActiva] = useState('citas');
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [pacienteSeleccionado, setPacienteSeleccionado] = useState(null);
  const [pacientesActualizados, setPacientesActualizados] = useState({});
  const expedienteRef = useRef(null);

  const manejarSeleccionarPaciente = (paciente) => {
    setPacienteSeleccionado(paciente);
    setPestañaActiva('buscar-pacientes');
    setTimeout(() => {
      expedienteRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const manejarPacienteActualizado = (pacienteAct) => {
    setPacientesActualizados((prev) => ({
      ...prev,
      [pacienteAct.num_paciente]: pacienteAct,
    }));
    setPacienteSeleccionado((prev) =>
      prev && prev.num_paciente === pacienteAct.num_paciente
        ? { ...prev, ...pacienteAct }
        : prev
    );
  };

  return (
    <div className="bg-slate-50/50 font-body text-on-surface antialiased text-sm min-h-screen overflow-x-hidden">
      <SidebarHospital
        pestañaActiva={pestañaActiva}
        setPestañaActiva={setPestañaActiva}
        onLogout={onLogout}
        menuAbierto={menuAbierto}
        onCerrarMenu={() => setMenuAbierto(false)}
        mostrarBuscadorPacientes={true}
        mostrarRegistroPaciente={true}
      />
      <div className="lg:pl-56 min-w-0">
        <HeaderHospital
          usuario={usuario}
          onAbrirMenu={() => setMenuAbierto(true)}
          onLogout={onLogout}
          mostrarBuscador={false}
        />
        <main className="w-full pt-20 px-4 pb-8 lg:pt-24 lg:px-8 max-w-6xl mx-auto">
          {pestañaActiva === 'calendario' ? (
            <CalendarioSemanal />
          ) : pestañaActiva === 'registrar-paciente' ? (
            <RegistrarPaciente
              usuario={usuario}
              onVolver={() => setPestañaActiva('citas')}
            />
          ) : pestañaActiva === 'buscar-pacientes' ? (
            <div className="flex flex-col gap-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="font-headline text-xl sm:text-2xl font-bold text-on-surface tracking-tight">
                    Pacientes y Expedientes
                  </h1>
                  <p className="text-xs text-on-surface-muted mt-0.5">
                    Busca pacientes por nombre completo o ID, consulta su historial de citas y gestiona su alta o archivo.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPestañaActiva('citas')}
                  className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-outline-light text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                  <span>Volver a Citas</span>
                </button>
              </div>

              <BuscadorPacientes
                pacienteSeleccionado={pacienteSeleccionado}
                onSeleccionarPaciente={manejarSeleccionarPaciente}
                pacientesActualizados={pacientesActualizados}
              />

              {pacienteSeleccionado && (
                <div ref={expedienteRef} className="scroll-mt-20">
                  <ExpedientePaciente
                    key={pacienteSeleccionado.num_paciente}
                    identificadorPaciente={pacienteSeleccionado.num_paciente}
                    pacienteInicial={pacienteSeleccionado}
                    usuario={usuario}
                    onCerrar={() => setPacienteSeleccionado(null)}
                    onPacienteActualizado={manejarPacienteActualizado}
                  />
                </div>
              )}
            </div>
          ) : (
            <CitasDelDia
              onCambiarVista={onCambiarVista}
              usuario={usuario}
              onRegistrarPaciente={() => setPestañaActiva('registrar-paciente')}
              onVerExpediente={manejarSeleccionarPaciente}
            />
          )}
        </main>
      </div>
    </div>
  );
};

export default DashboardSecretaria;
