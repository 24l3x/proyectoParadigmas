from datetime import datetime
import re
import secrets
import string
import uuid
from sqlalchemy import Column, Integer, String, Date, Time, ForeignKey, func, case, or_, and_
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import declarative_base, relationship, Session
from sqlalchemy.sql import text

Base = declarative_base()

class Usuario(Base):
    __tablename__ = 'usuario'
    id_usuario = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    nombre = Column(String, nullable=False)
    apellidos = Column(String, nullable=False)
    contrasena = Column(String, nullable=False)
    rol = Column(String, nullable=False)
    estado = Column(String, nullable=False)
    correo = Column(String)
    
    __mapper_args__ = {
        'polymorphic_on': case(
            (func.lower(rol).in_(['secretaria', 'asistente']), 'secretaria'),
            (func.lower(rol).in_(['doctor', 'medico', 'médico']), 'doctor'),
            else_=func.lower(rol)
        ),
        'polymorphic_identity': 'usuario'
    }

    def validarContrasena(self, password_input: str) -> bool: 
        return self.contrasena == password_input

    @staticmethod
    def validarEstructuraContrasena(contrasena: str) -> bool:
        if not contrasena or len(contrasena) < 8:
            return False
        tiene_mayuscula = bool(re.search(r"[A-Z]", contrasena))
        tiene_minuscula = bool(re.search(r"[a-z]", contrasena))
        tiene_numero = bool(re.search(r"\d", contrasena))
        tiene_especial = bool(re.search(r"[!@#$%^&*]", contrasena))
        return tiene_mayuscula and tiene_minuscula and tiene_numero and tiene_especial

    def cambiarContrasena(self, db: Session, contrasena_actual: str, nueva_contrasena: str):
        if not self.validarContrasena(contrasena_actual):
            raise ValueError("La contraseña actual es incorrecta.")
        if not self.validarEstructuraContrasena(nueva_contrasena):
            raise ValueError(
                "La nueva contraseña debe tener mínimo 8 caracteres, al menos 1 mayúscula, 1 minúscula, 1 número y 1 carácter especial (!@#$%^&*)."
            )
        if nueva_contrasena == contrasena_actual:
            raise ValueError("La nueva contraseña debe ser diferente a la contraseña actual.")
        self.contrasena = nueva_contrasena
        db.commit()
        db.refresh(self)
        return True

    @classmethod
    def iniciarSesion(cls, db: Session, correo_input: str, contrasena_input: str):
        correo_limpio = (correo_input or "").strip()
        user = db.query(cls).filter(func.lower(cls.correo) == correo_limpio.lower()).first()
        if not user:
            row = db.execute(
                text("SELECT id_usuario, nombre, apellidos, contrasena, rol, estado, correo FROM usuario WHERE lower(correo) = lower(:correo)"),
                {"correo": correo_limpio}
            ).mappings().first()
            if row and row["contrasena"] == contrasena_input:
                rol_str = (row["rol"] or "").lower().strip()
                if rol_str in ("secretaria", "asistente"):
                    return Asistente(
                        id_usuario=row["id_usuario"],
                        nombre=row["nombre"],
                        apellidos=row["apellidos"],
                        contrasena=row["contrasena"],
                        rol=row["rol"],
                        estado=row["estado"],
                        correo=row["correo"]
                    )
                if rol_str in ("doctor", "medico", "médico"):
                    return Medico(
                        id_usuario=row["id_usuario"],
                        nombre=row["nombre"],
                        apellidos=row["apellidos"],
                        contrasena=row["contrasena"],
                        rol=row["rol"],
                        estado=row["estado"],
                        correo=row["correo"]
                    )
                return Usuario(
                    id_usuario=row["id_usuario"],
                    nombre=row["nombre"],
                    apellidos=row["apellidos"],
                    contrasena=row["contrasena"],
                    rol=row["rol"],
                    estado=row["estado"],
                    correo=row["correo"]
                )
        if user and user.validarContrasena(contrasena_input):
            return user
        return None

