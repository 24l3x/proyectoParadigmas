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
        mostrarRegistroPaciente={true}
      />
      <div className="lg:pl-56 min-w-0">
        <HeaderHospital
          usuario={usuario}
          onAbrirMenu={() => setMenuAbierto(true)}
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
          ) : (
            <div className="flex flex-col gap-6">
              {/* Buscador prominente en la parte superior del dashboard del asistente */}
              <BuscadorPacientes
                pacienteSeleccionado={pacienteSeleccionado}
                onSeleccionarPaciente={manejarSeleccionarPaciente}
                pacientesActualizados={pacientesActualizados}
              />

              {/* Vista detallada de expediente e historial del paciente seleccionado */}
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

              <CitasDelDia
                onCambiarVista={onCambiarVista}
                usuario={usuario}
                onRegistrarPaciente={() => setPestañaActiva('registrar-paciente')}
                onVerExpediente={manejarSeleccionarPaciente}
              />
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default DashboardSecretaria;
