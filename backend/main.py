from datetime import datetime, timedelta
import os
from pathlib import Path
import secrets
from typing import List, Optional
from fastapi import FastAPI, Depends, HTTPException, Query, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, joinedload
from sqlalchemy.sql import text
import models, schemas
from database import engine, get_db
from email_service import ServicioCorreo

app = FastAPI(title="Clínica DOMA API")

_allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
_allowed_origins = [origin.strip() for origin in _allowed_origins_env.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "Clínica DOMA API"}

@app.post("/api/login")
def login(req: schemas.LoginRequest, db: Session = Depends(get_db)):
    # Doble comprobación de estructura en el backend (CU 12)
    if not models.Usuario.validarEstructuraCorreo(req.correo) or not models.Usuario.validarEstructuraContrasena(req.contrasena):
        raise HTTPException(
            status_code=400,
            detail="El correo o la contraseña no cumplen con el formato de seguridad requerido.",
        )

    user = models.Usuario.iniciarSesion(db, req.correo, req.contrasena)
    
    if not user:
        raise HTTPException(status_code=401, detail="Credenciales inválidas")

    if (user.estado or "").strip().lower() == "inactivo":
        raise HTTPException(
            status_code=403,
            detail="Tu cuenta se encuentra inactiva. Contacta al administrador de Clínica DOMA.",
        )
    
    rol_normalizado = user.rol.lower().strip()
    if rol_normalizado in ("asistente", "secretaria"):
        rol_normalizado = "secretaria"
    elif rol_normalizado in ("doctor", "medico", "médico"):
        rol_normalizado = "doctor"
    elif rol_normalizado in ("admin", "administrador"):
        rol_normalizado = "admin"

    num_paciente = None
    num_empleado = None

    # Consulta segura por tabla secundaria para evitar KeyError en cargas diferidas
    # cuando un usuario en public.usuario no tiene registro en paciente/empleado
    paciente_tbl = models.Paciente.__table__
    empleado_tbl = models.Empleado.__table__

    num_paciente = db.execute(
        select(paciente_tbl.c.num_paciente).where(paciente_tbl.c.id_usuario == user.id_usuario)
    ).scalar_one_or_none()

    num_empleado = db.execute(
        select(empleado_tbl.c.num_empleado).where(empleado_tbl.c.id_usuario == user.id_usuario)
    ).scalar_one_or_none()
        
    return {
        "mensaje": "Éxito", 
        "rol": rol_normalizado, 
        "nombre": user.nombre,
        "apellidos": user.apellidos,
        "id_usuario": str(user.id_usuario),
        "num_paciente": num_paciente,
        "num_empleado": num_empleado,
    }


@app.put("/api/usuarios/cambiar-contrasena")
def cambiar_contrasena(req: schemas.CambiarContrasenaRequest, db: Session = Depends(get_db)):
    usuario = db.query(models.Usuario).filter(
        models.Usuario.id_usuario == req.id_usuario
    ).first()

    if not usuario:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")

    try:
        usuario.cambiarContrasena(db, req.contrasena_actual, req.nueva_contrasena)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    return {"mensaje": "Contraseña actualizada exitosamente."}


# Almacenamiento en memoria de códigos temporales de recuperación (10 min de vigencia)
_codigos_recuperacion: dict = {}


@app.post("/api/usuarios/recuperar-contrasena/solicitar")
def solicitar_recuperacion_contrasena(
    req: schemas.SolicitarRecuperacionRequest,
    db: Session = Depends(get_db),
):
    correo_limpio = (req.correo or "").strip().lower()
    if not models.Usuario.validarEstructuraCorreo(correo_limpio):
        raise HTTPException(
            status_code=400,
            detail="Ingresa un correo electrónico válido.",
        )

    usuario_tbl = models.Usuario.__table__
    row = db.execute(
        select(
            usuario_tbl.c.id_usuario,
            usuario_tbl.c.nombre,
            usuario_tbl.c.apellidos,
            usuario_tbl.c.estado,
            usuario_tbl.c.correo,
        ).where(func.lower(usuario_tbl.c.correo) == correo_limpio)
    ).mappings().first()

    if not row:
        raise HTTPException(
            status_code=404,
            detail="No encontramos una cuenta registrada con ese correo electrónico.",
        )

    if (row["estado"] or "").strip().lower() == "inactivo":
        raise HTTPException(
            status_code=403,
            detail="Tu cuenta se encuentra inactiva. Contacta al administrador de Clínica DOMA.",
        )

    codigo = f"{secrets.randbelow(900000) + 100000}"
    _codigos_recuperacion[correo_limpio] = {
        "codigo": codigo,
        "id_usuario": row["id_usuario"],
        "expira": datetime.now() + timedelta(minutes=10),
    }

    nombre_completo = f"{row['nombre']} {row['apellidos']}".strip()
    servicio_correo = ServicioCorreo()
    enviado = servicio_correo.enviar_codigo_recuperacion(
        destinatario=row["correo"],
        nombre_usuario=nombre_completo,
        codigo=codigo,
    )

    if enviado:
        return {
            "mensaje": f"Enviamos un código de verificación de 6 dígitos a {row['correo']}. Revisa tu bandeja de entrada o spam.",
            "enviado_por_correo": True,
        }

    return {
        "mensaje": "Generamos tu código de verificación (el envío por correo SMTP no está activo en este entorno).",
        "enviado_por_correo": False,
        "codigo_temporal": codigo,
    }