class Paciente(Usuario):
    __tablename__ = 'paciente'
    id_usuario = Column(UUID(as_uuid=True), ForeignKey('usuario.id_usuario'), primary_key=True)
    num_paciente = Column(String, unique=True, nullable=False) # Equivale a id_paciente del UML
    estado_clinico = Column(String)
    
    citas_como_paciente = relationship("Cita", foreign_keys="[Cita.num_paciente]", back_populates="paciente_obj")
    expedientes = relationship("Expediente", foreign_keys="[Expediente.num_paciente]", back_populates="paciente_obj")

    __mapper_args__ = {
        'polymorphic_identity': 'paciente'
    }

    def agendarCita(self, db: Session, fecha, hora, num_medico):
        if not self.activo:
            raise ValueError("No se puede agendar cita: el paciente se encuentra dado de alta / archivado.")
        nueva_cita = Cita(
            fecha=fecha,
            hora=hora,
            num_paciente=self.num_paciente,
            num_empleado_medico=num_medico,
            creada_por_usuario=self.id_usuario
        )
        return nueva_cita.agendar(db)

    @property
    def activo(self) -> bool:
        return (self.estado or "").strip().lower() not in (
            "dado de alta",
            "dado_de_alta",
            "archivado",
            "inactivo",
        )

    @property
    def nombre_completo(self) -> str:
        return f"{self.nombre or ''} {self.apellidos or ''}".strip()

    def darDeAlta(self, db: Session, motivo: str = None):
        if not self.activo:
            raise ValueError("El paciente ya se encuentra dado de alta / archivado.")
        cita_en_consulta = db.query(Cita).filter(
            Cita.num_paciente == self.num_paciente,
            func.lower(Cita.estado) == "en consulta",
        ).first()
        if cita_en_consulta:
            raise ValueError(
                f"No se puede dar de alta al paciente mientras la cita #{cita_en_consulta.num_cita} está 'En consulta'."
            )
        self.estado = "Dado de alta"
        motivo_limpio = (motivo or "").strip()
        self.estado_clinico = f"Dado de alta — {motivo_limpio}" if motivo_limpio else "Dado de alta"
        db.commit()
        db.refresh(self)
        return self


class Empleado(Usuario):
    __tablename__ = 'empleado'
    id_usuario = Column(UUID(as_uuid=True), ForeignKey('usuario.id_usuario'), primary_key=True)
    num_empleado = Column(String, unique=True, nullable=False)
    telefono = Column(String)
    lugar_asignado = None

    __mapper_args__ = {
        'polymorphic_identity': 'empleado'
    }

    def editarPerfil(self):
        pass


