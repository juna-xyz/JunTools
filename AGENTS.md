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
   - Perbarui `README.md` bersamaan dengan setiap penambahan atau perubahan kode, supaya `README.md` di `main` ikut terbarui lewat PR.
2. **Audit Singkat & PR `dev` → `main`**:
   - Setelah `dev` bersih dan terverifikasi, push ke `origin/dev`, lalu buka Pull Request `dev` → `main`. Jangan push langsung ke `main`.
   - Merge PR setelah GitHub Actions CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) lolos dan temuan Claude Code Review ([`.github/workflows/claude-code-review.yml`](.github/workflows/claude-code-review.yml)) ditangani.
   - Branch permanen hanya `main` dan `dev`. Jangan hapus `dev` setelah PR di-merge; checkout lokal tetap di `dev`.
3. **Deploy Ulang & Verifikasi Live di Vercel**:
   - Setelah PR ter-merge ke `main`, pastikan deployment produksi terbaru di Vercel (`https://juntools.vercel.app/`, rencana custom domain `tools.junspace.dev`) berstatus `READY` (otomatis via Vercel Git Integration atau dipicu ulang lewat integration Vercel).
   - Verifikasi pada URL live bahwa `self.crossOriginIsolated === true`, header `COOP`/`COEP`/`CSP`/`Permissions-Policy` aktif sesuai `vercel.json`, dan tidak ada console/network errors.

## Core Technical & Design Guardrails

- **Privacy-First & Zero Fake Metrics**: `JunFiles` (`Image to PDF` #1, Foto Dokumen, Kompres PDF, Tanda Tangan PDF, Watermark KTP, Pas Foto & KTP, Merge PDF, Split PDF, PDF to Image, ZIP Compressor), `JunPicts / JunVids`, dan `JunSR` (3-level Image & Video Upscaler) berjalan 100% lokal di browser. `JunNet` menghubungi endpoint pengukuran publik hanya setelah persetujuan eksplisit pengguna. Jangan menambah permintaan ke pihak ketiga (CDN, analytics, Google Fonts): font di-host sendiri di `src/assets/fonts` (SIL OFL 1.1, lihat `OFL.txt`) dan CSP `connect-src`/`font-src`/`style-src` hanya `'self'` plus endpoint `JunNet`.
- **Cross-Origin Isolation & Multi-Threaded FFmpeg**: Header `Cross-Origin-Opener-Policy: same-origin` dan `Cross-Origin-Embedder-Policy: require-corp` di `vercel.json` wajib terjaga pada semua rute agar `@ffmpeg/core-mt` berjalan multi-threaded dengan fallback otomatis ke `@ffmpeg/core`; permintaan eksternal harus kompatibel COEP (tanpa memicu `ERR_BLOCKED_BY_RESPONSE`). Setiap `ffmpeg.exec()` wajib dibungkus `withThreadBudget()` (`src/core/ffmpeg-engine.ts`): pool pthread `@ffmpeg/core-mt` cuma 32, jadi thread "auto" FFmpeg bikin proses macet di 0% pada perangkat ≥ 8 core, dan *lookahead pool* x264 crash (`function signature mismatch`) di build WASM ini.
- **Dark Functional Minimalism (`impeccable`)**: Gunakan palet dasar `#0A0A0C` / `#111216` / `#17191F` / `#38BDF8` tanpa efek *glassmorphism* berlebihan/AI slop, pertahankan tap target mobile ≥ `44×44px`, dan pastikan `StickyMobileBar` sinkron saat pengaturan berubah.
