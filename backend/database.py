from sqlalchemy import create_engine
from sqlalchemy.pool import NullPool
from dotenv import load_dotenv
import os
from sqlalchemy.orm import sessionmaker

# Load environment variables from .env
load_dotenv()

# Fetch variables
USER = os.getenv("user")
PASSWORD = os.getenv("password")
HOST = os.getenv("host")
PORT = os.getenv("port")
DBNAME = os.getenv("dbname")

# Construct the SQLAlchemy connection string (or use DATABASE_URL if provided)
DATABASE_URL = os.getenv("DATABASE_URL") or (
    f"postgresql+psycopg2://{USER}:{PASSWORD}@{HOST}:{PORT}/{DBNAME}?sslmode=require"
)

# Use NullPool with Supabase Transaction/Session Pooler (port 6543) to avoid stale pooled connections
use_null_pool = str(PORT) == "6543" or (HOST and "pooler.supabase.com" in HOST)
if use_null_pool:
    engine = create_engine(DATABASE_URL, poolclass=NullPool)
else:
    engine = create_engine(DATABASE_URL, pool_pre_ping=True)

# Configura la sesión de base de datos
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# ESTA ES LA FUNCIÓN QUE FALTA:
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# Test the connection (Opcional, lo puedes dejar o quitar)
try:
    with engine.connect() as connection:
        print("Connection successful!")
except Exception as e:
    print(f"Failed to connect: {e}")