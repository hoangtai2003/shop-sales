# Bước 1: build giao diện
FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Bước 2: API, phục vụ luôn giao diện đã build
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 FRONTEND_DIST=/srv/dist
WORKDIR /srv
# Chỉ chép pyproject trước, nên sửa code không phải cài lại thư viện
COPY backend/pyproject.toml ./
RUN pip install --no-cache-dir .
COPY backend/app ./app
COPY --from=web /web/dist ./dist
RUN useradd --no-create-home sbh
USER sbh
# Một tiến trình duy nhất, không thêm --workers (xem app/version.py)
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