@app.post("/api/usuarios/recuperar-contrasena/restablecer")
def restablecer_contrasena(
    req: schemas.RestablecerContrasenaRequest,
    db: Session = Depends(get_db),
):
    correo_limpio = (req.correo or "").strip().lower()
    codigo_ingresado = (req.codigo or "").strip()
    registro = _codigos_recuperacion.get(correo_limpio)

    if not registro:
        raise HTTPException(
            status_code=400,
            detail="No hay una solicitud de recuperación activa para este correo. Solicita un código nuevo.",
        )

    if datetime.now() > registro["expira"]:
        _codigos_recuperacion.pop(correo_limpio, None)
        raise HTTPException(
            status_code=400,
            detail="El código de verificación ha expirado. Solicita uno nuevo.",
        )

    if codigo_ingresado != registro["codigo"]:
        raise HTTPException(
            status_code=400,
            detail="El código de verificación es incorrecto.",
        )

    if not models.Usuario.validarEstructuraContrasena(req.nueva_contrasena):
        raise HTTPException(
            status_code=400,
            detail="La nueva contraseña debe tener mínimo 8 caracteres, al menos 1 mayúscula, 1 minúscula, 1 número y 1 carácter especial (!@#$%^&*).",
        )

    usuario_tbl = models.Usuario.__table__
    db.execute(
        usuario_tbl.update()
        .where(usuario_tbl.c.id_usuario == registro["id_usuario"])
        .values(contrasena=req.nueva_contrasena)
    )
    db.commit()
    _codigos_recuperacion.pop(correo_limpio, None)

    return {
        "mensaje": "Tu contraseña ha sido restablecida exitosamente. Ya puedes iniciar sesión.",
    }


@app.get("/api/medicos", response_model=List[schemas.MedicoItem])
def listar_medicos(db: Session = Depends(get_db)):
    usuario_tbl = models.Usuario.__table__
    empleado_tbl = models.Empleado.__table__
    rows = db.execute(
        select(
            empleado_tbl.c.num_empleado,
            usuario_tbl.c.nombre,
            usuario_tbl.c.apellidos,
            usuario_tbl.c.estado,
        )
        .join(empleado_tbl, empleado_tbl.c.id_usuario == usuario_tbl.c.id_usuario)
        .where(func.lower(usuario_tbl.c.rol).in_(["doctor", "medico", "médico"]))
        .order_by(empleado_tbl.c.num_empleado.asc())
    ).mappings().all()

    medicos = []
    for idx, r in enumerate(rows):
        if (r["estado"] or "").strip().lower() == "inactivo":
            continue
        nombre_full = f"Dr. {r['nombre']} {r['apellidos']}".strip()
        medicos.append(
            schemas.MedicoItem(
                num_empleado=r["num_empleado"],
                nombre=nombre_full,
                especialidad="Medicina General",
                consultorio=f"Consultorio {101 + idx}",
            )
        )
    return medicos


def _construir_resumen_paciente(
    paciente: models.Paciente,
    expediente: Optional[models.Expediente] = None,
    mensaje: Optional[str] = None,
) -> schemas.PacienteResumenResponse:
    return schemas.PacienteResumenResponse(
        id_usuario=paciente.id_usuario,
        num_paciente=paciente.num_paciente,
        nombre=paciente.nombre,
        apellidos=paciente.apellidos,
        nombre_completo=paciente.nombre_completo,
        correo=paciente.correo,
        estado=paciente.estado,
        estado_clinico=paciente.estado_clinico,
        activo=paciente.activo,
        id_expediente=expediente.id_expediente if expediente else None,
        fecha_creacion_expediente=expediente.fecha_creacion if expediente else None,
        mensaje=mensaje,
    )


@app.get("/api/pacientes/buscar", response_model=List[schemas.PacienteResumenResponse])
def buscar_pacientes_lista(
    q: str = Query(..., min_length=1, description="Nombre completo o número/ID del paciente"),
    limite: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
):
    criterio = q.strip()
    if not criterio:
        return []
    asistente = models.Asistente()
    pacientes = asistente.buscarPacientes(db, criterio, limite=limite)
    return [_construir_resumen_paciente(p) for p in pacientes]

