# Changelog — `locomo.vision`

Seluruh perubahan penting pada `locomo.vision` dicatat dalam dokumen ini.

## `[1.0.0]` — 2026-12-26 (Real-Time Factory & Release)
### Ditambahkan
- **Registrasi OS Service Registry (`id.locomo.vision`)**: terdaftar sebagai `service_kind: app_ui`, `origin: first_party`, `trust_tier: 3` (`slug: vision`) pada `locomo.agent` DEV (`:8100`) & LIVE (`:8000`) dengan status `ACTIVE` dan `HEALTHY`.
- **Rotasi Passphrase Operator di UI**: form rotasi pada `SettingsIntegrations` terhubung ke `POST /api/auth/rotate` (proteksi CSRF + verifikasi passphrase lama).
- **Traceability Chain Strip**: tampilan keterlacakan `Project → Cortex Phase → active_tasks → locomo.verify` pada `ProjectsWorkspace`.
- **Inline Global Config Editor**: tombol Edit/Simpan/Batal langsung untuk item konfigurasi pada `SettingsIntegrations`.
- **OWASP Session Invalidation**: `rotate_passphrase()` otomatis mencabut seluruh sesi aktif lain di `_sessions`.
- **Dokumentasi Lengkap**: `README.md`, `CHANGELOG.md`, `SECURITY.md`, `CONTRIBUTING.md`, dan `docs/ARCHITECTURE.md`.

### Diperbaiki (Audit v0.2.0)
- Perbaikan kontrak payload `PUT /api/gateway/personas/{code}` (`PersonaUpdate`: `{"is_active": true}`) dan `PUT /api/gateway/configs/{key}` (`ConfigUpdate`: `{"config_value": "..."}`).
- Perbaikan JSON framing pada SSE `stream_error` menggunakan `json.dumps(...)`.
- Aktivasi shared `httpx.AsyncClient` connection pool melalui FastAPI `lifespan`.
- Eviction bucket IP kedaluwarsa pada *rate limiter* login (`max 1024` IP).
- Auto-logout pada `HTTP 401` di frontend untuk menghentikan loop reconnect `EventSource`.
- Penambahan `busy` guard pada tombol mutatif di `ProjectsWorkspace` dan `MemoryConsole`.

## `[0.2.0]` — 2026-12-26 (Operations, Knowledge & Factory Intelligence)
### Ditambahkan
- 11 BFF proxy routes baru (`/scheduler/*`, `/finops/*`, `/models/*`, `/skills/*`, `/projects/{code}/repo-map`, `/projects/{code}/symbol-lookup`, `/settings/*`, `/configs/*`, `/personas/*`).
- 4 layar SPA baru: `SchedulerOps`, `FinOpsModels`, `KnowledgeGraph`, dan `SettingsIntegrations`.

## `[0.1.0]` — 2026-12-26 (MVP Command Center)
### Ditambahkan
- Scaffold FastAPI Thin BFF (`backend/app/{main,auth,config,proxy}.py`) dengan autentikasi *single-owner passphrase* (Argon2id), cookie `HttpOnly; SameSite=Strict`, CSRF, *rate limiter*, strict CSP, dan switcher `LIVE (:8000)` vs `DEV (:8100)`.
- Scaffold React 19 + TypeScript + Vite 6 + Tailwind v4 offline SPA dengan 5 layar inti (`CommandCenter` + `__global__` SSE, `MemoryConsole` + Soft-Delete Archive/Restore, `ProjectsWorkspace`, `OrchestrationBoard`, `RegistryAudit`) dan `Ctrl+K` Command Palette.
- Container Docker (`127.0.0.1:8260`, `cap_drop: ALL`, UID `10002`) dan Nginx vhost `http://locomo-vision.localhost`.
