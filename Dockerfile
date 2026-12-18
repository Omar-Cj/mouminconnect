# Mumin Build Connect: one container serving the Flask API (/api) and the built React site.

# 1. Build the React site into /web/dist
FROM node:22-slim AS web
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.ts tsconfig*.json eslint.config.js ./
COPY public ./public
COPY src ./src
RUN npm run build

# 2. Python runtime: Flask serves /api and ../dist
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    FLASK_APP=app:create_app
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install -r requirements.txt
COPY backend/ ./
COPY --from=web /web/dist /app/dist

# Railway runs `flask db upgrade` first (preDeployCommand in railway.json) and sets PORT.
CMD ["sh", "-c", "exec gunicorn wsgi:app -w ${WEB_CONCURRENCY:-3} -b 0.0.0.0:${PORT:-8000} --timeout 120 --access-logfile -"]