@app.get("/api/pacientes", response_model=List[schemas.PacienteListItem])
def listar_pacientes(
    num_empleado_medico: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    query = (
        db.query(models.Paciente)
        .options(joinedload(models.Paciente.expedientes))
    )
    if num_empleado_medico:
        med_norm = num_empleado_medico.strip().lower()
        nums_pacientes_asignados = (
            select(models.Cita.num_paciente)
            .where(func.lower(models.Cita.num_empleado_medico) == med_norm)
            .distinct()
        )
        query = query.filter(models.Paciente.num_paciente.in_(nums_pacientes_asignados))

    pacientes = query.order_by(models.Paciente.num_paciente.asc()).all()
    resultado = []
    for p in pacientes:
        expediente_principal = (
            min(p.expedientes, key=lambda e: e.id_expediente)
            if p.expedientes
            else None
        )
        resultado.append(_construir_resumen_paciente(p, expediente=expediente_principal))
    return resultado


@app.get("/api/pacientes/buscar/{criterio}")
def buscar_paciente(criterio: str, db: Session = Depends(get_db)):
    asistente = models.Asistente()
    paciente = asistente.buscarPaciente(db, criterio)
    if not paciente:
        raise HTTPException(status_code=404, detail=f"No se encontró el paciente '{criterio}' en la base de datos.")
    return {
        "id_usuario": str(paciente.id_usuario),
        "num_paciente": paciente.num_paciente,
        "nombre": paciente.nombre,
        "apellidos": paciente.apellidos,
        "nombre_completo": paciente.nombre_completo,
        "correo": paciente.correo,
        "estado": paciente.estado,
        "estado_clinico": paciente.estado_clinico,
        "activo": paciente.activo,
    }


@app.get("/api/pacientes/{identificador}/historial", response_model=schemas.PacienteHistorialResponse)
def obtener_historial_paciente(identificador: str, db: Session = Depends(get_db)):
    asistente = models.Asistente()
    paciente = asistente.obtenerPacientePorIdentificador(db, identificador)
    if not paciente:
        raise HTTPException(status_code=404, detail=f"Paciente '{identificador}' no encontrado.")

    citas = (
        db.query(models.Cita)
        .filter(models.Cita.num_paciente == paciente.num_paciente)
        .order_by(models.Cita.fecha.asc(), models.Cita.hora.asc())
        .all()
    )

    for cita in citas:
        if (cita.estado or "").lower() == "pendiente" and cita.horasRestantes() < 0:
            cita.cancelar(db, motivo="Cancelada automáticamente (No se presentó)", force=True)

    expediente = None
    consultas_por_cita = {}
    try:
        expediente = (
            db.query(models.Expediente)
            .filter(models.Expediente.num_paciente == paciente.num_paciente)
            .order_by(models.Expediente.id_expediente.asc())
            .first()
        )
        nums_citas = [c.num_cita for c in citas]
        if nums_citas:
            consultas = (
                db.query(models.Consulta)
                .filter(models.Consulta.num_cita.in_(nums_citas))
                .order_by(models.Consulta.id_consulta.asc())
                .all()
            )
            consultas_por_cita = {con.num_cita: con for con in consultas}
    except SQLAlchemyError:
        db.rollback()

    estados_finalizados = {"cancelada", "atendido", "atendida", "completada"}
    estados_en_curso = {"en sala", "en espera", "en consulta"}
    citas_proximas: List[schemas.CitaHistorialResponse] = []
    citas_pasadas: List[schemas.CitaHistorialResponse] = []

    for cita in citas:
        estado_norm = (cita.estado or "").strip().lower()
        consulta = consultas_por_cita.get(cita.num_cita)

        if estado_norm == "cancelada":
            motivo_resuelto = cita.mot_cancelacion or "Cita cancelada"
        elif consulta and consulta.sintomas_diagnostico:
            motivo_resuelto = consulta.sintomas_diagnostico
        else:
            motivo_resuelto = "Consulta médica general"

        item = schemas.CitaHistorialResponse(
            num_cita=cita.num_cita,
            fecha=cita.fecha,
            hora=cita.hora,
            estado=cita.estado,
            num_empleado_medico=cita.num_empleado_medico,
            nombre_medico=cita.nombre_medico,
            motivo=motivo_resuelto,
            mot_cancelacion=cita.mot_cancelacion,
            horas_restantes=cita.horas_restantes,
            cancelable=cita.cancelable,
        )

        es_proxima = (
            estado_norm not in estados_finalizados
            and (cita.horasRestantes() >= 0 or estado_norm in estados_en_curso)
        )
        if es_proxima:
            citas_proximas.append(item)
        else:
            citas_pasadas.append(item)

    citas_proximas.sort(key=lambda c: (c.fecha, c.hora))
    citas_pasadas.sort(key=lambda c: (c.fecha, c.hora), reverse=True)

    return schemas.PacienteHistorialResponse(
        paciente=_construir_resumen_paciente(paciente, expediente=expediente),
        citas_proximas=citas_proximas,
        citas_pasadas=citas_pasadas,
        total_citas=len(citas),
    )


@app.patch("/api/pacientes/{identificador}/alta", response_model=schemas.PacienteResumenResponse)
def dar_de_alta_paciente(
    identificador: str,
    req: Optional[schemas.AltaPacienteRequest] = None,
    db: Session = Depends(get_db),
):
    if req and req.id_usuario_asistente and str(req.id_usuario_asistente) != "00000000-0000-0000-0000-000000000000":
        asistente_auth = db.query(models.Asistente).filter(
            models.Asistente.id_usuario == req.id_usuario_asistente
        ).first()
        if not asistente_auth:
            usuario_tbl = models.Usuario.__table__
            row = db.execute(
                select(usuario_tbl.c.id_usuario, usuario_tbl.c.rol).where(
                    usuario_tbl.c.id_usuario == req.id_usuario_asistente
                )
            ).mappings().first()
            if not row or (row["rol"] or "").lower().strip() not in ("secretaria", "asistente", "admin"):
                raise HTTPException(
                    status_code=403,
                    detail="Solo el personal autorizado de recepción puede dar de alta o archivar pacientes.",
                )

    asistente = models.Asistente()
    paciente = asistente.obtenerPacientePorIdentificador(db, identificador)
    if not paciente:
        raise HTTPException(status_code=404, detail=f"Paciente '{identificador}' no encontrado.")

    motivo = req.motivo if req else None
    try:
        paciente.darDeAlta(db, motivo=motivo)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    expediente = None
    try:
        expediente = (
            db.query(models.Expediente)
            .filter(models.Expediente.num_paciente == paciente.num_paciente)
            .order_by(models.Expediente.id_expediente.asc())
            .first()
        )
    except SQLAlchemyError:
        db.rollback()

    return _construir_resumen_paciente(
        paciente,
        expediente=expediente,
        mensaje=f"Paciente {paciente.num_paciente} dado de alta / archivado correctamente.",
    )


@app.post("/api/pacientes", response_model=schemas.PacienteResponse)
def registrar_paciente(
    req: schemas.PacienteCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    asistente = db.query(models.Asistente).filter(
        models.Asistente.id_usuario == req.creada_por_usuario
    ).first()

    if not asistente and str(req.creada_por_usuario) != "00000000-0000-0000-0000-000000000000":
        usuario_tbl = models.Usuario.__table__
        row = db.execute(
            select(usuario_tbl.c.id_usuario, usuario_tbl.c.rol).where(
                usuario_tbl.c.id_usuario == req.creada_por_usuario
            )
        ).mappings().first()
        if row:
            rol_str = (row["rol"] or "").lower().strip()
            if rol_str in ("secretaria", "asistente"):
                asistente = models.Asistente(id_usuario=row["id_usuario"], rol=row["rol"])

    if not asistente:
        raise HTTPException(
            status_code=403,
            detail="Solo la asistente/secretaria tiene permisos para registrar nuevos pacientes."
        )

    try:
        nuevo_paciente, contrasena_generada = asistente.registrarPaciente(
            db,
            nombre=req.nombre,
            apellidos=req.apellidos,
            correo=req.correo,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    nombre_completo = f"{nuevo_paciente.nombre} {nuevo_paciente.apellidos}".strip()
    servicio_correo = ServicioCorreo()
    background_tasks.add_task(
        servicio_correo.enviar_credenciales_paciente,
        destinatario=nuevo_paciente.correo,
        nombre_paciente=nombre_completo,
        num_paciente=nuevo_paciente.num_paciente,
        correo_acceso=nuevo_paciente.correo,
        contrasena=contrasena_generada,
    )

    return schemas.PacienteResponse(
        id_usuario=nuevo_paciente.id_usuario,
        num_paciente=nuevo_paciente.num_paciente,
        nombre=nuevo_paciente.nombre,
        apellidos=nuevo_paciente.apellidos,
        correo=nuevo_paciente.correo,
        rol=nuevo_paciente.rol,
        estado=nuevo_paciente.estado,
        estado_clinico=nuevo_paciente.estado_clinico,
        mensaje=f"Paciente {nuevo_paciente.num_paciente} registrado exitosamente. Las credenciales se enviaron a {nuevo_paciente.correo}.",
    )


@app.get("/api/citas", response_model=List[schemas.CitaResponse])
def listar_citas(
    num_paciente: Optional[str] = Query(default=None),
    num_empleado_medico: Optional[str] = Query(default=None),
    db: Session = Depends(get_db)
):
    query = db.query(models.Cita)
    if num_paciente:
        query = query.filter(func.lower(models.Cita.num_paciente) == num_paciente.strip().lower())
    if num_empleado_medico:
        query = query.filter(func.lower(models.Cita.num_empleado_medico) == num_empleado_medico.strip().lower())
    citas = query.order_by(models.Cita.fecha.asc(), models.Cita.hora.asc()).all()
    for cita in citas:
        if (cita.estado or "").lower() == "pendiente" and cita.horasRestantes() < 0:
            cita.cancelar(db, motivo="Cancelada automáticamente (No se presentó)", force=True)
            
    return citas


@app.post("/api/citas", response_model=schemas.CitaResponse)
def agendar_cita(
    cita_req: schemas.CitaCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    creador = db.query(models.Usuario).filter(models.Usuario.id_usuario == cita_req.creada_por_usuario).first()
    
    if not creador and str(cita_req.creada_por_usuario) != "00000000-0000-0000-0000-000000000000":
        usuario_tbl = models.Usuario.__table__
        row = db.execute(
            select(usuario_tbl.c.id_usuario, usuario_tbl.c.rol).where(
                usuario_tbl.c.id_usuario == cita_req.creada_por_usuario
            )
        ).mappings().first()
        if row:
            rol_str = (row["rol"] or "").lower().strip()
            if rol_str in ("secretaria", "asistente"):
                creador = models.Asistente(id_usuario=row["id_usuario"], rol=row["rol"])

    # Soporte por si se usa el modo Demo sin haber iniciado sesión con UUID real
    if not creador and str(cita_req.creada_por_usuario) == "00000000-0000-0000-0000-000000000000":
        creador = db.query(models.Asistente).first()
        if not creador:
            usuario_cualquiera = db.query(models.Usuario).first()
            if usuario_cualquiera:
                creador = models.Asistente(id_usuario=usuario_cualquiera.id_usuario)

    if not creador:
        raise HTTPException(status_code=404, detail="Usuario creador no encontrado")
    
    try:
        if isinstance(creador, models.Paciente):
            nueva_cita = creador.agendarCita(
                db, 
                fecha=cita_req.fecha, 
                hora=cita_req.hora, 
                num_medico=cita_req.num_empleado_medico
            )
        elif isinstance(creador, models.Asistente) or (creador.rol and creador.rol.lower().strip() in ("secretaria", "asistente")):
            if not isinstance(creador, models.Asistente):
                creador = models.Asistente(id_usuario=creador.id_usuario)
            nueva_cita = creador.agendarCita(
                db, 
                fecha=cita_req.fecha, 
                hora=cita_req.hora, 
                num_paciente_ingresado=cita_req.num_paciente,
                num_medico=cita_req.num_empleado_medico
            )
            if not nueva_cita:
                raise HTTPException(
                    status_code=404,
                    detail=f"No se encontró el paciente '{cita_req.num_paciente}' en la base de datos."
                )
        else:
            raise HTTPException(status_code=403, detail="Este rol no tiene permisos para agendar citas")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    # Extraemos los datos antes de cerrar la sesión de BD
    correo_destino = (
        nueva_cita.paciente_obj.correo
        if nueva_cita.paciente_obj and nueva_cita.paciente_obj.correo
        else (nueva_cita.creador_obj.correo if nueva_cita.creador_obj else None)
    )

    if correo_destino:
        servicio_correo = ServicioCorreo()
        background_tasks.add_task(
            servicio_correo.enviar_confirmacion_cita,
            destinatario=correo_destino,
            num_cita=nueva_cita.num_cita,
            nombre_paciente=nueva_cita.nombre_paciente,
            fecha=nueva_cita.fecha.strftime("%d/%m/%Y"),
            hora=nueva_cita.hora.strftime("%I:%M %p"),
            nombre_medico=nueva_cita.nombre_medico,
        )

    return nueva_cita


@app.put("/api/citas/{num_cita}", response_model=schemas.CitaResponse)
def editar_cita(
    num_cita: int,
    req: schemas.CitaUpdate,
    db: Session = Depends(get_db),
):
    cita = db.query(models.Cita).filter(models.Cita.num_cita == num_cita).first()
    if not cita:
        raise HTTPException(status_code=404, detail="La cita no fue encontrada en la base de datos.")
    try:
        return cita.editar(
            db,
            nueva_fecha=req.fecha,
            nueva_hora=req.hora,
            nuevo_medico=req.num_empleado_medico,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.put("/api/citas/{num_cita}/cancelar", response_model=schemas.CitaResponse)
def cancelar_cita(
    num_cita: int,
    background_tasks: BackgroundTasks,
    req: Optional[schemas.CancelarCitaRequest] = None,
    db: Session = Depends(get_db)
):
    cita = db.query(models.Cita).filter(models.Cita.num_cita == num_cita).first()
    if not cita:
        raise HTTPException(status_code=404, detail="La cita no fue encontrada en la base de datos.")
    
    motivo = req.mot_cancelacion if req and req.mot_cancelacion else "Cancelada por el usuario"
    try:
        cita.cancelar(db, motivo=motivo)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    correo_destino = (
        cita.paciente_obj.correo
        if cita.paciente_obj and cita.paciente_obj.correo
        else (cita.creador_obj.correo if cita.creador_obj else None)
    )

    if correo_destino:
        servicio_correo = ServicioCorreo()
        background_tasks.add_task(
            servicio_correo.enviar_cancelacion_cita,
            destinatario=correo_destino,
            num_cita=cita.num_cita,
            nombre_paciente=cita.nombre_paciente,
            fecha=cita.fecha.strftime("%d/%m/%Y"),
            hora=cita.hora.strftime("%I:%M %p"),
            nombre_medico=cita.nombre_medico,
            motivo=motivo,
        )

    return cita


@app.put("/api/citas/{num_cita}/estado", response_model=schemas.CitaResponse)
def actualizar_estado_cita(
    num_cita: int,
    req: schemas.EstadoCitaRequest,
    db: Session = Depends(get_db)
):
    cita = db.query(models.Cita).filter(models.Cita.num_cita == num_cita).first()
    if not cita:
        raise HTTPException(status_code=404, detail="La cita no fue encontrada en la base de datos.")
    cita.estado = req.estado
    db.commit()
    db.refresh(cita)
    return cita

@app.put("/api/citas/{num_cita}/checkin", response_model=schemas.CitaResponse)
def checkin_cita(num_cita: int, req: schemas.CheckInRequest, db: Session = Depends(get_db)):
    asistente = db.query(models.Asistente).filter(models.Asistente.id_usuario == req.id_usuario).first()

    if not asistente and str(req.id_usuario) != "00000000-0000-0000-0000-000000000000":
        usuario_tbl = models.Usuario.__table__
        row = db.execute(
            select(usuario_tbl.c.id_usuario, usuario_tbl.c.rol).where(
                usuario_tbl.c.id_usuario == req.id_usuario
            )
        ).mappings().first()
        if row and (row["rol"] or "").lower().strip() in ("secretaria", "asistente"):
            asistente = models.Asistente(id_usuario=row["id_usuario"], rol=row["rol"])

    # Soporte para la vista Demo sin UUID real
    if not asistente and str(req.id_usuario) == "00000000-0000-0000-0000-000000000000":
        asistente = db.query(models.Asistente).first()

    if not asistente:
        raise HTTPException(status_code=403, detail="Usuario no autorizado o no es Secretaria")
    
    try:
        cita_actualizada = asistente.hacerCheckIn(db, num_cita)
        return cita_actualizada
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


def _resolver_medico(db: Session, id_usuario_medico) -> Optional[models.Medico]:
    usuario = db.query(models.Usuario).filter(
        models.Usuario.id_usuario == id_usuario_medico
    ).first()

    if usuario and (usuario.rol or "").lower().strip() in ("doctor", "medico", "médico"):
        if isinstance(usuario, models.Medico):
            return usuario
        return models.Medico(
            id_usuario=usuario.id_usuario,
            nombre=usuario.nombre,
            apellidos=usuario.apellidos,
            rol=usuario.rol,
        )

    if str(id_usuario_medico) == "00000000-0000-0000-0000-000000000000":
        medico = (
            db.query(models.Medico)
            .filter(func.lower(models.Medico.rol).in_(["doctor", "medico", "médico"]))
            .first()
        )
        if medico:
            return medico
        usuario_doc = (
            db.query(models.Usuario)
            .filter(func.lower(models.Usuario.rol).in_(["doctor", "medico", "médico"]))
            .first()
        )
        if usuario_doc:
            return models.Medico(
                id_usuario=usuario_doc.id_usuario,
                nombre=usuario_doc.nombre,
                apellidos=usuario_doc.apellidos,
                rol=usuario_doc.rol,
            )

    return None


@app.put("/api/citas/{num_cita}/iniciar-consulta", response_model=schemas.CitaResponse)
def iniciar_consulta_cita(
    num_cita: int,
    req: schemas.ConsultaAccionRequest,
    db: Session = Depends(get_db),
):
    medico = _resolver_medico(db, req.id_usuario_medico)
    if not medico:
        raise HTTPException(
            status_code=403,
            detail="Solo un médico autorizado puede iniciar consultas.",
        )

    try:
        return medico.iniciarConsulta(db, num_cita)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.put("/api/citas/{num_cita}/finalizar-consulta", response_model=schemas.CitaResponse)
def finalizar_consulta_cita(
    num_cita: int,
    req: schemas.ConsultaAccionRequest,
    db: Session = Depends(get_db),
):
    medico = _resolver_medico(db, req.id_usuario_medico)
    if not medico:
        raise HTTPException(
            status_code=403,
            detail="Solo un médico autorizado puede finalizar consultas.",
        )

    try:
        return medico.finalizarConsulta(db, num_cita)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


def _serializar_receta(
    consulta: models.Consulta,
    nombre_medico_fallback: Optional[str] = None,
    cita_actualizada: bool = False,
    mensaje: Optional[str] = None,
) -> schemas.RecetaResponse:
    expediente = consulta.expediente_obj
    paciente = expediente.paciente_obj if expediente else None
    cita = consulta.cita_obj

    num_paciente = expediente.num_paciente if expediente and expediente.num_paciente else (
        cita.num_paciente if cita and cita.num_paciente else ""
    )
    nombre_paciente = (
        f"{paciente.nombre} {paciente.apellidos}".strip()
        if paciente
        else (cita.nombre_paciente if cita else num_paciente or "Paciente")
    )
    nombre_medico = cita.nombre_medico if cita else nombre_medico_fallback

    tratamientos_resp = [
        schemas.TratamientoResponse(
            id_tratamiento=t.id_tratamiento,
            id_medicamento=t.id_medicamento,
            nombre_farmaco=t.medicamento_obj.nombre_farmaco if t.medicamento_obj else "Medicamento",
            dosis=t.dosis,
            frecuencia=t.frecuencia,
            duracion=t.duracion,
        )
        for t in (consulta.tratamientos or [])
    ]

    return schemas.RecetaResponse(
        id_consulta=consulta.id_consulta,
        id_expediente=consulta.id_expediente,
        num_cita=consulta.num_cita,
        num_paciente=num_paciente,
        nombre_paciente=nombre_paciente,
        sintomas_diagnostico=consulta.sintomas_diagnostico or "",
        mot_alta=consulta.mot_alta,
        fecha_cita=cita.fecha if cita else None,
        hora_cita=cita.hora if cita else None,
        nombre_medico=nombre_medico,
        cita_actualizada=cita_actualizada,
        tratamientos=tratamientos_resp,
        mensaje=mensaje,
    )


@app.get("/api/medicamentos", response_model=List[schemas.MedicamentoResponse])
def listar_medicamentos(db: Session = Depends(get_db)):
    return db.query(models.Medicamento).order_by(models.Medicamento.nombre_farmaco.asc()).all()


@app.get("/api/recetas", response_model=List[schemas.RecetaResponse])
def listar_recetas(
    num_paciente: Optional[str] = Query(default=None),
    num_empleado_medico: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    query = (
        db.query(models.Consulta)
        .options(
            joinedload(models.Consulta.expediente_obj).joinedload(models.Expediente.paciente_obj),
            joinedload(models.Consulta.cita_obj),
            joinedload(models.Consulta.tratamientos).joinedload(models.Tratamiento.medicamento_obj),
        )
    )
    if num_paciente or num_empleado_medico:
        query = query.join(
            models.Expediente,
            models.Consulta.id_expediente == models.Expediente.id_expediente,
        )
    if num_paciente:
        query = query.filter(
            func.lower(models.Expediente.num_paciente) == num_paciente.strip().lower()
        )
    if num_empleado_medico:
        med_norm = num_empleado_medico.strip().lower()
        nums_pacientes_asignados = (
            select(models.Cita.num_paciente)
            .where(func.lower(models.Cita.num_empleado_medico) == med_norm)
            .distinct()
        )
        query = query.filter(models.Expediente.num_paciente.in_(nums_pacientes_asignados))

    consultas = query.order_by(models.Consulta.id_consulta.desc()).all()
    return [_serializar_receta(c) for c in consultas]


@app.post("/api/recetas", response_model=schemas.RecetaResponse)
def crear_receta(req: schemas.RecetaCreate, db: Session = Depends(get_db)):
    medico = _resolver_medico(db, req.id_usuario_medico)

    if not medico:
        raise HTTPException(
            status_code=403,
            detail="Solo un médico autorizado puede emitir recetas médicas.",
        )

    # Extraer el nombre del médico antes de db.commit() para evitar recargas diferidas
    # si el usuario médico no tiene fila asociada en la tabla empleado
    nombre_medico_str = (
        f"Dr. {medico.nombre} {medico.apellidos}".strip()
        if medico.nombre
        else None
    )

    try:
        consulta = medico.recetarTratamiento(
            db,
            num_paciente=req.num_paciente,
            sintomas_diagnostico=req.sintomas_diagnostico,
            tratamientos=req.tratamientos,
            num_cita=req.num_cita,
            mot_alta=req.mot_alta,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    consulta_completa = (
        db.query(models.Consulta)
        .options(
            joinedload(models.Consulta.expediente_obj).joinedload(models.Expediente.paciente_obj),
            joinedload(models.Consulta.cita_obj),
            joinedload(models.Consulta.tratamientos).joinedload(models.Tratamiento.medicamento_obj),
        )
        .filter(models.Consulta.id_consulta == consulta.id_consulta)
        .first()
    )

    paciente = consulta_completa.expediente_obj.paciente_obj if consulta_completa.expediente_obj else None
    nombre_pac = f"{paciente.nombre} {paciente.apellidos}".strip() if paciente else req.num_paciente

    return _serializar_receta(
        consulta_completa,
        nombre_medico_fallback=nombre_medico_str,
        cita_actualizada=req.num_cita is not None,
        mensaje=f"La receta médica #{consulta_completa.id_consulta} se guardó exitosamente para {nombre_pac}.",
    )


@app.put("/api/recetas/{id_consulta}", response_model=schemas.RecetaResponse)
def editar_receta(
    id_consulta: int,
    req: schemas.RecetaUpdate,
    db: Session = Depends(get_db),
):
    medico = _resolver_medico(db, req.id_usuario_medico)
    if not medico:
        raise HTTPException(
            status_code=403,
            detail="Solo un médico autorizado puede modificar tratamientos.",
        )

    nombre_medico_str = (
        f"Dr. {medico.nombre} {medico.apellidos}".strip()
        if medico.nombre
        else None
    )

    try:
        nueva_version = medico.editarTratamiento(
            db,
            id_consulta_original=id_consulta,
            sintomas_diagnostico=req.sintomas_diagnostico,
            tratamientos=req.tratamientos,
            mot_alta=req.mot_alta,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    consulta_completa = (
        db.query(models.Consulta)
        .options(
            joinedload(models.Consulta.expediente_obj).joinedload(models.Expediente.paciente_obj),
            joinedload(models.Consulta.cita_obj),
            joinedload(models.Consulta.tratamientos).joinedload(models.Tratamiento.medicamento_obj),
        )
        .filter(models.Consulta.id_consulta == nueva_version.id_consulta)
        .first()
    )

    return _serializar_receta(
        consulta_completa,
        nombre_medico_fallback=nombre_medico_str,
        cita_actualizada=False,
        mensaje=f"Tratamiento actualizado (nueva Receta #{consulta_completa.id_consulta}). Se conservó la Receta #{id_consulta} en el historial.",
    )


def _resolver_admin(db: Session, id_usuario_admin) -> Optional[models.Admin]:
    if str(id_usuario_admin) == "00000000-0000-0000-0000-000000000000":
        return models.Admin(id_usuario=id_usuario_admin, rol="admin")
    usuario_tbl = models.Usuario.__table__
    row = db.execute(
        select(usuario_tbl.c.id_usuario, usuario_tbl.c.rol).where(
            usuario_tbl.c.id_usuario == id_usuario_admin
        )
    ).mappings().first()
    if row and (row["rol"] or "").strip().lower() in ("admin", "administrador"):
        return models.Admin(id_usuario=row["id_usuario"], rol=row["rol"])
    return None


def _obtener_usuario_admin_item(
    db: Session,
    id_usuario,
    mensaje: Optional[str] = None,
    contrasena_generada: Optional[str] = None,
) -> schemas.UsuarioAdminItem:
    usuario_tbl = models.Usuario.__table__
    empleado_tbl = models.Empleado.__table__
    paciente_tbl = models.Paciente.__table__

    u = db.execute(
        select(usuario_tbl).where(usuario_tbl.c.id_usuario == id_usuario)
    ).mappings().first()
    if not u:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")

    emp = db.execute(
        select(empleado_tbl.c.num_empleado, empleado_tbl.c.telefono).where(
            empleado_tbl.c.id_usuario == id_usuario
        )
    ).mappings().first()
    pac = db.execute(
        select(paciente_tbl.c.num_paciente).where(
            paciente_tbl.c.id_usuario == id_usuario
        )
    ).mappings().first()

    return schemas.UsuarioAdminItem(
        id_usuario=u["id_usuario"],
        nombre=u["nombre"],
        apellidos=u["apellidos"],
        nombre_completo=f"{u['nombre']} {u['apellidos']}".strip(),
        correo=u["correo"],
        rol=u["rol"],
        estado=u["estado"],
        num_empleado=emp["num_empleado"] if emp else None,
        telefono=emp["telefono"] if emp else None,
        num_paciente=pac["num_paciente"] if pac else None,
        mensaje=mensaje,
        contrasena_generada=contrasena_generada,
    )


@app.get("/api/admin/usuarios", response_model=List[schemas.UsuarioAdminItem])
def listar_usuarios_admin(db: Session = Depends(get_db)):
    usuario_tbl = models.Usuario.__table__
    empleado_tbl = models.Empleado.__table__
    paciente_tbl = models.Paciente.__table__

    usuarios = db.execute(
        select(usuario_tbl).order_by(usuario_tbl.c.rol.asc(), usuario_tbl.c.nombre.asc())
    ).mappings().all()
    empleados_map = {
        row["id_usuario"]: row
        for row in db.execute(
            select(empleado_tbl.c.id_usuario, empleado_tbl.c.num_empleado, empleado_tbl.c.telefono)
        ).mappings().all()
    }
    pacientes_map = {
        row["id_usuario"]: row["num_paciente"]
        for row in db.execute(
            select(paciente_tbl.c.id_usuario, paciente_tbl.c.num_paciente)
        ).mappings().all()
    }

    resultado = []
    for u in usuarios:
        emp = empleados_map.get(u["id_usuario"])
        resultado.append(
            schemas.UsuarioAdminItem(
                id_usuario=u["id_usuario"],
                nombre=u["nombre"],
                apellidos=u["apellidos"],
                nombre_completo=f"{u['nombre']} {u['apellidos']}".strip(),
                correo=u["correo"],
                rol=u["rol"],
                estado=u["estado"],
                num_empleado=emp["num_empleado"] if emp else None,
                telefono=emp["telefono"] if emp else None,
                num_paciente=pacientes_map.get(u["id_usuario"]),
            )
        )
    return resultado


@app.post("/api/admin/usuarios", response_model=schemas.UsuarioAdminItem)
def crear_usuario_admin(
    req: schemas.AdminCrearUsuarioRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    admin = _resolver_admin(db, req.id_usuario_admin)
    if not admin:
        raise HTTPException(status_code=403, detail="Solo un administrador puede crear usuarios.")

    try:
        nuevo_id, contrasena_final = admin.crearUsuario(
            db,
            nombre=req.nombre,
            apellidos=req.apellidos,
            correo=req.correo,
            rol=req.rol,
            telefono=req.telefono,
            contrasena=req.contrasena,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    item = _obtener_usuario_admin_item(
        db,
        nuevo_id,
        mensaje="Usuario creado exitosamente en Clínica DOMA.",
        contrasena_generada=contrasena_final,
    )

    if item.correo:
        servicio_correo = ServicioCorreo()
        identificador = item.num_paciente or item.num_empleado or item.rol
        background_tasks.add_task(
            servicio_correo.enviar_credenciales_paciente,
            destinatario=item.correo,
            nombre_paciente=item.nombre_completo,
            num_paciente=identificador,
            correo_acceso=item.correo,
            contrasena=contrasena_final,
        )

    return item


@app.put("/api/admin/usuarios/{id_usuario}", response_model=schemas.UsuarioAdminItem)
def editar_usuario_admin(
    id_usuario: str,
    req: schemas.AdminEditarUsuarioRequest,
    db: Session = Depends(get_db),
):
    admin = _resolver_admin(db, req.id_usuario_admin)
    if not admin:
        raise HTTPException(status_code=403, detail="Solo un administrador puede editar usuarios.")

    import uuid as uuid_mod
    try:
        uid = uuid_mod.UUID(id_usuario)
    except ValueError:
        raise HTTPException(status_code=400, detail="ID de usuario inválido.")

    try:
        admin.editarUsuario(
            db,
            id_usuario_objetivo=uid,
            nombre=req.nombre,
            apellidos=req.apellidos,
            rol=req.rol,
            telefono=req.telefono,
            estado=req.estado,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    return _obtener_usuario_admin_item(db, uid, mensaje="Perfil de usuario actualizado correctamente.")


@app.patch("/api/admin/usuarios/{id_usuario}/desactivar", response_model=schemas.UsuarioAdminItem)
def desactivar_usuario_admin(
    id_usuario: str,
    req: schemas.AdminAccionRequest,
    db: Session = Depends(get_db),
):
    admin = _resolver_admin(db, req.id_usuario_admin)
    if not admin:
        raise HTTPException(status_code=403, detail="Solo un administrador puede dar de baja usuarios.")

    import uuid as uuid_mod
    try:
        uid = uuid_mod.UUID(id_usuario)
    except ValueError:
        raise HTTPException(status_code=400, detail="ID de usuario inválido.")

    if str(uid) == str(req.id_usuario_admin):
        raise HTTPException(status_code=400, detail="No puedes desactivar tu propia cuenta de administrador.")

    try:
        admin.eliminarUsuario(db, id_usuario_objetivo=uid)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    return _obtener_usuario_admin_item(
        db,
        uid,
        mensaje="Usuario marcado como Inactivo. Su acceso al sistema ha sido revocado.",
    )


# ==================== SERVIR FRONTEND COMPILADO (PRODUCCIÓN) ====================
FRONTEND_DIST = (Path(__file__).resolve().parent.parent / "gestor-citas" / "dist").resolve()

if FRONTEND_DIST.is_dir():
    _assets_dir = FRONTEND_DIST / "assets"
    if _assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(_assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def servir_frontend_spa(full_path: str):
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Endpoint no encontrado.")

        if full_path:
            candidato = (FRONTEND_DIST / full_path).resolve()
            if candidato.is_relative_to(FRONTEND_DIST) and candidato.is_file():
                return FileResponse(str(candidato))

        return FileResponse(
            str(FRONTEND_DIST / "index.html"),
            headers={"Cache-Control": "no-store, no-cache, must-revalidate, max-age=0"},
        )