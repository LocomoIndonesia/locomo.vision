"""Curated BFF proxy to locomo.agent (LIVE :8000 / DEV :8100)."""
from __future__ import annotations

import json
import re
from typing import Any, Optional

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
import httpx
from pydantic import BaseModel

from app.auth import Session, require_session
from app.config import settings

router = APIRouter(prefix="/api/gateway", tags=["Gateway Proxy"])

_SAFE_SEGMENT_RE = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$")
_http_client: Optional[httpx.AsyncClient] = None


async def init_http_client() -> None:
    global _http_client
    if _http_client is None:
        _http_client = httpx.AsyncClient(
            limits=httpx.Limits(max_keepalive_connections=20, max_connections=50),
        )


async def close_http_client() -> None:
    global _http_client
    if _http_client is not None:
        await _http_client.aclose()
        _http_client = None


def _safe_seg(value: str, label: str = "identifier") -> str:
    if not value or ".." in value or "/" in value or "\\" in value or not _SAFE_SEGMENT_RE.fullmatch(value):
        raise HTTPException(status_code=400, detail=f"Invalid {label}.")
    return value


def _target_base_url(sess: Session) -> str:
    return settings.DEV_GATEWAY_URL if sess.active_env == "dev" else settings.LIVE_GATEWAY_URL


async def _proxy_json(
    sess: Session,
    method: str,
    path: str,
    *,
    params: Optional[dict[str, Any]] = None,
    json_body: Optional[dict[str, Any]] = None,
    timeout: float = 20.0,
) -> Any:
    base = _target_base_url(sess)
    headers = {"X-Agent-Name": "locomo-vision"}
    try:
        if _http_client is not None:
            resp = await _http_client.request(
                method, f"{base}{path}", params=params, json=json_body, headers=headers, timeout=timeout
            )
        else:
            async with httpx.AsyncClient(timeout=timeout) as client:
                resp = await client.request(method, f"{base}{path}", params=params, json=json_body, headers=headers)
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gateway ({sess.active_env.upper()}) tidak dapat dijangkau: {exc}",
        ) from exc

    if resp.status_code >= 400:
        detail: Any
        try:
            detail = resp.json().get("detail", resp.text)
        except Exception:
            detail = resp.text
        raise HTTPException(status_code=resp.status_code, detail=detail)
    return resp.json()


# ── Command Center & SSE ──────────────────────────────────────────────────────
@router.get("/overview")
async def gateway_overview(request: Request):
    sess = require_session(request)
    overview = await _proxy_json(sess, "GET", "/system/overview")
    health = await _proxy_json(sess, "GET", "/health")
    return {"active_env": sess.active_env, "health": health, "overview": overview}


