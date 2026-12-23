"""API Sổ bán hàng. Chạy MỘT tiến trình (xem version.py)."""
import logging
from contextlib import asynccontextmanager

import psycopg
from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from psycopg_pool import PoolTimeout
from starlette.exceptions import HTTPException

from app import config, db, version
from app.errors import ApiError
from app.routers import customers, debts, orders, products, reports
from app.utils import dates
from app.web import WebApp

log = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.open_pool(config.database_url())
    yield
    db.close_pool()


app = FastAPI(title="Sổ bán hàng", version="1.0", lifespan=lifespan,
              docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json")
app.add_middleware(GZipMiddleware, minimum_size=2000)


@app.middleware("http")
async def guard(request: Request, call_next):
    # Trình duyệt tự gửi kèm mật khẩu Basic Auth, nên phải chặn trang web khác bấm hộ lệnh ghi
    if request.method not in ("GET", "HEAD") and request.headers.get("sec-fetch-site") in ("cross-site", "same-site"):
        return JSONResponse({"code": "FORBIDDEN", "message": "Yêu cầu không đến từ trang bán hàng."}, 403)
    response = await call_next(request)
    response.headers.setdefault("Cache-Control", "no-store")
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    return response


@app.exception_handler(ApiError)
async def on_api_error(_: Request, e: ApiError):
    return JSONResponse(e.body, e.status)


@app.exception_handler(RequestValidationError)
async def on_invalid_request(_: Request, e: RequestValidationError):
    fields = [".".join(map(str, err["loc"])) for err in e.errors()]
    return JSONResponse({"code": "INVALID_INPUT", "message": "Dữ liệu gửi lên không hợp lệ.", "fields": fields}, 422)


@app.exception_handler(HTTPException)
async def on_http_error(_: Request, e: HTTPException):
    if e.status_code == 404:
        return JSONResponse({"code": "NOT_FOUND", "message": "Không tìm thấy, hãy tải lại trang."}, 404)
    return JSONResponse({"code": "HTTP_ERROR", "message": "Yêu cầu không hợp lệ."}, e.status_code, headers=e.headers)


@app.exception_handler(PoolTimeout)
@app.exception_handler(psycopg.OperationalError)
@app.exception_handler(db.Retry)
async def on_database_down(_: Request, e: Exception):
    log.error("Cơ sở dữ liệu không trả lời: %r", e)
    return JSONResponse({"code": "DATABASE_UNAVAILABLE", "message": "Máy chủ đang bận, chưa lưu được. Hãy thử lại."}, 503)


@app.exception_handler(Exception)
async def on_unexpected(_: Request, e: Exception):
    return JSONResponse({"code": "SERVER_ERROR", "message": "Máy chủ gặp lỗi, hãy thử lại."}, 500)


api = APIRouter(prefix="/api")
for module in (orders, products, customers, debts, reports):
    api.include_router(module.router)


@api.get("/version")
async def get_version():
    """Đổi giá trị nghĩa là có dữ liệu mới, cần tải lại (NFR-02)."""
    return {"version": version.current(), "today": dates.local_today()}


app.include_router(api)
if config.frontend_dist().is_dir():
    app.mount("/", WebApp(directory=config.frontend_dist(), html=True))
