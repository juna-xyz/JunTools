# JunTools

> **Multi-tool web utility suite 100% client-side (*privacy-first*, zero-bloat, 60fps, PWA offline-ready)** — bagian dari ekosistem **`junspace.dev`** (`tools.junspace.dev`).

[![Release](https://img.shields.io/badge/Release-v1.2-38BDF8?style=flat-square)](#-riwayat-rilis-changelog)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=0A0A0C)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38BDF8?style=flat-square&logo=tailwindcss&logoColor=0A0A0C)](https://tailwindcss.com/)
[![FFmpeg.wasm](https://img.shields.io/badge/Video-FFmpeg.wasm-007808?style=flat-square)](https://ffmpegwasm.netlify.app/)
[![PWA](https://img.shields.io/badge/PWA-Offline_Ready-34D399?style=flat-square)](#-dukungan-lintas-platform--reliabilitas-harian)
[![Privacy](https://img.shields.io/badge/Processing-100%25_Local_Browser-34D399?style=flat-square)](#-8-utilitas-aktif-100-client-side)

**JunTools** dibangun dengan pendekatan *functional minimalism* (desktop & mobile-first ergonomics) untuk mahasiswa, engineer, dan pengguna harian yang membutuhkan utilitas PDF, gambar, video, dan arsip ZIP cepat tanpa iklan, tanpa batas file, tanpa watermark, dan tanpa paywall. Seluruh pemrosesan berjalan langsung di browser Anda melalui Web Workers, Canvas, dan WebAssembly — file tidak pernah diunggah ke server mana pun.

---

## ✨ 8 Utilitas Aktif (100% Client-Side)

| Kategori | Utilitas | Rute | Kemampuan Utama |
| :--- | :--- | :--- | :--- |
| **PDF** | **Image to PDF** | `/jpg-to-pdf` | Gabungkan **JPG, PNG, WebP, & HEIC/HEIF (iPhone)** menjadi 1 PDF. Drag-and-drop reorder (`@dnd-kit/react`), rotasi 90°, EXIF auto-fix, ukuran `A4`/`Letter`/`Fit`, orientasi `Auto`/`Portrait`/`Landscape`, margin `0`/`10`/`20mm`, preset `Original`/`Seimbang`/`Kecil (LMS-Ready)`, & paste `⌘V` / `Ctrl+V`. |
| **PDF** | **Merge PDF** | `/merge-pdf` | Upload banyak file PDF dengan validasi `%PDF-` dan info jumlah halaman via Web Worker, susun urutan drag-and-drop atau *Sort A–Z / Z–A*, edit nama file output, dan gabungkan menjadi 1 PDF lokal. |
| **PDF** | **Split & Extract PDF** | `/split-pdf` | Upload 1 PDF dengan 2 mode: **Extract Range** (`1-3, 5, 8-10` dengan validasi real-time + pintasan ganjil/genap) menjadi 1 PDF baru, atau **Split All Pages** memecah setiap halaman ke 1 arsip `.zip`. |
| **PDF** | **PDF to Image** | `/pdf-to-image` | Render halaman PDF menjadi gambar **JPG** atau **PNG** menggunakan `pdfjs-dist` (worker aman untuk subpath GitHub Pages). Mendukung semua halaman atau rentang kustom, skala `1x Cepat`, `2x Tajam`, `3x Tinggi`, cleanup kanvas per halaman, & **Download All (.zip)**. |
| **Gambar** | **Image Converter** | `/image-converter` | Konversi **HEIC, HEIF, WebP, AVIF, BMP, GIF, JPG, & PNG** ke **JPG**, **PNG**, atau **WebP**. Kontrol kualitas (`50%–100%`), *resize* (`Original`, `1920px`, `1280px`), pengisian latar `#FFFFFF` otomatis untuk JPG, paste `⌘V` / `Ctrl+V`, & **Download All (.zip)**. |
| **Gambar** | **Image Compressor** | `/image-compressor` | Kompresi batch **JPG, PNG, WebP, & HEIC** di Web Worker dengan 3 preset (`Balanced`, `LMS-Ready / Small`, `Custom Quality & Max Width`), metrik penghematan ukuran (`-68%`) per file maupun total, paste `⌘V` / `Ctrl+V`, & **Download All (.zip)**. |
| **Video** | **Video Compressor** | `/video-compressor` | Kompresi video **MP4, MOV, WebM, & MKV** ke MP4 (H.264) berbasis **single-threaded `@ffmpeg/core`** (100% kompatibel GitHub Pages tanpa `COOP`/`COEP` atau `SharedArrayBuffer`). Preset `Ringan (WA/LMS 720p)`, `Seimbang (1080p)`, `Ekstra Kecil (480p)`, opsi **Hapus Audio (Mute)**, progress real-time, batal proses, & cleanup virtual FS otomatis. |
| **Arsip** | **ZIP Compressor** | `/zip-compressor` | Kemas & kompres **segala jenis file maupun folder bersarang** (`.pdf`, `.docx`, `.pptx`, `.xlsx`, foto, video, teks, kode, dll.) menjadi satu `.zip` via streaming `fflate` di Web Worker. 3 preset DEFLATE (**Cepat L1**, **Seimbang / Smart** [Store untuk media/arsip + L6 untuk teks/dokumen/kode], **Maksimal L9**), filter otomatis file sistem (`.DS_Store`, `._*`, `Thumbs.db`, `__MACOSX`), proteksi anti-Zip-Slip, normalisasi Unicode macOS (NFD → NFC), & penamaan duplikat otomatis (`nama (1).ext`). |

---

## 💻 Dukungan Lintas Platform & Reliabilitas Harian

JunTools dirancang agar terasa native dan tangguh untuk penggunaan harian di seluruh perangkat utama:

- **macOS (Safari, Chrome, Arc, Finder, Retina Display)**:
  - Pintasan papan ketik adaptif menampilkan **`⌘V`** di macOS (dan **`Ctrl+V`** di Windows/Linux) lengkap dengan dukungan `Cmd+V` (`metaKey`).
  - Rendering tipografi Retina (`-webkit-font-smoothing: antialiased`) dan pencegahan *rubber-band overscroll* putih (`overscroll-behavior-y: none` pada `#0A0A0C`).
  - Normalisasi nama file Unicode macOS Finder (**NFD → NFC**) pada seluruh hasil unduhan & arsip ZIP, serta penyaringan otomatis file metadata `.DS_Store` dan `._*`.
- **iOS Safari & Android Chrome (Mobile-First)**:
  - **3-Layer Safari-Safe Image Decoder**: `heic-to/csp` + fallback native `<img>` Safari untuk foto HEIC iPhone → `createImageBitmap` aman tanpa kegagalan opsi → fallback universal `HTMLImageElement` + `<canvas>` main-thread dengan pembatasan aman memori iOS (`≤4096px` / `≤16MP`).
  - **In-App Browser Guard**: Banner halus saat dibuka dari WhatsApp, Instagram, Facebook, Line, atau TikTok browser.
  - **iOS-Safe Download & Web Share**: Penundaan aman `30 detik` sebelum `URL.revokeObjectURL` serta tombol opsional **Bagikan / Simpan** (`navigator.canShare({ files })`).
  - **Screen Wake Lock** (`navigator.wakeLock`) menjaga layar tetap menyala selama pemrosesan berat (Video Compressor, PDF to Image, batch besar, & ZIP Compressor).
  - **Touch Target ≥ 44px** & *Sticky Mobile Action Bar* dengan dukungan *safe-area-inset*.
- **PWA Offline-Ready & Keamanan Ketat**:
  - Dapat diinstal ke *Home Screen* / Desktop via `vite-plugin-pwa` (auto-update Service Worker + aset inti precache aman untuk subpath `/JunTools/`, tanpa membebani cache dengan WASM/worker besar).
  - **Content Security Policy (CSP)** ketat tanpa `'unsafe-eval'`, **Error Boundary** global & per-tool, serta proteksi anti-Zip-Slip & sanitasi nama file lintas OS.

---

## 🧱 Arsitektur Modular & Lazy Code-Splitting

Seluruh 8 utilitas terdaftar secara deklaratif di `src/core/registry.ts` menggunakan `React.lazy`, sementara runtime berat terisolasi di chunk asinkron masing-masing sehingga **initial bundle landing page tetap ringan**:

- `pdfjs-dist` + `pdf.worker.min.mjs` hanya dimuat saat membuka `/pdf-to-image`.
- `@ffmpeg/ffmpeg` + single-threaded `@ffmpeg/core` WASM hanya dimuat saat membuka `/video-compressor`.
- `heic-to/csp` hanya di-import saat header ISO BMFF HEIC/HEIF terdeteksi.
- `pdf-lib` hanya di-import di dalam Web Workers (`image-pdf.worker.ts` & `pdf-tools.worker.ts`).
- `fflate` hanya di-import secara lazy saat mengemas arsip `.zip` (`zip.ts` & `zip-archive.worker.ts`).

```text
JunTools/
├── .github/workflows/deploy.yml       # CI/CD GitHub Actions (tsc, lint, build, deploy Pages)
├── public/
│   ├── 404.html                       # Fallback SPA routing GitHub Pages
│   ├── favicon.svg
│   └── icons/                         # Ikon PWA (192, 512, maskable, apple-touch-icon)
├── src/
│   ├── components/
│   │   ├── layout/                    # Navbar, Footer, Layout, PrivacyBadge, InAppBrowserBanner
│   │   └── ui/                        # Dropzone, ErrorBoundary, GlassCard, ProgressBar, ShareFileButton, StickyMobileBar, WakeLockNotice
│   ├── core/
│   │   ├── registry.ts                # Tool Registry (8 tool aktif: PDF, Gambar, Video, Arsip)
│   │   ├── platform.ts                # Deteksi macOS (⌘V / Ctrl+V) & filter file sistem (.DS_Store, ._*)
│   │   ├── file-validator.ts          # Magic bytes: JPG, PNG, WebP, HEIC, AVIF, BMP, GIF, PDF, MP4/MOV/WebM/MKV
│   │   ├── image-decoder.ts           # 3-layer Safari-safe image decoder (heic-to/csp → bitmap → canvas)
│   │   ├── bitmap-utils.ts            # safeCreateImageBitmap & klasifikasi error dekode
│   │   ├── page-range.ts              # Parser & validator rentang halaman (1-3, 5, 8-10)
│   │   ├── heic.ts                    # Lazy HEIC/HEIF decoder (heic-to/csp)
│   │   ├── zip.ts                     # Anti-Zip-Slip, NFC Unicode, deduplikasi path, & helper ZIP
│   │   ├── useWakeLock.ts             # Screen Wake Lock API hook dengan re-acquire otomatis
│   │   ├── memory.ts                  # ObjectUrlRegistry & downscaled thumbnail (≤320px)
│   │   ├── download.ts                # Sanitasi nama file (NFC), iOS-safe 30s revoke, & Web Share API
│   │   └── format.ts                  # Format byte, stempel tanggal, & perbandingan ukuran
│   ├── pages/
│   │   ├── LandingPage.tsx            # Katalog 8 tool dengan filter kategori & tactile cards
│   │   └── NotFoundPage.tsx
│   ├── tools/
│   │   ├── jpg-to-pdf/                # Image to PDF (JPG/PNG/WebP/HEIC)
│   │   ├── image-converter/           # Image Converter
│   │   ├── merge-pdf/                 # Merge PDF
│   │   ├── split-pdf/                 # Split & Extract PDF
│   │   ├── pdf-to-image/              # PDF to Image (pdfjs-dist)
│   │   ├── image-compressor/          # Image Compressor
│   │   ├── video-compressor/          # Video Compressor (single-threaded FFmpeg.wasm)
│   │   └── zip-compressor/            # Universal File to ZIP Compressor (streaming fflate Worker)
│   ├── workers/
│   │   ├── image-pdf.worker.ts
│   │   ├── image-process.worker.ts
│   │   ├── pdf-tools.worker.ts
│   │   └── zip-archive.worker.ts
│   ├── App.tsx
│   └── index.css
├── index.html
├── vite.config.ts
└── package.json
```

---

## 📋 Riwayat Rilis (Changelog)

### `v1.2` — Universal ZIP Compressor & Optimasi macOS
- **Tool Baru `/zip-compressor` (Kategori `Arsip`)**: Kompres segala format file & folder bersarang menjadi satu `.zip` via streaming `fflate` di Web Worker dengan 3 preset DEFLATE (**Cepat**, **Seimbang / Smart**, **Maksimal**), filter otomatis file sistem (`.DS_Store`, `._*`, `Thumbs.db`, `__MACOSX`), proteksi anti-Zip-Slip, normalisasi Unicode NFD → NFC, dan penamaan duplikat deterministik (`nama (1).ext`).
- **Optimasi Lintas Platform macOS**: Pintasan adaptif **`⌘V`** di macOS (`Cmd+V` / `metaKey`) vs **`Ctrl+V`** di Windows/Linux, font smoothing Retina & anti *rubber-band overscroll* putih, normalisasi nama file Finder NFD → NFC, serta penyaringan otomatis `.DS_Store`/`._*` saat drag multi-file dari Finder.
- **Verifikasi & Dokumentasi**: Pembaruan versi `1.2.0`, dokumentasi rilis lengkap, dan pengujian E2E termasuk verifikasi ekstraksi arsip `fflate` serta uji desktop WebKit.

### `v1.1` — Perbaikan Dekode iOS Safari & Reliabilitas Daily-Use
- **3-Layer Safari-Safe Image Decoder**: Memperbaiki kegagalan dekode foto galeri iPhone di iOS Safari melalui `heic-to/csp` + fallback native `<img>` Safari, `safeCreateImageBitmap`, dan fallback universal `HTMLImageElement` + `<canvas>` dengan batas aman memori iOS (`≤4096px` / `≤16MP`).
- **4 Lapisan Reliabilitas Harian**: In-App Browser Guard (WhatsApp/IG/FB/Line/TikTok), jeda aman `30 detik` sebelum `URL.revokeObjectURL` + tombol **Bagikan / Simpan** berbasis Web Share API, **Screen Wake Lock** untuk proses berat, **React Error Boundary** global & per-tool, serta **PWA (`vite-plugin-pwa`)** auto-update aman untuk subpath `/JunTools/`.

### `v1.0` — Rilis Baseline 7 Tool Aktif & Hardening Keamanan
- **7 Tool Aktif**: Image to PDF, Image Converter, Merge PDF, Split & Extract PDF, PDF to Image (`pdfjs-dist`), Image Compressor, dan Video Compressor (`@ffmpeg/core` single-threaded).
- **Desain Simplicity & Mobile UX**: Tema gelap minimal dengan *single-directional top-right ambient light*, hierarki judul kartu tegas, touch target `≥ 44px`, dan *Sticky Mobile Action Bar*.
- **Audit Keamanan v1**: CSP ketat tanpa `'unsafe-eval'`, sanitasi nama file anti-XSS & anti-Zip-Slip, isolasi memori ObjectURL/canvas, dan pinning versi aset eksternal.

---

## 🚀 Menjalankan Secara Lokal

Prasyarat: **Node.js 20+** (disarankan Node 22) dan **npm**.

```bash
# 1. Clone repositori
git clone https://github.com/juna-xyz/JunTools.git
cd JunTools

# 2. Install dependensi
npm install

# 3. Jalankan development server
npm run dev
```

Perintah verifikasi:

```bash
npx tsc --noEmit      # Type-check ketat TypeScript
npx tsc -b --noEmit   # Project references type-check
npm run lint          # Oxlint
npm run build         # Production build (default base '/')
npm run preview       # Pratinjau build produksi
```

---

## 🌐 Deployment ke GitHub Pages

Workflow `.github/workflows/deploy.yml` otomatis men-deploy branch `main` ke GitHub Pages dan mendeteksi `base_path` melalui `actions/configure-pages@v5` — mendukung penuh subpath (`https://juna-xyz.github.io/JunTools/`) maupun custom domain (`https://tools.junspace.dev/`), termasuk Service Worker PWA, worker `pdfjs-dist`, streaming `fflate` worker, dan aset `@ffmpeg/core` single-threaded tanpa memerlukan header `COOP`/`COEP`.

---

## 📄 Lisensi

Proyek ini dirilis untuk keperluan portofolio dan utilitas terbuka di bawah ekosistem `junspace.dev`.
