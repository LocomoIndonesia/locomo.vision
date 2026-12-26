# Security Policy — `locomo.vision`

`locomo.vision` beroperasi sebagai **L3 Control Center** yang memiliki akses administratif ke API `locomo.agent`. Karena itu seluruh lapisan desain mengikuti prinsip *fail-closed* dan *zero secret exposure*.

## Kontrol Keamanan yang Diterapkan

1. **Isolasi Jaringan & Container**
   - Container hanya mempublikasikan port ke loopback `127.0.0.1:8260` (tidak terekspos ke `0.0.0.0`).
   - Berjalan sebagai user non-privileged `UID/GID 10002` dengan `cap_drop: [ALL]` dan `security_opt: [no-new-privileges:true]`.
   - Zero host project mounts; hanya volume terisolasi `vision_data` (`/var/lib/locomo-vision`, mode `0700`) untuk menyimpan hash passphrase (`auth.json`, mode `0600`).

2. **Autentikasi, Sesi & Proteksi CSRF**
   - **Single-Owner Passphrase:** di-hash dengan **Argon2id** (`argon2-cffi`, `time_cost=2`, `memory_cost=65536`).
   - **Session Cookie:** token acak kriptografis (`secrets.token_urlsafe(32)`) disimpan dalam cookie `HttpOnly; SameSite=Strict` (otomatis `Secure` di balik HTTPS).
   - **Zero Web Storage Auth:** tidak ada token sesi atau kredensial yang disimpan di `localStorage` maupun `sessionStorage`; token CSRF hanya hidup di memori JS.
   - **CSRF Protection:** seluruh endpoint mutatif (`POST`, `PUT`, `PATCH`, `DELETE`) mewajibkan header `X-CSRF-Token` yang divalidasi dengan `secrets.compare_digest`.
   - **Rate Limiting:** login dibatasi maks 8 percobaan per 60 detik per IP dengan eviction bucket kedaluwarsa.
   - **Session Invalidation:** rotasi passphrase (`POST /api/auth/rotate`) mencabut seluruh sesi aktif lain.

3. **Content Security Policy & Path Guard**
   - Header keamanan aktif pada setiap respons: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, dan CSP `default-src 'self'; script-src 'self'; frame-ancestors 'none'`.
   - Bundle frontend 100% offline (zero external CDN).
   - Seluruh parameter path/query (`project_code`, `slug`, `job_key`, `config_key`) divalidasi oleh `_safe_seg()` terhadap allowlist `^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$` sebelum diteruskan ke upstream.

4. **Zero Secret Exposure (`AD-017`)**
   - `locomo.vision` tidak menyimpan API key, SSH key, maupun `.env` produksi. Aksi manajemen rahasia dan deploy produksi di-deep-link ke `locomo.keylocker`.

## Pelaporan Celah Keamanan
Laporkan temuan keamanan secara privat kepada maintainer `LocomoIndonesia` sebelum membuka issue publik.
