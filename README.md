# `locomo.vision` (`v1.0.0`)

**L3 Application & GUI Control Center for [Locomo Agent OS](https://github.com/LocomoIndonesia/locomo-agent-os) (`v12.5.0`)**  
*(Dedicated Control Plane GUI — paired with [locomo.keylocker](https://github.com/LocomoIndonesia/locomo.keylocker))*

[![License](https://img.shields.io/badge/License-Apache_2.0-teal.svg)](./LICENSE)
[![Release](https://img.shields.io/badge/Release-v1.0.0_Control_Center-indigo.svg)](./CHANGELOG.md)
[![Python](https://img.shields.io/badge/Python-3.12-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688.svg)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/Frontend-React_19-61DAFB.svg)](https://react.dev/)
[![BFF Tests](https://img.shields.io/badge/BFF_Tests-3%2F3_PASS-brightgreen.svg)](#2-pengujian-backend-bff)

Antarmuka pusat kendali *real-time* yang berdiri sebagai aplikasi mandiri (`id.locomo.vision`) di atas kernel `locomo.agent` (`LIVE :8000` / `DEV :8100`).

`locomo.vision` dirancang dengan prinsip **Strict Kernel/UI Separation**, **Zero External CDN (100% Offline Bundle)**, dan **Zero Plaintext Secret Exposure (`AD-017`)**.

---

## Arsitektur Sistem

```mermaid
flowchart TB
    OP["Operator / Architect (Browser)"]
    subgraph VISION["locomo.vision (L3 Standalone — 127.0.0.1:8260 / locomo-vision.localhost)"]
        SPA["React 19 + TypeScript + Vite 6 + Tailwind v4 (Offline SPA)"]
        BFF["FastAPI Thin BFF (Argon2id Auth, HttpOnly Cookie, CSRF, SSE Relay, httpx Pool)"]
    end

    subgraph KERNEL["locomo.agent v12.5.0 (L0-L2 Kernel — LIVE :8000 / DEV :8100)"]
        OVR["/system/overview & /events/sse/__global__"]
        MEM["/memory/* (Backfill v2, Soft-Delete Archive/Restore, HNSW, Cortex, Error Lifecycle)"]
        AGT["/tasks/*, /agents/*, /locks/active"]
        REG["/registry/* (OS Service Registry, Audit Chain, 28 Core MCP Tools)"]
        SCH["/scheduler/*, /finops/*, /models/*, /skills/*, /configs/*"]
    end

    OP --> SPA --> BFF
    BFF <-->|"REST + SSE (X-Agent-Name: locomo-vision)"| KERNEL
```

---

## 9 Modul Control Center

| Modul | Route UI | Kemampuan Utama |
| :--- | :--- | :--- |
| **Command Center** | `overview` | KPI `/system/overview`, alert `QUARANTINED`/`DLQ`/`blocked`, dan *Live Global Event Stream* (`__global__` SSE). |
| **Memory & Backfill** | `memory` | Cakupan `AD-015` (`qwen3-embedding:0.6b`, 1024-dim) vs legacy (1536-dim), kontrol batch backfill *single-flight*, builder `HNSW v2`, *deduplicate* / *archive* / *restore* (`cognitive_memories_archive`), & *Semantic Query Debugger*. |
| **Projects & Cortex** | `projects` | Switcher proyek, strip *Traceability Chain* (`Project → Cortex → Tasks → locomo.verify`), fase kognitif, resolve `active_tasks`, `error_traces` (`OPEN`/`RESOLVED`), `changelog`, & *Snapshots Rollback*. |
| **Orchestration** | `tasks` | Monitoring `task_registry`, kesehatan worker agents, dan *active file locks*. |
| **Registry & Audit** | `registry` | OS Service Registry (`Health`/`Sync`/`Approve`), katalog 28 core MCP tools, & verifikasi *Hash-Chained Audit* (`os_audit_chain`). |
| **Scheduler & DLQ** | `scheduler` | Status daemon PG15 `SKIP LOCKED`, daftar job (`os.memory.backfill_batch`, dll.), *Trigger Now*, *Enable/Disable*, & riwayat run. |
| **FinOps & Models** | `finops` | Ringkasan biaya & token, budget cap, inventori model, *Model Diagnostic Runner*, & FinOps ledger. |
| **WikiSkills & Graph** | `knowledge` | Katalog & pencarian semantik WikiSkills, `repo-map.txt` AST viewer, & deterministic *Symbol Lookup*. |
| **Settings & Hub** | `settings` | Inline editor *Global Configs*, aktivasi *Agent Personas*, *Integrations Hub*, & **Rotasi Passphrase Operator**. |

**Fitur Global:** `Ctrl+K` Command Palette, **Environment Switcher `LIVE (:8000)` vs `DEV (:8100)`**, dan *deep-link* ke `locomo.keylocker`.

---

## Struktur Direktori

```text
locomo.vision/
├── backend/
│   ├── Dockerfile              # Python 3.12-slim, unprivileged UID 10002
│   ├── requirements.txt        # FastAPI, Uvicorn, Argon2-cffi, httpx, Pydantic, Pytest
│   ├── app/
│   │   ├── main.py             # Lifespan pool, CSP/Security headers, auth endpoints, SPA fallback
│   │   ├── auth.py             # Argon2id single-owner auth, HttpOnly cookie, CSRF, rate limiter
│   │   ├── config.py           # Settings (LIVE/DEV gateway URL, TTL, data dir)
│   │   └── proxy.py            # Curated allowlisted BFF proxy + SSE relay
│   ├── static/                 # Hasil build offline SPA (di-ignore di Git)
│   └── tests/
│       └── test_bff.py         # Unit, security & contract tests
├── docs/
│   └── ARCHITECTURE.md         # Spesifikasi arsitektur mendalam & kontrak BFF
├── frontend/
│   ├── package.json            # React 19, TypeScript, Vite 6, Tailwind v4, Lucide React
│   └── src/
│       ├── api.ts              # Fetch wrapper + in-memory CSRF + auto-logout 401
│       ├── App.tsx             # Auth gate, sidebar, env switcher, Ctrl+K palette
│       └── pages/              # 9 layar Control Center
├── docker-compose.yml          # Bind 127.0.0.1:8260, cap_drop: ALL, no-new-privileges
├── CHANGELOG.md
├── CONTRIBUTING.md
└── SECURITY.md
```

---

## Menjalankan & Menguji

### 1. Build Frontend & Jalankan Container
```bash
cd frontend
npm install
npm run build

cd ..
docker compose up -d --build
```
Container berjalan di `http://127.0.0.1:8260` (dan melalui Nginx vhost `http://locomo-vision.localhost` bila terhubung ke network `locomo-agent-gateway_default`).

### 2. Pengujian Backend BFF
```bash
docker exec -i -e PYTHONPATH=/app locomo-vision python3 - < backend/tests/test_bff.py
```

### 3. Variabel Lingkungan (`docker-compose.yml`)
| Variabel | Default | Keterangan |
| :--- | :--- | :--- |
| `VISION_PORT` | `8260` | Port host loopback (`127.0.0.1`). |
| `VISION_LIVE_GATEWAY_URL` | `http://locomo-gateway:8000` | Upstream `locomo.agent` LIVE. |
| `VISION_DEV_GATEWAY_URL` | `http://locomo-dev-gateway:8000` | Upstream `locomo.agent` DEV. |
| `VISION_KEYLOCKER_UI_URL` | `http://locomo-keylocker.localhost` | URL deep-link KeyLocker. |
| `VISION_DEFAULT_TARGET_ENV` | `live` | Target awal setelah login (`live` / `dev`). |
| `VISION_SESSION_TTL_MINUTES` | `240` | Masa aktif sesi operator (menit). |

---

## Lisensi & Dokumentasi Terkait
- Arsitektur detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Kebijakan keamanan: [SECURITY.md](SECURITY.md)
- Riwayat rilis: [CHANGELOG.md](CHANGELOG.md)
