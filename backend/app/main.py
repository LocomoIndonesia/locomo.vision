"""locomo.vision FastAPI BFF entrypoint."""
from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from app.auth import (
    clear_session,
    get_optional_session,
    is_initialized,
    require_session,
    rotate_passphrase,
    setup_passphrase,
    set_session_cookie,
    switch_session_env,
    verify_and_login,
)
from app.config import settings
from app.proxy import close_http_client, init_http_client, router as gateway_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_http_client()
    try:
        yield
    finally:
        await close_http_client()


app = FastAPI(
    title="locomo.vision Control Center BFF",
    version=settings.VERSION,
    docs_url=None,
    redoc_url=None,
    lifespan=lifespan,
)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    resp = await call_next(request)
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Referrer-Policy"] = "no-referrer"
    resp.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self'; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data:; "
        "connect-src 'self' ws: wss:; "
        "frame-ancestors 'none';"
    )
    return resp


class AuthPayload(BaseModel):
    passphrase: str


class RotateAuthPayload(BaseModel):
    current_passphrase: str
    new_passphrase: str


class EnvSwitchPayload(BaseModel):
    env: str


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "service_id": settings.SERVICE_ID,
        "version": settings.VERSION,
        "initialized": is_initialized(),
    }


@app.get("/.well-known/locomo-service.json")
def service_manifest() -> dict[str, Any]:
    return {
        "name": settings.SERVICE_ID,
        "display_name": "Locomo Vision Control Center",
        "service_kind": "app_ui",
        "version": settings.VERSION,
        "health_endpoint": "/health",
        "ui_url": "http://locomo-vision.localhost",
        "capabilities": [
            "system_overview",
            "cognitive_memory_backfill",
            "cortex_workspace",
            "orchestration_board",
            "registry_audit_viewer",
            "scheduler_dlq_ops",
            "finops_model_lab",
            "wikiskills_code_graph",
            "settings_integrations",
        ],
    }


@app.get("/api/auth/status")
def auth_status(request: Request) -> dict[str, Any]:
    sess = get_optional_session(request)
    return {
        "initialized": is_initialized(),
        "authenticated": sess is not None,
        "active_env": sess.active_env if sess else settings.DEFAULT_ENV,
        "csrf_token": sess.csrf_token if sess else None,
        "keylocker_url": settings.KEYLOCKER_UI_URL,
    }


@app.post("/api/auth/setup")
def auth_setup(data: AuthPayload, request: Request, response: Response) -> dict[str, Any]:
    sess = setup_passphrase(data.passphrase)
    set_session_cookie(response, sess, request)
    return {
        "status": "ok",
        "initialized": True,
        "authenticated": True,
        "active_env": sess.active_env,
        "csrf_token": sess.csrf_token,
    }


@app.post("/api/auth/login")
def auth_login(data: AuthPayload, request: Request, response: Response) -> dict[str, Any]:
    client_ip = request.client.host if request.client else "127.0.0.1"
    sess = verify_and_login(data.passphrase, client_ip)
    set_session_cookie(response, sess, request)
    return {
        "status": "ok",
        "authenticated": True,
        "active_env": sess.active_env,
        "csrf_token": sess.csrf_token,
    }


@app.post("/api/auth/logout")
def auth_logout(request: Request, response: Response) -> dict[str, Any]:
    require_session(request, verify_csrf=True)
    clear_session(request, response)
    return {"status": "ok", "authenticated": False}


@app.post("/api/auth/rotate")
def auth_rotate(data: RotateAuthPayload, request: Request) -> dict[str, Any]:
    sess = require_session(request, verify_csrf=True)
    revoked = rotate_passphrase(
        data.current_passphrase,
        data.new_passphrase,
        keep_session_token=sess.token,
    )
    return {"status": "ok", "rotated": True, "revoked_other_sessions": revoked}


@app.post("/api/env")
def auth_switch_env(data: EnvSwitchPayload, request: Request) -> dict[str, Any]:
    sess = require_session(request, verify_csrf=True)
    new_env = switch_session_env(sess, data.env)
    return {"status": "ok", "active_env": new_env}


app.include_router(gateway_router)

_STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
_ASSETS_DIR = _STATIC_DIR / "assets"
if _ASSETS_DIR.is_dir():
    app.mount("/assets", StaticFiles(directory=str(_ASSETS_DIR)), name="assets")


@app.get("/{full_path:path}")
def spa_fallback(full_path: str):
    if full_path.startswith("api/") or full_path.startswith(".well-known/"):
        raise HTTPException(status_code=404, detail="Endpoint tidak ditemukan.")
    index_file = _STATIC_DIR / "index.html"
    if not index_file.is_file():
        return JSONResponse(
            status_code=503,
            content={"detail": "Frontend bundle belum dibangun (static/index.html tidak ditemukan)."},
        )
    if full_path:
        candidate = (_STATIC_DIR / full_path).resolve()
        if candidate.is_relative_to(_STATIC_DIR.resolve()) and candidate.is_file():
            return FileResponse(str(candidate))
    return FileResponse(str(index_file))
