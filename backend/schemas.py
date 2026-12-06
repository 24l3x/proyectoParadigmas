from pydantic import BaseModel
from datetime import date, time
from typing import List, Optional
from uuid import UUID

class LoginRequest(BaseModel):
    correo: str
    contrasena: str

class CitaBase(BaseModel):
    fecha: date
    hora: time
    num_paciente: Optional[str] = None
    num_empleado_medico: Optional[str] = None
    creada_por_usuario: Optional[UUID] = None

class CitaCreate(CitaBase):
    num_paciente: str
    num_empleado_medico: str
    creada_por_usuario: UUID

class CancelarCitaRequest(BaseModel):
    mot_cancelacion: Optional[str] = "Cancelada por el usuario"

class EstadoCitaRequest(BaseModel):
    estado: str

class CitaResponse(CitaBase):
    num_cita: int
    estado: str
    mot_cancelacion: Optional[str] = None
    horas_restantes: Optional[float] = None
    cancelable: Optional[bool] = None
    nombre_paciente: Optional[str] = None
    nombre_medico: Optional[str] = None

    class Config:
        orm_mode = True
        from_attributes = True
        
class CheckInRequest(BaseModel):
    id_usuario: UUID


class PacienteCreate(BaseModel):
    nombre: str
    apellidos: str
    correo: str
    creada_por_usuario: UUID


class PacienteResponse(BaseModel):
    id_usuario: UUID
    num_paciente: str
    nombre: str
    apellidos: str
    correo: str
    rol: str
    estado: str
    estado_clinico: Optional[str] = None
    mensaje: Optional[str] = None

    class Config:
        orm_mode = True
        from_attributes = True


class CambiarContrasenaRequest(BaseModel):
    id_usuario: UUID
    contrasena_actual: str
    nueva_contrasena: str


<<<<<<< Updated upstream
class PacienteResumenResponse(BaseModel):
=======
class PacienteListItem(BaseModel):
>>>>>>> Stashed changes
    id_usuario: UUID
    num_paciente: str
    nombre: str
    apellidos: str
<<<<<<< Updated upstream
    nombre_completo: str
    correo: Optional[str] = None
    estado: str
    estado_clinico: Optional[str] = None
    activo: bool
    id_expediente: Optional[int] = None
    fecha_creacion_expediente: Optional[date] = None
    mensaje: Optional[str] = None
=======
    correo: Optional[str] = None
    estado_clinico: Optional[str] = None
    id_expediente: Optional[int] = None
>>>>>>> Stashed changes

    class Config:
        orm_mode = True
        from_attributes = True


<<<<<<< Updated upstream
class CitaHistorialResponse(BaseModel):
    num_cita: int
    fecha: date
    hora: time
    estado: str
    num_empleado_medico: Optional[str] = None
    nombre_medico: Optional[str] = None
    motivo: str
    mot_cancelacion: Optional[str] = None
    horas_restantes: Optional[float] = None
    cancelable: Optional[bool] = None

    class Config:
        orm_mode = True
        from_attributes = True


class PacienteHistorialResponse(BaseModel):
    paciente: PacienteResumenResponse
    citas_proximas: List[CitaHistorialResponse]
    citas_pasadas: List[CitaHistorialResponse]
    total_citas: int


class AltaPacienteRequest(BaseModel):
    motivo: Optional[str] = None
    id_usuario_asistente: Optional[UUID] = None
=======
class MedicamentoResponse(BaseModel):
    id_medicamento: int
    nombre_farmaco: str

    class Config:
        orm_mode = True
        from_attributes = True


class TratamientoInput(BaseModel):
    nombre_farmaco: str
    dosis: str
    frecuencia: str
    duracion: str


class TratamientoResponse(BaseModel):
    id_tratamiento: int
    id_medicamento: int
    nombre_farmaco: str
    dosis: Optional[str] = None
    frecuencia: Optional[str] = None
    duracion: Optional[str] = None


class RecetaCreate(BaseModel):
    id_usuario_medico: UUID
    num_paciente: str
    num_cita: Optional[int] = None
    sintomas_diagnostico: str
    mot_alta: Optional[str] = None
    tratamientos: List[TratamientoInput]


class RecetaResponse(BaseModel):
    id_consulta: int
    id_expediente: int
    num_cita: Optional[int] = None
    num_paciente: str
    nombre_paciente: str
    sintomas_diagnostico: str
    mot_alta: Optional[str] = None
    fecha_cita: Optional[date] = None
    hora_cita: Optional[time] = None
    nombre_medico: Optional[str] = None
    cita_actualizada: bool = False
    tratamientos: List[TratamientoResponse]
    mensaje: Optional[str] = None
>>>>>>> Stashed changes
