import os
from pathlib import Path
from typing import List, Optional

from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session

import schemas
from database import db_manager, get_db
from email_service import ServicioCorreo
from services import (
    ServicioAdministracion,
    ServicioAutenticacion,
    ServicioCitas,
    ServicioPacientes,
    ServicioRecetas,
)


class ClinicaDomaAPI:
    """Aplicación principal orientada a objetos que compone servicios, rutas REST y SPA."""

    def __init__(self) -> None:
        self.app = FastAPI(title="Clínica DOMA API")
        self.db_manager = db_manager
        self.servicio_correo = ServicioCorreo()

        # Composición de servicios de aplicación (POO)
        self.auth_service = ServicioAutenticacion(self.servicio_correo)
        self.pacientes_service = ServicioPacientes(self.servicio_correo)
        self.citas_service = ServicioCitas(self.servicio_correo)
        self.recetas_service = ServicioRecetas(self.servicio_correo)
        self.admin_service = ServicioAdministracion(self.servicio_correo)

        self._configurar_cors()
        self._registrar_rutas()
        self._configurar_frontend_spa()

    def _configurar_cors(self) -> None:
        origins_env = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
        origins = [origin.strip() for origin in origins_env.split(",") if origin.strip()]
        self.app.add_middleware(
            CORSMiddleware,
            allow_origins=origins,
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
        )

    def _registrar_rutas(self) -> None:
        app = self.app

        # --- Salud ---
        @app.get("/api/health")
        def health_check():
            return {"status": "ok", "service": "Clínica DOMA API"}

        # --- Autenticación y Seguridad ---
        @app.post("/api/login")
        def login(req: schemas.LoginRequest, db: Session = Depends(get_db)):
            return self.auth_service.iniciar_sesion(db, req)

        @app.put("/api/usuarios/cambiar-contrasena")
        def cambiar_contrasena(req: schemas.CambiarContrasenaRequest, db: Session = Depends(get_db)):
            return self.auth_service.cambiar_contrasena(db, req)

        @app.post("/api/usuarios/recuperar-contrasena/solicitar")
        def solicitar_recuperacion_contrasena(
            req: schemas.SolicitarRecuperacionRequest,
            db: Session = Depends(get_db),
        ):
            return self.auth_service.solicitar_recuperacion(db, req)

        @app.post("/api/usuarios/recuperar-contrasena/restablecer")
        def restablecer_contrasena(
            req: schemas.RestablecerContrasenaRequest,
            db: Session = Depends(get_db),
        ):
            return self.auth_service.restablecer_contrasena(db, req)

        # --- Médicos ---
        @app.get("/api/medicos", response_model=List[schemas.MedicoItem])
        def listar_medicos(db: Session = Depends(get_db)):
            return self.recetas_service.listar_medicos(db)

        # --- Pacientes y Expedientes ---
        @app.get("/api/pacientes/buscar", response_model=List[schemas.PacienteResumenResponse])
        def buscar_pacientes_lista(
            q: str = Query(..., min_length=1, description="Nombre completo o número/ID del paciente"),
            limite: int = Query(default=25, ge=1, le=100),
            db: Session = Depends(get_db),
        ):
            return self.pacientes_service.buscar_lista(db, q, limite=limite)

        @app.get("/api/pacientes", response_model=List[schemas.PacienteListItem])
        def listar_pacientes(
            num_empleado_medico: Optional[str] = Query(default=None),
            db: Session = Depends(get_db),
        ):
            return self.pacientes_service.listar(db, num_empleado_medico=num_empleado_medico)

        @app.get("/api/pacientes/buscar/{criterio}")
        def buscar_paciente(criterio: str, db: Session = Depends(get_db)):
            return self.pacientes_service.buscar_uno(db, criterio)

        @app.get("/api/pacientes/{identificador}/historial", response_model=schemas.PacienteHistorialResponse)
        def obtener_historial_paciente(identificador: str, db: Session = Depends(get_db)):
            return self.pacientes_service.obtener_historial(db, identificador)

        @app.patch("/api/pacientes/{identificador}/alta", response_model=schemas.PacienteResumenResponse)
        def dar_de_alta_paciente(
            identificador: str,
            req: Optional[schemas.AltaPacienteRequest] = None,
            db: Session = Depends(get_db),
        ):
            return self.pacientes_service.dar_de_alta(db, identificador, req=req)

        @app.post("/api/pacientes", response_model=schemas.PacienteResponse)
        def registrar_paciente(
            req: schemas.PacienteCreate,
            background_tasks: BackgroundTasks,
            db: Session = Depends(get_db),
        ):
            return self.pacientes_service.registrar(db, req, background_tasks)

        # --- Citas y Consultas ---
        @app.get("/api/citas", response_model=List[schemas.CitaResponse])
        def listar_citas(
            num_paciente: Optional[str] = Query(default=None),
            num_empleado_medico: Optional[str] = Query(default=None),
            db: Session = Depends(get_db),
        ):
            return self.citas_service.listar(
                db,
                num_paciente=num_paciente,
                num_empleado_medico=num_empleado_medico,
            )

        @app.post("/api/citas", response_model=schemas.CitaResponse)
        def agendar_cita(
            cita_req: schemas.CitaCreate,
            background_tasks: BackgroundTasks,
            db: Session = Depends(get_db),
        ):
            return self.citas_service.agendar(db, cita_req, background_tasks)

        @app.put("/api/citas/{num_cita}", response_model=schemas.CitaResponse)
        def editar_cita(num_cita: int, req: schemas.CitaUpdate, db: Session = Depends(get_db)):
            return self.citas_service.editar(db, num_cita, req)

        @app.put("/api/citas/{num_cita}/cancelar", response_model=schemas.CitaResponse)
        def cancelar_cita(
            num_cita: int,
            background_tasks: BackgroundTasks,
            req: Optional[schemas.CancelarCitaRequest] = None,
            db: Session = Depends(get_db),
        ):
            return self.citas_service.cancelar(db, num_cita, background_tasks, req=req)

        @app.put("/api/citas/{num_cita}/estado", response_model=schemas.CitaResponse)
        def actualizar_estado_cita(
            num_cita: int,
            req: schemas.EstadoCitaRequest,
            db: Session = Depends(get_db),
        ):
            return self.citas_service.actualizar_estado(db, num_cita, req)

        @app.put("/api/citas/{num_cita}/checkin", response_model=schemas.CitaResponse)
        def checkin_cita(num_cita: int, req: schemas.CheckInRequest, db: Session = Depends(get_db)):
            return self.citas_service.hacer_checkin(db, num_cita, req)

        @app.put("/api/citas/{num_cita}/iniciar-consulta", response_model=schemas.CitaResponse)
        def iniciar_consulta_cita(
            num_cita: int,
            req: schemas.ConsultaAccionRequest,
            db: Session = Depends(get_db),
        ):
            return self.citas_service.iniciar_consulta(db, num_cita, req)

        @app.put("/api/citas/{num_cita}/finalizar-consulta", response_model=schemas.CitaResponse)
        def finalizar_consulta_cita(
            num_cita: int,
            req: schemas.ConsultaAccionRequest,
            db: Session = Depends(get_db),
        ):
            return self.citas_service.finalizar_consulta(db, num_cita, req)

        # --- Medicamentos y Recetas ---
        @app.get("/api/medicamentos", response_model=List[schemas.MedicamentoResponse])
        def listar_medicamentos(db: Session = Depends(get_db)):
            return self.recetas_service.listar_medicamentos(db)

        @app.get("/api/recetas", response_model=List[schemas.RecetaResponse])
        def listar_recetas(
            num_paciente: Optional[str] = Query(default=None),
            num_empleado_medico: Optional[str] = Query(default=None),
            db: Session = Depends(get_db),
        ):
            return self.recetas_service.listar_recetas(
                db,
                num_paciente=num_paciente,
                num_empleado_medico=num_empleado_medico,
            )

        @app.post("/api/recetas", response_model=schemas.RecetaResponse)
        def crear_receta(req: schemas.RecetaCreate, db: Session = Depends(get_db)):
            return self.recetas_service.crear_receta(db, req)

        @app.put("/api/recetas/{id_consulta}", response_model=schemas.RecetaResponse)
        def editar_receta(id_consulta: int, req: schemas.RecetaUpdate, db: Session = Depends(get_db)):
            return self.recetas_service.editar_receta(db, id_consulta, req)

        # --- Administración ---
        @app.get("/api/admin/usuarios", response_model=List[schemas.UsuarioAdminItem])
        def listar_usuarios_admin(db: Session = Depends(get_db)):
            return self.admin_service.listar_usuarios(db)

        @app.post("/api/admin/usuarios", response_model=schemas.UsuarioAdminItem)
        def crear_usuario_admin(
            req: schemas.AdminCrearUsuarioRequest,
            background_tasks: BackgroundTasks,
            db: Session = Depends(get_db),
        ):
            return self.admin_service.crear_usuario(db, req, background_tasks)

        @app.put("/api/admin/usuarios/{id_usuario}", response_model=schemas.UsuarioAdminItem)
        def editar_usuario_admin(
            id_usuario: str,
            req: schemas.AdminEditarUsuarioRequest,
            db: Session = Depends(get_db),
        ):
            return self.admin_service.editar_usuario(db, id_usuario, req)

        @app.patch("/api/admin/usuarios/{id_usuario}/desactivar", response_model=schemas.UsuarioAdminItem)
        def desactivar_usuario_admin(
            id_usuario: str,
            req: schemas.AdminAccionRequest,
            db: Session = Depends(get_db),
        ):
            return self.admin_service.desactivar_usuario(db, id_usuario, req)

    def _configurar_frontend_spa(self) -> None:
        frontend_dist = (Path(__file__).resolve().parent.parent / "gestor-citas" / "dist").resolve()
        if not frontend_dist.is_dir():
            return

        assets_dir = frontend_dist / "assets"
        if assets_dir.is_dir():
            self.app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @self.app.get("/{full_path:path}")
        def servir_frontend_spa(full_path: str):
            if full_path == "api" or full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="Endpoint no encontrado.")

            if full_path:
                candidato = (frontend_dist / full_path).resolve()
                if candidato.is_relative_to(frontend_dist) and candidato.is_file():
                    return FileResponse(str(candidato))

            return FileResponse(
                str(frontend_dist / "index.html"),
                headers={"Cache-Control": "no-store, no-cache, must-revalidate, max-age=0"},
            )


clinica_api = ClinicaDomaAPI()
app = clinica_api.app
