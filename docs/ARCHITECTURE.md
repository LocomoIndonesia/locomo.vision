# Arsitektur Teknis `locomo.vision` (`id.locomo.vision`)

Dokumen ini menjelaskan desain internal **L3 Application & GUI Plane** pada ekosistem **Locomo Agent OS (`v12.5.0`)**.

---

## 1. Peran Thin BFF (`backend/`)

FastAPI BFF bertugas sebagai perantara tepercaya antara browser operator dan kernel `locomo.agent`:

1. **Terminasi Autentikasi Lokal (`app/auth.py`)**:
   - Menangani setup awal (`POST /api/auth/setup`), login (`POST /api/auth/login`), logout (`POST /api/auth/logout`), dan rotasi passphrase (`POST /api/auth/rotate`).
   - Menyimpan state `active_env` (`"live"` atau `"dev"`) di sisi server per sesi (`POST /api/env`), sehingga browser tidak pernah memilih URL upstream secara bebas (anti-SSRF).
2. **Curated Allowlist Proxy (`app/proxy.py`)**:
   - Menggunakan satu `httpx.AsyncClient` bersama yang dikelola oleh FastAPI `lifespan` (`max_keepalive_connections=20`, `max_connections=50`).
   - Setiap panggilan menyuntikkan header `X-Agent-Name: locomo-vision` agar jejak audit di `locomo.agent` (`changelog`, `os_audit_chain`, `cortex_state`) selalu teridentifikasi jelas.
   - Seluruh segment path/query divalidasi dengan `_safe_seg()` sebelum membentuk URL upstream.
3. **SSE Relay (`GET /api/gateway/events/sse`)**:
   - Membuka streaming `httpx` ke `/events/sse/{project_code}` (default `__global__`) dan meneruskannya ke browser dengan header `Cache-Control: no-cache` dan `X-Accel-Buffering: no`.
   - Kesalahan stream dibungkus dengan `json.dumps({'detail': str(exc)})` agar framing SSE selalu valid.

---

## 2. Pemetaan Kontrak BFF ↔ `locomo.agent`

| BFF Route (`locomo.vision`) | Upstream Route (`locomo.agent`) | Catatan Kontrak |
| :--- | :--- | :--- |
| `GET /api/gateway/overview` | `GET /system/overview` + `GET /health` | Menggabungkan snapshot kontrol & status kernel |
| `GET /api/gateway/events/sse` | `GET /events/sse/{project_code}` | Mendukung `__global__` untuk Command Center |
| `GET /api/gateway/memory/status` | `GET /memory/status` | Cakupan `AD-015`, HNSW `indisvalid`, duplikat, arsip |
| `POST /api/gateway/memory/backfill/*` | `POST /memory/backfill/{start,cancel}` | Single-flight resumable worker |
| `POST /api/gateway/memory/resolve` | `POST /memory/resolve` | Soft-delete `deduplicate`/`archive` atau `reembed` |
| `GET/POST /api/gateway/memory/archive*` | `GET /memory/archive`, `POST /memory/archive/restore` | Rollback-safe archive viewer & restore |
| `GET/POST /api/gateway/projects/{code}/*` | `/memory/cortex*`, `/memory/changelog`, `/memory/error*`, `/context/{code}/repo-map`, `/context/symbol/lookup` | Manajemen Cortex, error lifecycle, backups, & code graph |
| `GET /api/gateway/tasks`, `/agents`, `/locks` | `GET /tasks`, `GET /agents`, `GET /locks/active` | Orkestrasi & active file locks |
| `GET/POST /api/gateway/registry/*` | `/registry/services*`, `/registry/audit*`, `GET /mcp/manifest` | Manajemen service, approval, & hash-chained audit |
| `GET/POST /api/gateway/scheduler/*` | `/scheduler/{status,jobs,runs}` | Monitoring & trigger job PG15 `SKIP LOCKED` |
| `GET/POST /api/gateway/finops/*`, `/models*` | `/finops/{summary,ledger}`, `/models`, `POST /models/test` | FinOps & diagnostic model |
| `GET/PUT /api/gateway/settings/*`, `/configs/*`, `/personas/*` | `/configs`, `PUT /configs/{key}`, `/personas/active`, `PUT /personas/{code}`, `/integrations` | Memakai skema `ConfigUpdate` & `PersonaUpdate` |

---

## 3. Arsitektur Frontend (`frontend/src/`)

- **Zero Auth Persistence:** CSRF token disimpan hanya di variabel modul `api.ts`. Ketika API mengembalikan `HTTP 401`, `apiFetch` memicu event `locomo-vision:unauthorized` yang langsung mereset state aplikasi ke layar login dan menutup `EventSource` aktif.
- **Anti Double-Submit:** Seluruh tombol mutatif di `MemoryConsole`, `ProjectsWorkspace`, dan `SettingsIntegrations` dilindungi state `busy` / `savingCfg` / `rotating`.
- **Service Discovery:** Endpoint `GET /.well-known/locomo-service.json` mengekspos manifest resmi untuk integrasi ke `os_service_registry` (`id.locomo.vision`, `service_kind: app_ui`).
