# Contributing to `locomo.vision`

Terima kasih telah berkontribusi pada **Locomo Vision Control Center**.

## Alur Branch & Pengembangan
- **`dev`**: branch pengembangan aktif. Semua fitur dan perbaikan dikerjakan dan diuji di `dev` terlebih dahulu.
- **`main`**: branch rilis stabil (fast-forward merge dari `dev` setelah seluruh test lulus).

## Aturan Wajib Kualitas & Keamanan
1. **Zero Business Logic Duplication:** `locomo.vision` adalah Thin BFF + UI. Jangan pernah menghubungkan `locomo.vision` langsung ke PostgreSQL `locomo_memory` atau filesystem `~/.locomo.agent/docs/`.
2. **Offline-First:** dilarang menambahkan referensi CDN eksternal (`fonts.googleapis`, `unpkg`, `jsdelivr`) ke `index.html` atau komponen React.
3. **Zero Unsafe DOM/Storage:** dilarang memakai `localStorage`/`sessionStorage` untuk auth/token, serta dilarang memakai `dangerouslySetInnerHTML`, `innerHTML`, atau `eval()`.
4. **Zero Plaintext Secrets:** jangan pernah melakukan commit token, passphrase, atau file `.env`.

## Checklist Sebelum Commit
```bash
# 1. Typecheck & build produksi frontend
cd frontend && npm run build

# 2. Rebuild container & jalankan unit/contract tests BFF
cd .. && docker compose up -d --build
docker exec -i -e PYTHONPATH=/app locomo-vision python3 - < backend/tests/test_bff.py
```
Pastikan seluruh test lulus (`OK`) dan `http://127.0.0.1:8260/health` mengembalikan `200 OK`.
