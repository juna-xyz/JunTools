# JunTools — Workflow & Project Guidelines

## Mandatory Release Workflow (`dev` → `main` → Vercel)

Mulai **JunTools v2** (Vercel), setiap perubahan kode, fitur baru, perbaikan bug, maupun pembaruan dokumentasi **wajib** mengikuti alur berikut secara berurutan:

1. **Kerjakan & QA di branch `dev`**:
   - Seluruh implementasi, audit UI/UX, dan pengujian dilakukan di branch `dev` terlebih dahulu.
   - Pastikan seluruh pengecekan lolos bersih sebelum commit:
     ```bash
     npx tsc --noEmit
     npx tsc -b --noEmit
     npm run lint
     npm run build
     ```
   - Jika perubahan menyentuh UI, worker WASM, header keamanan, atau `JunNet`, verifikasi secara fungsional (Desktop & Mobile `390×844`).
2. **Merge & Push ke branch `main`**:
   - Setelah `dev` bersih dan terverifikasi, push `dev` ke `origin/dev`, lalu merge ke `main` dan push ke `origin/main` untuk sinkronisasi repositori dan verifikasi GitHub Actions CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).
   - Kembalikan checkout lokal ke branch `dev` setelah push selesai.
3. **Deploy Ulang & Verifikasi Live di Vercel**:
   - Setelah `main` ter-push, pastikan deployment produksi terbaru di Vercel (`https://juntools.vercel.app/`, rencana custom domain `tools.junspace.dev`) berstatus `READY` (otomatis via Vercel Git Integration atau dipicu ulang lewat integration Vercel).
   - Verifikasi pada URL live bahwa `self.crossOriginIsolated === true`, header `COOP`/`COEP`/`CSP`/`Permissions-Policy` aktif sesuai `vercel.json`, dan tidak ada console/network errors.

## Core Technical & Design Guardrails

- **Privacy-First & Zero Fake Metrics**: `JunFiles` (`Image to PDF` #1, Merge PDF, Split PDF, PDF to Image, ZIP Compressor), `JunPicts / JunVids`, dan `JunSR` (3-level Image & Video Upscaler) berjalan 100% lokal di browser. `JunNet` menghubungi endpoint pengukuran publik hanya setelah persetujuan eksplisit pengguna.
- **Cross-Origin Isolation & Multi-Threaded FFmpeg**: Header `Cross-Origin-Opener-Policy: same-origin` dan `Cross-Origin-Embedder-Policy: require-corp` di `vercel.json` wajib terjaga pada semua rute agar `@ffmpeg/core-mt` berjalan multi-threaded dengan fallback otomatis ke `@ffmpeg/core`; permintaan eksternal harus kompatibel COEP (tanpa memicu `ERR_BLOCKED_BY_RESPONSE`).
- **Dark Functional Minimalism (`impeccable`)**: Gunakan palet dasar `#0A0A0C` / `#111216` / `#17191F` / `#38BDF8` tanpa efek *glassmorphism* berlebihan/AI slop, pertahankan tap target mobile ≥ `44×44px`, dan pastikan `StickyMobileBar` sinkron saat pengaturan berubah.
