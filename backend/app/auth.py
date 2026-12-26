"""Single-owner local passphrase auth, HttpOnly session & CSRF protection."""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass
import json
from pathlib import Path
import secrets
import threading
import time
from typing import Optional

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import HTTPException, Request, Response

from app.config import settings

_ph = PasswordHasher(time_cost=2, memory_cost=65536, parallelism=2)
_lock = threading.Lock()
_sessions: dict[str, "Session"] = {}
_login_attempts: dict[str, deque[float]] = {}

_RATE_LIMIT_MAX = 8
_RATE_LIMIT_WINDOW_S = 60.0
_RATE_LIMIT_MAX_IPS = 1024


@dataclass
class Session:
    token: str
    csrf_token: str
    active_env: str  # "live" | "dev"
    created_at: float
    expires_at: float


def _auth_file() -> Path:
    return settings.DATA_DIR / "auth.json"


def is_initialized() -> bool:
    return _auth_file().is_file()


def _check_rate_limit(client_ip: str) -> None:
    now = time.monotonic()
    with _lock:
        # Evict expired buckets to prevent unbounded memory growth
        stale_ips = [
            ip for ip, q in _login_attempts.items()
            if not q or (now - q[-1] > _RATE_LIMIT_WINDOW_S)
        ]
        for ip in stale_ips:
            _login_attempts.pop(ip, None)
        if client_ip not in _login_attempts and len(_login_attempts) >= _RATE_LIMIT_MAX_IPS:
            oldest_ip = next(iter(_login_attempts))
            _login_attempts.pop(oldest_ip, None)

        bucket = _login_attempts.setdefault(client_ip, deque())
        while bucket and now - bucket[0] > _RATE_LIMIT_WINDOW_S:
            bucket.popleft()
        if len(bucket) >= _RATE_LIMIT_MAX:
            raise HTTPException(status_code=429, detail="Terlalu banyak percobaan login. Tunggu 60 detik.")
        bucket.append(now)


def setup_passphrase(passphrase: str) -> Session:
    if len(passphrase or "") < 10:
        raise HTTPException(status_code=422, detail="Passphrase minimal 10 karakter.")
    settings.DATA_DIR.mkdir(parents=True, exist_ok=True)
    auth_path = _auth_file()
    with _lock:
        if auth_path.is_file():
            raise HTTPException(status_code=409, detail="locomo.vision sudah diinisialisasi.")
        payload = {
            "version": 1,
            "passphrase_hash": _ph.hash(passphrase),
            "created_at": time.time(),
        }
        tmp_path = auth_path.with_suffix(".tmp")
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2)
        tmp_path.chmod(0o600)
        tmp_path.replace(auth_path)
    return _create_session()


def verify_and_login(passphrase: str, client_ip: str) -> Session:
    _check_rate_limit(client_ip)
    auth_path = _auth_file()
    if not auth_path.is_file():
        raise HTTPException(status_code=409, detail="Belum diinisialisasi. Lakukan setup passphrase terlebih dahulu.")
    with open(auth_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    try:
        _ph.verify(data["passphrase_hash"], passphrase or "")
    except VerifyMismatchError as exc:
        raise HTTPException(status_code=401, detail="Passphrase salah.") from exc
    return _create_session()


def rotate_passphrase(
    current_passphrase: str,
    new_passphrase: str,
    keep_session_token: Optional[str] = None,
) -> int:
    if len(new_passphrase or "") < 10:
        raise HTTPException(status_code=422, detail="Passphrase baru minimal 10 karakter.")
    auth_path = _auth_file()
    if not auth_path.is_file():
        raise HTTPException(status_code=409, detail="Belum diinisialisasi.")
    with _lock:
        with open(auth_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        try:
            _ph.verify(data["passphrase_hash"], current_passphrase or "")
        except VerifyMismatchError as exc:
            raise HTTPException(status_code=401, detail="Passphrase saat ini salah.") from exc
        payload = {
            "version": 1,
            "passphrase_hash": _ph.hash(new_passphrase),
            "created_at": data.get("created_at", time.time()),
            "rotated_at": time.time(),
        }
        tmp_path = auth_path.with_suffix(".tmp")
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2)
        tmp_path.chmod(0o600)
        tmp_path.replace(auth_path)

        # Invalidate all other active sessions (OWASP session management)
        revoked = 0
        for tok in list(_sessions.keys()):
            if tok != keep_session_token:
                _sessions.pop(tok, None)
                revoked += 1
        return revoked


def _create_session() -> Session:
    now = time.time()
    ttl = settings.SESSION_TTL_MINUTES * 60
    default_env = settings.DEFAULT_ENV if settings.DEFAULT_ENV in {"live", "dev"} else "live"
    sess = Session(
        token=secrets.token_urlsafe(32),
        csrf_token=secrets.token_urlsafe(24),
        active_env=default_env,
        created_at=now,
        expires_at=now + ttl,
    )
    with _lock:
        # Prune expired sessions
        expired = [k for k, v in _sessions.items() if v.expires_at < now]
        for k in expired:
            _sessions.pop(k, None)
        _sessions[sess.token] = sess
    return sess


def set_session_cookie(response: Response, sess: Session, request: Request) -> None:
    is_https = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    response.set_cookie(
        key=settings.COOKIE_NAME,
        value=sess.token,
        httponly=True,
        samesite="strict",
        secure=is_https,
        max_age=settings.SESSION_TTL_MINUTES * 60,
        path="/",
    )


def clear_session(request: Request, response: Response) -> None:
    token = request.cookies.get(settings.COOKIE_NAME)
    if token:
        with _lock:
            _sessions.pop(token, None)
    response.delete_cookie(key=settings.COOKIE_NAME, path="/")


def get_optional_session(request: Request) -> Optional[Session]:
    token = request.cookies.get(settings.COOKIE_NAME)
    if not token:
        return None
    now = time.time()
    with _lock:
        sess = _sessions.get(token)
        if not sess:
            return None
        if sess.expires_at < now:
            _sessions.pop(token, None)
            return None
        return sess


def require_session(request: Request, verify_csrf: bool = False) -> Session:
    sess = get_optional_session(request)
    if not sess:
        raise HTTPException(status_code=401, detail="Sesi tidak valid atau sudah kedaluwarsa.")
    if verify_csrf or request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        hdr = request.headers.get("X-CSRF-Token", "")
        if not hdr or not secrets.compare_digest(hdr, sess.csrf_token):
            raise HTTPException(status_code=403, detail="CSRF token tidak valid.")
    return sess


def switch_session_env(sess: Session, target_env: str) -> str:
    env_clean = (target_env or "").strip().lower()
    if env_clean not in {"live", "dev"}:
        raise HTTPException(status_code=422, detail="env harus 'live' atau 'dev'.")
    with _lock:
        sess.active_env = env_clean
    return env_clean


def reset_auth_state_for_tests() -> None:
    with _lock:
        _sessions.clear()
        _login_attempts.clear()
