import os
from typing import Generator
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import NullPool

load_dotenv()


class GestorBaseDatos:
    """Encapsula la configuración de conexión, el engine SQLAlchemy y el ciclo de vida de sesiones."""

    def __init__(self) -> None:
        self._user: str = os.getenv("user") or ""
        self._password: str = os.getenv("password") or ""
        self._host: str = os.getenv("host") or ""
        self._port: str = os.getenv("port") or ""
        self._dbname: str = os.getenv("dbname") or ""
        self._database_url: str = self._construir_url()
        self._engine: Engine = self._crear_engine()
        self._session_factory = sessionmaker(
            autocommit=False,
            autoflush=False,
            bind=self._engine,
        )

    def _construir_url(self) -> str:
        url_directa = os.getenv("DATABASE_URL")
        if url_directa:
            return url_directa
        return (
            f"postgresql+psycopg2://{self._user}:{self._password}"
            f"@{self._host}:{self._port}/{self._dbname}?sslmode=require"
        )

    def _usa_pooler_externo(self) -> bool:
        return (
            str(self._port) == "6543"
            or ("pooler.supabase.com" in self._host)
            or (":6543" in self._database_url)
            or ("pooler.supabase.com" in self._database_url)
        )

    def _crear_engine(self) -> Engine:
        if self._usa_pooler_externo():
            return create_engine(self._database_url, poolclass=NullPool)
        return create_engine(self._database_url, pool_pre_ping=True)

    @property
    def engine(self) -> Engine:
        return self._engine

    @property
    def session_factory(self):
        return self._session_factory

    def crear_sesion(self) -> Session:
        return self._session_factory()

    def obtener_sesion(self) -> Generator[Session, None, None]:
        db = self.crear_sesion()
        try:
            yield db
        finally:
            db.close()

    def verificar_conexion(self) -> bool:
        try:
            with self._engine.connect():
                print("Connection successful!")
                return True
        except Exception as e:
            print(f"Failed to connect: {e}")
            return False


db_manager = GestorBaseDatos()
engine = db_manager.engine
SessionLocal = db_manager.session_factory
get_db = db_manager.obtener_sesion

db_manager.verificar_conexion()