class Medico(Empleado):
    especialidad = None

    __mapper_args__ = {
        'polymorphic_identity': 'doctor'
    }

    citas_atendidas = relationship("Cita", foreign_keys="[Cita.num_empleado_medico]", back_populates="medico_obj")

    def iniciarConsulta(self, db: Session, num_cita: int):
        cita = db.query(Cita).filter(Cita.num_cita == num_cita).first()
        if not cita:
            raise ValueError("Cita no encontrada.")
        estado_norm = (cita.estado or "").strip().lower()
        if estado_norm == "pendiente":
            raise ValueError(
                "El paciente aún no ha realizado Check-In en recepción (estado actual: Pendiente)."
            )
        if estado_norm == "en consulta":
            raise ValueError("Esta cita ya se encuentra en consulta.")
        if estado_norm != "en sala":
            raise ValueError(
                f"Solo se puede iniciar consulta a citas en estado 'En sala' (estado actual: {cita.estado})."
            )
        cita.estado = "En consulta"
        db.commit()
        db.refresh(cita)
        return cita

    def finalizarConsulta(self, db: Session, num_cita: int):
        cita = db.query(Cita).filter(Cita.num_cita == num_cita).first()
        if not cita:
            raise ValueError("Cita no encontrada.")
        if (cita.estado or "").strip().lower() != "en consulta":
            raise ValueError(
                "Solo se pueden finalizar citas que se encuentren en estado 'En consulta'."
            )
        cita.estado = "Atendido"
        db.commit()
        db.refresh(cita)
        return cita

    def recetarTratamiento(
        self,
        db: Session,
        num_paciente: str,
        sintomas_diagnostico: str,
        tratamientos: list,
        num_cita: int = None,
        mot_alta: str = None,
    ):
        num_pac_limpio = (num_paciente or "").strip()
        diagnostico_limpio = (sintomas_diagnostico or "").strip()
        mot_alta_limpio = (mot_alta or "").strip() or None

        if not num_pac_limpio:
            raise ValueError("Debes seleccionar un paciente para emitir la receta.")
        if num_cita is None:
            raise ValueError(
                "Solo se pueden emitir recetas médicas durante una consulta activa."
            )
        if not diagnostico_limpio:
            raise ValueError("El diagnóstico y notas clínicas son obligatorios.")
        if not tratamientos or len(tratamientos) == 0:
            raise ValueError("Debes agregar al menos un medicamento al tratamiento.")

        paciente = db.query(Paciente).filter(
            Paciente.num_paciente.ilike(num_pac_limpio)
        ).first()
        if not paciente:
            raise ValueError(f"No se encontró el paciente '{num_pac_limpio}' en la base de datos.")

        cita = db.query(Cita).filter(Cita.num_cita == num_cita).first()
        if not cita:
            raise ValueError(f"No se encontró la cita #{num_cita} en la base de datos.")
        if (cita.num_paciente or "").strip().lower() != paciente.num_paciente.lower():
            raise ValueError("La cita seleccionada no corresponde al paciente indicado.")
        if (cita.estado or "").strip().lower() != "en consulta":
            raise ValueError(
                "Solo se pueden emitir recetas médicas cuando la cita está 'En consulta'. Inicia la consulta primero."
            )

        expediente = db.query(Expediente).filter(
            Expediente.num_paciente == paciente.num_paciente
        ).order_by(Expediente.id_expediente.asc()).first()

        if not expediente:
            expediente = Expediente(num_paciente=paciente.num_paciente)
            db.add(expediente)
            db.flush()

        nueva_consulta = Consulta(
            num_cita=cita.num_cita if cita else None,
            id_expediente=expediente.id_expediente,
            sintomas_diagnostico=diagnostico_limpio,
            mot_alta=mot_alta_limpio,
        )
        db.add(nueva_consulta)
        db.flush()

        for item in tratamientos:
            nombre_med = (item.nombre_farmaco if hasattr(item, "nombre_farmaco") else item.get("nombre_farmaco", "")).strip()
            dosis = (item.dosis if hasattr(item, "dosis") else item.get("dosis", "")).strip()
            frecuencia = (item.frecuencia if hasattr(item, "frecuencia") else item.get("frecuencia", "")).strip()
            duracion = (item.duracion if hasattr(item, "duracion") else item.get("duracion", "")).strip()

            if not nombre_med:
                raise ValueError("Todos los medicamentos deben incluir el nombre del fármaco.")
            if not dosis or not frecuencia or not duracion:
                raise ValueError(f"Completa dosis, frecuencia y duración para '{nombre_med}'.")

            medicamento = db.query(Medicamento).filter(
                func.lower(Medicamento.nombre_farmaco) == nombre_med.lower()
            ).first()
            if not medicamento:
                medicamento = Medicamento(nombre_farmaco=nombre_med)
                db.add(medicamento)
                db.flush()

            nuevo_tratamiento = Tratamiento(
                id_consulta=nueva_consulta.id_consulta,
                id_medicamento=medicamento.id_medicamento,
                dosis=dosis,
                frecuencia=frecuencia,
                duracion=duracion,
            )
            db.add(nuevo_tratamiento)

        if cita and (cita.estado or "").lower() not in ("atendido", "cancelada"):
            cita.estado = "Atendido"

        db.commit()
        db.refresh(nueva_consulta)
        return nueva_consulta


