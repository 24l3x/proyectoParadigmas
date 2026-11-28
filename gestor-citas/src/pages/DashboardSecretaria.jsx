import React, { useState } from 'react';
import SidebarHospital from '../components/SidebarHospital';
import HeaderHospital from '../components/HeaderHospital';
import CitasDelDia from '../components/CitasDelDia';
import CalendarioSemanal from '../components/CalendarioSemanal';
import RegistrarPaciente from '../components/RegistrarPaciente';

const DashboardSecretaria = ({ usuario, onCambiarVista, onLogout }) => {
  const [pestañaActiva, setPestañaActiva] = useState('citas');
  const [menuAbierto, setMenuAbierto] = useState(false);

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
        <HeaderHospital usuario={usuario} onAbrirMenu={() => setMenuAbierto(true)} />
        <main className="w-full pt-20 px-4 pb-8 lg:pt-24 lg:px-8 max-w-6xl mx-auto">
          {pestañaActiva === 'calendario' ? (
            <CalendarioSemanal />
          ) : pestañaActiva === 'registrar-paciente' ? (
            <RegistrarPaciente
              usuario={usuario}
              onVolver={() => setPestañaActiva('citas')}
            />
          ) : (
            <CitasDelDia
              onCambiarVista={onCambiarVista}
              usuario={usuario}
              onRegistrarPaciente={() => setPestañaActiva('registrar-paciente')}
            />
          )}
        </main>
      </div>
    </div>
  );
};

export default DashboardSecretaria;