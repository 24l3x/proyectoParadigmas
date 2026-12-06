from typing import List, Optional
from fastapi import FastAPI, Depends, HTTPException, Query, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
import models, schemas
from database import engine, get_db
from email_service import ServicioCorreo

app = FastAPI(title="CarePoint API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.post("/api/login")
def login(req: schemas.LoginRequest, db: Session = Depends(get_db)):
    user = models.Usuario.iniciarSesion(db, req.correo, req.contrasena)
    
    if not user:
        raise HTTPException(status_code=401, detail="Credenciales inválidas")
    
    rol_normalizado = user.rol.lower().strip()
    if rol_normalizado in ("asistente", "secretaria"):
        rol_normalizado = "secretaria"
        
    return {
        "mensaje": "Éxito", 
        "rol": rol_normalizado, 
        "nombre": user.nombre,
        "id_usuario": str(user.id_usuario),
        "num_paciente": getattr(user, 'num_paciente', None)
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
                .all()
            )
            consultas_por_cita = {con.num_cita: con for con in consultas}
    except SQLAlchemyError:
        db.rollback()

    estados_finalizados = {"cancelada", "atendido", "atendida", "completada"}
    estados_en_curso = {"en sala", "en espera"}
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
            from sqlalchemy.sql import text
            row = db.execute(
                text("SELECT id_usuario, rol FROM usuario WHERE id_usuario = :uid"),
                {"uid": req.id_usuario_asistente},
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
        from sqlalchemy.sql import text
        row = db.execute(
            text("SELECT id_usuario, rol FROM usuario WHERE id_usuario = :uid"),
            {"uid": req.creada_por_usuario}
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
    db: Session = Depends(get_db)
):
    query = db.query(models.Cita)
    if num_paciente:
        query = query.filter(models.Cita.num_paciente.ilike(num_paciente.strip()))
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
        from sqlalchemy.sql import text
        row = db.execute(
            text("SELECT id_usuario, rol FROM usuario WHERE id_usuario = :uid"),
            {"uid": cita_req.creada_por_usuario}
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