class Asistente(Empleado):
    __mapper_args__ = {
        'polymorphic_identity': 'secretaria'
    }

    def buscarPaciente(self, db: Session, num_paciente_ingresado: str):
        if not num_paciente_ingresado:
            return None
        criterio = num_paciente_ingresado.strip()
        paciente = db.query(Paciente).filter(
            Paciente.num_paciente.ilike(criterio)
        ).first()
        if not paciente:
            resultados = self.buscarPacientes(db, criterio, limite=1)
            paciente = resultados[0] if resultados else None
        return paciente

    def buscarPacientes(self, db: Session, criterio: str, limite: int = 25):
        criterio_limpio = (criterio or "").strip()
        if not criterio_limpio:
            return []

        patron = f"%{criterio_limpio}%"
        nombre_completo_expr = func.concat(Paciente.nombre, ' ', Paciente.apellidos)
        condiciones = [
            Paciente.num_paciente.ilike(patron),
            Paciente.nombre.ilike(patron),
            Paciente.apellidos.ilike(patron),
            nombre_completo_expr.ilike(patron),
        ]

        tokens = [t for t in re.split(r"\s+", criterio_limpio) if t]
        if len(tokens) > 1:
            condiciones.append(
                and_(*[
                    or_(
                        Paciente.nombre.ilike(f"%{token}%"),
                        Paciente.apellidos.ilike(f"%{token}%"),
                        Paciente.num_paciente.ilike(f"%{token}%"),
                    )
                    for token in tokens
                ])
            )

        try:
            uuid_buscado = uuid.UUID(criterio_limpio)
            condiciones.append(Paciente.id_usuario == uuid_buscado)
        except ValueError:
            pass

        orden_coincidencia = case(
            (func.lower(Paciente.num_paciente) == criterio_limpio.lower(), 0),
            (Paciente.num_paciente.ilike(f"{criterio_limpio}%"), 1),
            else_=2,
        )
        orden_activo = case(
            (func.lower(Paciente.estado).in_(["dado de alta", "dado_de_alta", "archivado", "inactivo"]), 1),
            else_=0,
        )

        return (
            db.query(Paciente)
            .filter(or_(*condiciones))
            .order_by(orden_coincidencia.asc(), orden_activo.asc(), Paciente.nombre.asc(), Paciente.apellidos.asc())
            .limit(limite)
            .all()
        )

    def obtenerPacientePorIdentificador(self, db: Session, identificador: str):
        identificador_limpio = (identificador or "").strip()
        if not identificador_limpio:
            return None

        paciente = db.query(Paciente).filter(
            Paciente.num_paciente.ilike(identificador_limpio)
        ).first()
        if paciente:
            return paciente

        try:
            uuid_buscado = uuid.UUID(identificador_limpio)
            return db.query(Paciente).filter(Paciente.id_usuario == uuid_buscado).first()
        except ValueError:
            return None

    def agendarCita(self, db: Session, fecha, hora, num_paciente_ingresado, num_medico):
        paciente = self.buscarPaciente(db, num_paciente_ingresado)
        if not paciente:
            return None
        if not paciente.activo:
            raise ValueError(
                f"No se puede agendar cita: el paciente '{paciente.num_paciente}' se encuentra dado de alta / archivado."
            )

        nueva_cita = Cita(
            fecha=fecha,
            hora=hora,
            num_paciente=paciente.num_paciente,
            num_empleado_medico=num_medico,
            creada_por_usuario=self.id_usuario 
        )
        return nueva_cita.agendar(db)

    def hacerCheckIn(self, db: Session, num_cita: int):
        cita = db.query(Cita).filter(Cita.num_cita == num_cita).first()
        if not cita:
            raise ValueError("Cita no encontrada.")
        if (cita.estado or "").lower() != "pendiente":
            raise ValueError("Solo se puede hacer check-in a citas en estado 'Pendiente'.")
        
        cita.estado = "En sala"
        db.commit()
        db.refresh(cita)
        return cita

    @staticmethod
    def generarContrasenaSegura(longitud: int = 8) -> str:
        mayusculas = string.ascii_uppercase
        minusculas = string.ascii_lowercase
        digitos = string.digits
        especiales = "!@#$%^&*"

        caracteres = [
            secrets.choice(mayusculas),
            secrets.choice(minusculas),
            secrets.choice(digitos),
            secrets.choice(especiales),
        ]
        pool = mayusculas + minusculas + digitos + especiales
        while len(caracteres) < longitud:
            caracteres.append(secrets.choice(pool))

        secrets.SystemRandom().shuffle(caracteres)
        return "".join(caracteres)

    @staticmethod
    def generarSiguienteNumPaciente(db: Session, base_minima: int = 5) -> str:
        registros = db.query(Paciente.num_paciente).filter(
            Paciente.num_paciente.ilike("PAC-%")
        ).all()

        max_num = base_minima
        for (num_pac,) in registros:
            if not num_pac:
                continue
            coincidencia = re.fullmatch(r"PAC-(\d+)", num_pac.strip(), re.IGNORECASE)
            if coincidencia:
                valor = int(coincidencia.group(1))
                if valor > max_num:
                    max_num = valor

        return f"PAC-{max_num + 1:03d}"

    def registrarPaciente(self, db: Session, nombre: str, apellidos: str, correo: str):
        nombre_limpio = (nombre or "").strip()
        apellidos_limpios = (apellidos or "").strip()
        correo_limpio = (correo or "").strip().lower()

        if not nombre_limpio or not apellidos_limpios or not correo_limpio:
            raise ValueError("Nombre, apellidos y correo electrónico son obligatorios.")

        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", correo_limpio):
            raise ValueError("Ingresa un correo electrónico válido.")

        existente = db.query(Usuario).filter(
            func.lower(Usuario.correo) == correo_limpio
        ).first()
        if existente:
            raise ValueError("Ya existe un usuario registrado con ese correo electrónico.")

        contrasena_generada = self.generarContrasenaSegura(8)
        num_paciente = self.generarSiguienteNumPaciente(db, base_minima=5)

        nuevo_paciente = Paciente(
            id_usuario=uuid.uuid4(),
            nombre=nombre_limpio,
            apellidos=apellidos_limpios,
            correo=correo_limpio,
            contrasena=contrasena_generada,
            rol="paciente",
            estado="Activo",
            num_paciente=num_paciente,
            estado_clinico="Estable",
        )

        db.add(nuevo_paciente)
        db.commit()
        db.refresh(nuevo_paciente)
        return nuevo_paciente, contrasena_generada


