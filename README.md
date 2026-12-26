# locomo.vision (`v1.0.0`)

**L3 Control Center GUI** untuk ekosistem **Locomo Agent OS (`v12.5.0`)** — berdiri sebagai aplikasi mandiri (`id.locomo.vision`) yang terhubung ke kernel `locomo.agent` (`LIVE :8000` / `DEV :8100`) melalui Thin BFF FastAPI dan SPA offline React 19 + TypeScript + Tailwind v4.

## Arsitektur & Keamanan
- **Bind Lokal Eksklusif:** `127.0.0.1:8260` + Nginx vhost `http://locomo-vision.localhost`.
- **Single-Owner Auth:** Argon2id passphrase, session cookie `HttpOnly; SameSite=Strict`, proteksi CSRF `X-CSRF-Token`, *sliding-window rate limiter*, strict CSP, dan rotasi passphrase (`POST /api/auth/rotate`).
- **Container Hardening:** unprivileged user `10002`, `cap_drop: ALL`, `no-new-privileges: true`, zero host project mounts.
- **Zero External CDN:** seluruh aset frontend di-bundle lokal ke `backend/static/`.

## Menjalankan
```bash
cd frontend && npm install && npm run build
cd .. && docker compose up -d --build
```
