# Etapa 1: Compilar el frontend React + Vite
FROM node:22-alpine AS frontend-builder
WORKDIR /frontend

COPY gestor-citas/package*.json ./
RUN npm ci

COPY gestor-citas/ ./
RUN npm run build

# Etapa 2: Servidor FastAPI que sirve la API y el frontend compilado
FROM python:3.12-slim
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TZ=America/Mexico_City \
    CLINICA_TZ_OFFSET_HOURS=-6

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r ./backend/requirements.txt

COPY backend/ ./backend/
COPY --from=frontend-builder /frontend/dist ./gestor-citas/dist

WORKDIR /app/backend
EXPOSE 8000

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]