@router.get("/events/sse")
async def gateway_events_sse(request: Request, project_code: str = "__global__"):
    sess = require_session(request)
    safe_code = _safe_seg(project_code, "project_code")
    base = _target_base_url(sess)
    url = f"{base}/events/sse/{safe_code}"

    async def stream_gen():
        try:
            async with httpx.AsyncClient(timeout=None) as client:
                async with client.stream("GET", url, headers={"X-Agent-Name": "locomo-vision"}) as resp:
                    async for chunk in resp.aiter_text():
                        if await request.is_disconnected():
                            break
                        yield chunk
        except Exception as exc:
            yield f"event: stream_error\ndata: {json.dumps({'detail': str(exc)})}\n\n"

    return StreamingResponse(
        stream_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# ── Cognitive Memory & Backfill Console ───────────────────────────────────────
@router.get("/memory/status")
async def gateway_memory_status(request: Request, project_code: Optional[str] = None, top_projects: int = 50):
    sess = require_session(request)
    params: dict[str, Any] = {"top_projects": top_projects}
    if project_code:
        params["project_code"] = _safe_seg(project_code, "project_code")
    return await _proxy_json(sess, "GET", "/memory/status", params=params)


@router.post("/memory/backfill/start")
async def gateway_backfill_start(request: Request, body: dict[str, Any]):
    sess = require_session(request, verify_csrf=True)
    return await _proxy_json(sess, "POST", "/memory/backfill/start", json_body=body, timeout=30.0)


@router.get("/memory/backfill/status")
async def gateway_backfill_status(request: Request):
    sess = require_session(request)
    return await _proxy_json(sess, "GET", "/memory/backfill/status")


@router.post("/memory/backfill/cancel")
async def gateway_backfill_cancel(request: Request):
    sess = require_session(request, verify_csrf=True)
    return await _proxy_json(sess, "POST", "/memory/backfill/cancel")


@router.post("/memory/resolve")
async def gateway_memory_resolve(request: Request, body: dict[str, Any]):
    sess = require_session(request, verify_csrf=True)
    return await _proxy_json(sess, "POST", "/memory/resolve", json_body=body, timeout=60.0)


@router.get("/memory/archive")
async def gateway_memory_archive(request: Request, project_code: Optional[str] = None, batch_id: Optional[str] = None, limit: int = 50):
    sess = require_session(request)
    params: dict[str, Any] = {"limit": limit}
    if project_code:
        params["project_code"] = _safe_seg(project_code, "project_code")
    if batch_id:
        params["batch_id"] = _safe_seg(batch_id, "batch_id")
    return await _proxy_json(sess, "GET", "/memory/archive", params=params)


@router.post("/memory/archive/restore")
async def gateway_memory_archive_restore(request: Request, body: dict[str, Any]):
    sess = require_session(request, verify_csrf=True)
    return await _proxy_json(sess, "POST", "/memory/archive/restore", json_body=body, timeout=60.0)


@router.post("/memory/query")
async def gateway_memory_query(request: Request, body: dict[str, Any]):
    sess = require_session(request, verify_csrf=True)
    return await _proxy_json(sess, "POST", "/memory/query", json_body=body, timeout=60.0)


@router.post("/memory/index/build-hnsw-v2")
async def gateway_build_hnsw_v2(request: Request, body: Optional[dict[str, Any]] = None):
    sess = require_session(request, verify_csrf=True)
    return await _proxy_json(sess, "POST", "/memory/index/build-hnsw-v2", json_body=body or {}, timeout=120.0)


# ── Project & Cortex Workspace ────────────────────────────────────────────────
@router.get("/projects")
async def gateway_projects(request: Request):
    sess = require_session(request)
    return await _proxy_json(sess, "GET", "/projects")


@router.get("/projects/{project_code}/cortex")
async def gateway_project_cortex(request: Request, project_code: str):
    sess = require_session(request)
    code = _safe_seg(project_code, "project_code")
    return await _proxy_json(sess, "GET", "/memory/cortex", params={"project_code": code})


@router.post("/projects/{project_code}/cortex/transition")
async def gateway_project_cortex_transition(request: Request, project_code: str, body: dict[str, Any]):
    sess = require_session(request, verify_csrf=True)
    code = _safe_seg(project_code, "project_code")
    payload = {**body, "project_code": code}
    return await _proxy_json(sess, "POST", "/memory/cortex/transition", json_body=payload)


@router.post("/projects/{project_code}/cortex/tasks/resolve")
async def gateway_project_task_resolve(request: Request, project_code: str, body: dict[str, Any]):
    sess = require_session(request, verify_csrf=True)
    code = _safe_seg(project_code, "project_code")
    payload = {**body, "project_code": code}
    return await _proxy_json(sess, "POST", "/memory/cortex/tasks/resolve", json_body=payload)


@router.get("/projects/{project_code}/changelog")
async def gateway_project_changelog(request: Request, project_code: str, limit: int = 50):
    sess = require_session(request)
    code = _safe_seg(project_code, "project_code")
    return await _proxy_json(sess, "GET", "/memory/changelog", params={"project_code": code, "limit": limit})


@router.get("/projects/{project_code}/errors")
async def gateway_project_errors(request: Request, project_code: str, status: str = "ALL", limit: int = 50):
    sess = require_session(request)
    code = _safe_seg(project_code, "project_code")
    return await _proxy_json(sess, "GET", "/memory/error", params={"project_code": code, "status": status, "limit": limit})


@router.post("/projects/{project_code}/errors/resolve")
async def gateway_project_errors_resolve(request: Request, project_code: str, body: dict[str, Any]):
    sess = require_session(request, verify_csrf=True)
    code = _safe_seg(project_code, "project_code")
    payload = {**body, "project_code": code}
    return await _proxy_json(sess, "POST", "/memory/error/resolve", json_body=payload)


@router.get("/projects/{project_code}/backups")
async def gateway_project_backups(request: Request, project_code: str):
    sess = require_session(request)
    code = _safe_seg(project_code, "project_code")
    return await _proxy_json(sess, "GET", "/memory/cortex/backups", params={"project_code": code})


@router.post("/projects/{project_code}/cortex/rollback")
async def gateway_project_cortex_rollback(request: Request, project_code: str, body: dict[str, Any]):
    sess = require_session(request, verify_csrf=True)
    code = _safe_seg(project_code, "project_code")
    payload = {**body, "project_code": code}
    return await _proxy_json(sess, "POST", "/memory/cortex/rollback", json_body=payload)


# ── Orchestration, Agents & Locks ─────────────────────────────────────────────
@router.get("/tasks")
async def gateway_tasks(request: Request, project_code: Optional[str] = None, status: Optional[str] = None):
    sess = require_session(request)
    params: dict[str, Any] = {}
    if project_code:
        params["project_code"] = _safe_seg(project_code, "project_code")
    if status:
        params["status"] = _safe_seg(status, "status")
    return await _proxy_json(sess, "GET", "/tasks", params=params)


@router.get("/agents")
async def gateway_agents(request: Request):
    sess = require_session(request)
    return await _proxy_json(sess, "GET", "/agents")


@router.get("/locks")
async def gateway_locks(request: Request):
    sess = require_session(request)
    return await _proxy_json(sess, "GET", "/locks/active")


# ── Service & MCP Registry + Audit Chain ──────────────────────────────────────
@router.get("/registry/services")
async def gateway_registry_services(request: Request):
    sess = require_session(request)
    return await _proxy_json(sess, "GET", "/registry/services")


@router.post("/registry/services/{slug}/approve")
async def gateway_registry_approve(request: Request, slug: str):
    sess = require_session(request, verify_csrf=True)
    safe_slug = _safe_seg(slug, "slug")
    return await _proxy_json(sess, "POST", f"/registry/services/{safe_slug}/approve")


@router.post("/registry/services/{slug}/sync")
async def gateway_registry_sync(request: Request, slug: str):
    sess = require_session(request, verify_csrf=True)
    safe_slug = _safe_seg(slug, "slug")
    return await _proxy_json(sess, "POST", f"/registry/services/{safe_slug}/sync")


@router.post("/registry/services/{slug}/health")
async def gateway_registry_health(request: Request, slug: str):
    sess = require_session(request, verify_csrf=True)
    safe_slug = _safe_seg(slug, "slug")
    return await _proxy_json(sess, "POST", f"/registry/services/{safe_slug}/health")


@router.get("/registry/audit")
async def gateway_registry_audit(request: Request, limit: int = 50):
    sess = require_session(request)
    audit = await _proxy_json(sess, "GET", "/registry/audit", params={"limit": limit})
    verify = await _proxy_json(sess, "GET", "/registry/audit/verify")
    return {"verify": verify, "audit": audit}


@router.get("/mcp/manifest")
async def gateway_mcp_manifest(request: Request):
    sess = require_session(request)
    return await _proxy_json(sess, "GET", "/mcp/manifest")


# ── Tahap 3: Scheduler & DLQ Ops ──────────────────────────────────────────────
@router.get("/scheduler/overview")
async def gateway_scheduler_overview(request: Request, limit: int = 30):
    sess = require_session(request)
    status = await _proxy_json(sess, "GET", "/scheduler/status")
    jobs = await _proxy_json(sess, "GET", "/scheduler/jobs")
    runs = await _proxy_json(sess, "GET", "/scheduler/runs", params={"limit": limit})
    return {"status": status, "jobs": jobs, "runs": runs}


@router.post("/scheduler/jobs/{job_key}/run")
async def gateway_scheduler_run(request: Request, job_key: str):
    sess = require_session(request, verify_csrf=True)
    safe_key = _safe_seg(job_key, "job_key")
    return await _proxy_json(sess, "POST", f"/scheduler/jobs/{safe_key}/run", timeout=60.0)


@router.post("/scheduler/jobs/{job_key}/toggle")
async def gateway_scheduler_toggle(request: Request, job_key: str):
    sess = require_session(request, verify_csrf=True)
    safe_key = _safe_seg(job_key, "job_key")
    return await _proxy_json(sess, "POST", f"/scheduler/jobs/{safe_key}/toggle")


# ── Tahap 3: FinOps & Model Lab ───────────────────────────────────────────────
@router.get("/finops/overview")
async def gateway_finops_overview(request: Request, limit: int = 40):
    sess = require_session(request)
    summary = await _proxy_json(sess, "GET", "/finops/summary")
    ledger = await _proxy_json(sess, "GET", "/finops/ledger", params={"limit": limit})
    return {"summary": summary, "ledger": ledger}


@router.get("/models")
async def gateway_models(request: Request):
    sess = require_session(request)
    return await _proxy_json(sess, "GET", "/models")


@router.post("/models/test")
async def gateway_models_test(request: Request):
    sess = require_session(request, verify_csrf=True)
    return await _proxy_json(sess, "POST", "/models/test", timeout=60.0)


# ── Tahap 3: Knowledge & Code Graph ───────────────────────────────────────────
@router.get("/skills")
async def gateway_skills(request: Request, q: Optional[str] = None):
    sess = require_session(request)
    if q and q.strip():
        return await _proxy_json(sess, "GET", "/skills/search", params={"q": q.strip()})
    return await _proxy_json(sess, "GET", "/skills/catalog/all")


@router.get("/projects/{project_code}/repo-map")
async def gateway_repo_map(request: Request, project_code: str):
    sess = require_session(request)
    code = _safe_seg(project_code, "project_code")
    return await _proxy_json(sess, "GET", f"/context/{code}/repo-map")


@router.post("/projects/{project_code}/symbol-lookup")
async def gateway_symbol_lookup(request: Request, project_code: str, body: dict[str, Any]):
    sess = require_session(request, verify_csrf=True)
    code = _safe_seg(project_code, "project_code")
    return await _proxy_json(sess, "POST", "/context/symbol/lookup", json_body={**body, "project_code": code})


# ── Tahap 3: Settings & Integrations ──────────────────────────────────────────
@router.get("/settings/overview")
async def gateway_settings_overview(request: Request):
    sess = require_session(request)
    configs = await _proxy_json(sess, "GET", "/configs")
    personas = await _proxy_json(sess, "GET", "/personas/active")
    integrations = await _proxy_json(sess, "GET", "/integrations")
    return {"configs": configs, "personas": personas, "integrations": integrations}


@router.put("/configs/{key}")
async def gateway_update_config(request: Request, key: str, body: dict[str, Any]):
    sess = require_session(request, verify_csrf=True)
    safe_key = _safe_seg(key, "config_key")
    val = body.get("config_value") if "config_value" in body else body.get("value", "")
    return await _proxy_json(sess, "PUT", f"/configs/{safe_key}", json_body={"config_value": str(val)})


@router.put("/personas/{code}")
async def gateway_activate_persona(request: Request, code: str, body: Optional[dict[str, Any]] = None):
    sess = require_session(request, verify_csrf=True)
    safe_code = _safe_seg(code, "persona_code")
    payload = body if body else {"is_active": True}
    return await _proxy_json(sess, "PUT", f"/personas/{safe_code}", json_body=payload)

