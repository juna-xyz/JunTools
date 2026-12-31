# JunTools — Workflow & Project Guidelines

## Mandatory Release Workflow (`dev` → `main` → Vercel)

Mulai **JunTools v2** (Vercel), setiap perubahan kode, fitur baru, perbaikan bug, maupun pembaruan dokumentasi **wajib** mengikuti alur berikut secara berurutan:

1. **Kerjakan & QA di branch `dev`**:
   - Seluruh implementasi, audit UI/UX, dan pengujian dilakukan di branch `dev` terlebih dahulu.
   - Pastikan seluruh pengecekan lolos bersih sebelum commit:
     ```bash
     npm run typecheck
     npm run lint
     npm test
     npm run build
     npm run test:e2e
     ```
   - Perbaikan bug dan logika baru disertai tes: logika di `tests/unit/`, alur halaman di `tests/e2e/`. Perubahan pada perintah `yt-dlp` juga diperiksa dengan [`tests/manual/`](tests/manual/README.md).
   - Jika perubahan menyentuh UI, worker WASM, header keamanan, atau `JunNet`, verifikasi secara fungsional (Desktop & Mobile `390×844`).
   - Perbarui bagian "Yang baru" di `README.md` bersamaan dengan setiap perubahan kode, dengan bahasa sederhana untuk pengguna. Saat versi naik, pindahkan rilis sebelumnya ke `CHANGELOG.md`; detail teknis masuk ke `docs/ARSITEKTUR.md`.
2. **Audit Singkat & PR `dev` → `main`**:
   - Setelah `dev` bersih dan terverifikasi, push ke `origin/dev`, lalu buka Pull Request `dev` → `main`. Jangan push langsung ke `main`.
   - Merge PR setelah GitHub Actions CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) lolos dan temuan Claude Code Review ([`.github/workflows/claude-code-review.yml`](.github/workflows/claude-code-review.yml)) ditangani.
   - Branch permanen hanya `main` dan `dev`. Jangan hapus `dev` setelah PR di-merge; checkout lokal tetap di `dev`.
3. **Deploy Ulang & Verifikasi Live di Vercel**:
   - Setelah PR ter-merge ke `main`, pastikan deployment produksi terbaru di Vercel (`https://juntools.vercel.app/`, rencana custom domain `tools.junspace.dev`) berstatus `READY` (otomatis via Vercel Git Integration atau dipicu ulang lewat integration Vercel).
   - Verifikasi pada URL live bahwa `self.crossOriginIsolated === true`, header `COOP`/`COEP`/`CSP`/`Permissions-Policy` aktif sesuai `vercel.json`, dan tidak ada console/network errors.

## Core Technical & Design Guardrails

- **Privacy-First & Zero Fake Metrics**: `JunFiles` (`Image to PDF` #1, Foto Dokumen, Kompres PDF, Tanda Tangan PDF, Watermark KTP, Pas Foto & KTP, Merge PDF, Split PDF, Atur Halaman PDF, PDF to Image, ZIP Compressor), `JunPicts / JunVids`, `JunSR` (3-level Image & Video Upscaler), dan `JunSave` (Video ke MP3, Unduh YT / IG / TT / FB) berjalan 100% lokal di browser. Unduh YT / IG / TT / FB hanya menyusun perintah `yt-dlp`; jangan membuatnya menghubungi situs media. `JunNet` menghubungi endpoint pengukuran publik hanya setelah persetujuan eksplisit pengguna. Jangan menambah permintaan ke pihak ketiga (CDN, analytics, Google Fonts): font di-host sendiri di `src/assets/fonts` (SIL OFL 1.1, lihat `OFL.txt`) dan CSP `connect-src`/`font-src`/`style-src` hanya `'self'` plus endpoint `JunNet`.
- **Cross-Origin Isolation & Multi-Threaded FFmpeg**: Header `Cross-Origin-Opener-Policy: same-origin` dan `Cross-Origin-Embedder-Policy: require-corp` di `vercel.json` wajib terjaga pada semua rute agar `@ffmpeg/core-mt` berjalan multi-threaded dengan fallback otomatis ke `@ffmpeg/core`; permintaan eksternal harus kompatibel COEP (tanpa memicu `ERR_BLOCKED_BY_RESPONSE`).
- **Dark Functional Minimalism (`impeccable`)**: Gunakan palet dasar `#0A0A0C` / `#111216` / `#17191F` / `#38BDF8` tanpa efek *glassmorphism* berlebihan/AI slop, pertahankan tap target mobile ≥ `44×44px`, dan pastikan `StickyMobileBar` sinkron saat pengaturan berubah.
- **Sumber Tunggal & Aset**: CSP hanya ditulis di `vercel.json` (meta tag dibuat saat build). Rute, judul, halaman HTML per tool, dan sitemap berasal dari `src/core/registry.ts`; jangan menambah *rewrite* SPA. Alamat situs hanya ditulis di `src/core/site.ts`. Tool baru juga perlu panduan dua bahasa di `src/core/tool-guides.ts`, gambar pratinjau (`npm run og`), dan bila menerima file, entri di `src/core/handoff.ts`. File model di `public/models` di-cache selamanya, jadi model baru wajib memakai nama file baru dan SHA-256 baru.
- **Pembaruan Versi**: Service Worker menunggu persetujuan pengguna (`src/core/app-update.ts`). Jangan mengaktifkan `skipWaiting` otomatis, karena tab yang terbuka akan kehilangan chunk dan pekerjaan pengguna.
- **Dwibahasa**: Semua teks untuk pengguna memakai `pick(id, en)` di komponen dan `tr(id, en)` dari `src/core/locale.ts` di modul inti, hook, dan worker (kirim `locale` lewat pesan worker).
- **Salinan PDF**: Salin halaman lewat `src/core/pdf-copy-pages.ts`, bukan `copyPages` bawaan pdf-lib, yang ikut menyimpan halaman lain secara tersembunyi.