class Admin(Empleado):
    __mapper_args__ = {
        'polymorphic_identity': 'admin'
    }

    
    def crearUsuario(self):
        pass

    def eliminarUsuario(self):
        pass


class Cita(Base):
    __tablename__ = 'cita'
    num_cita = Column(Integer, primary_key=True, autoincrement=True)
    fecha = Column(Date, nullable=False)
    hora = Column(Time, nullable=False)
    estado = Column(String, nullable=False)
    mot_cancelacion = Column(String)
    num_paciente = Column(String, ForeignKey('paciente.num_paciente'))
    num_empleado_medico = Column(String, ForeignKey('empleado.num_empleado'))
    creada_por_usuario = Column(UUID(as_uuid=True), ForeignKey('usuario.id_usuario'))

    paciente_obj = relationship("Paciente", foreign_keys=[num_paciente], back_populates="citas_como_paciente")
    medico_obj = relationship("Medico", foreign_keys=[num_empleado_medico], back_populates="citas_atendidas")
    creador_obj = relationship("Usuario", foreign_keys=[creada_por_usuario])

    def obtenerFechaHora(self) -> datetime:
        return datetime.combine(self.fecha, self.hora)

    def horasRestantes(self) -> float:
        ahora = datetime.now()
        diferencia = self.obtenerFechaHora() - ahora
        return diferencia.total_seconds() / 3600.0

    def puedeAgendarse(self) -> bool:
        return self.horasRestantes() >= 2.0

    def puedeCancelarse(self) -> bool:
        if (self.estado or "").strip().lower() in (
            "cancelada",
            "atendido",
            "atendida",
            "completada",
            "en sala",
            "en consulta",
        ):
            return False
        return self.horasRestantes() >= 48.0

    @property
    def horas_restantes(self) -> float:
        return round(self.horasRestantes(), 2)

    @property
    def cancelable(self) -> bool:
        return self.puedeCancelarse()

    @property
    def nombre_paciente(self) -> str:
        if self.paciente_obj:
            return f"{self.paciente_obj.nombre} {self.paciente_obj.apellidos}".strip()
        return self.num_paciente or "Paciente"

    @property
    def nombre_medico(self) -> str:
        if self.medico_obj:
            return f"Dr. {self.medico_obj.nombre} {self.medico_obj.apellidos}".strip()
        mapa_medicos = {
            "EMP-001": "Dr. Alejandro Ruiz",
            "EMP-002": "Dra. Valeria Salas",
            "EMP-003": "Dr. Fernando Castro"
        }
        return mapa_medicos.get(self.num_empleado_medico, f"Médico ({self.num_empleado_medico})")

    def agendar(self, db: Session):
        if not self.puedeAgendarse():
            raise ValueError("Solo se pueden agendar citas con al menos 2 horas de anticipación.")
        self.estado = "Pendiente"
        db.add(self)
        db.commit()
        db.refresh(self)
        return self

    def cancelar(self, db: Session, motivo: str = "Cancelada por el usuario", force: bool = False):
        if not force and not self.puedeCancelarse():
            raise ValueError("Solo se pueden cancelar citas con 48 horas o más de anticipación.")
        self.estado = "Cancelada"
        self.mot_cancelacion = motivo
        db.commit()
        db.refresh(self)
        return self


class Expediente(Base):
    __tablename__ = 'expediente'
    id_expediente = Column(Integer, primary_key=True, autoincrement=True)
    num_paciente = Column(String, ForeignKey('paciente.num_paciente'))
    fecha_creacion = Column(Date, server_default=func.current_date())

    paciente_obj = relationship("Paciente", foreign_keys=[num_paciente], back_populates="expedientes")
    consultas = relationship("Consulta", back_populates="expediente_obj")


class Consulta(Base):
    __tablename__ = 'consulta'
    id_consulta = Column(Integer, primary_key=True, autoincrement=True)
    num_cita = Column(Integer, ForeignKey('cita.num_cita'), nullable=True)
    id_expediente = Column(Integer, ForeignKey('expediente.id_expediente'))
    sintomas_diagnostico = Column(String)
    mot_alta = Column(String)

    cita_obj = relationship("Cita", foreign_keys=[num_cita])
    expediente_obj = relationship("Expediente", foreign_keys=[id_expediente], back_populates="consultas")
    tratamientos = relationship("Tratamiento", back_populates="consulta_obj", cascade="all, delete-orphan")


class Medicamento(Base):
    __tablename__ = 'medicamento'
    id_medicamento = Column(Integer, primary_key=True, autoincrement=True)
    nombre_farmaco = Column(String, nullable=False)


class Tratamiento(Base):
    __tablename__ = 'tratamiento'
    id_tratamiento = Column(Integer, primary_key=True, autoincrement=True)
    id_consulta = Column(Integer, ForeignKey('consulta.id_consulta'))
    id_medicamento = Column(Integer, ForeignKey('medicamento.id_medicamento'))
    dosis = Column(String)
    frecuencia = Column(String)
    duracion = Column(String)

    consulta_obj = relationship("Consulta", foreign_keys=[id_consulta], back_populates="tratamientos")
    medicamento_obj = relationship("Medicamento", foreign_keys=[id_medicamento])

