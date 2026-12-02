# JunTools

> **Multi-tool web utility suite 100% client-side (*privacy-first*, zero-bloat, 60fps)** — bagian dari ekosistem **`junspace.dev`** (`tools.junspace.dev`).

[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=0A0A0C)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38BDF8?style=flat-square&logo=tailwindcss&logoColor=0A0A0C)](https://tailwindcss.com/)
[![FFmpeg.wasm](https://img.shields.io/badge/Video-FFmpeg.wasm-007808?style=flat-square)](https://ffmpegwasm.netlify.app/)
[![Privacy](https://img.shields.io/badge/Processing-100%25_Local_Browser-34D399?style=flat-square)](#-7-utilitas-aktif-100-client-side)

**JunTools** dibangun dengan pendekatan *functional minimalism* (desktop & mobile-first ergonomics) untuk mahasiswa, engineer, dan pengguna umum yang membutuhkan utilitas dokumen, gambar, dan video cepat tanpa iklan, tanpa batas file, tanpa watermark, dan tanpa paywall. Seluruh pemrosesan berjalan langsung di browser Anda melalui Web Workers, Canvas, dan WebAssembly — file tidak pernah diunggah ke server mana pun.

---

## ✨ 7 Utilitas Aktif (100% Client-Side)

| Kategori | Utilitas | Rute | Kemampuan Utama |
| :--- | :--- | :--- | :--- |
| **PDF** | **Image to PDF** | `/jpg-to-pdf` | Gabungkan **JPG, PNG, WebP, & HEIC/HEIF (iPhone)** menjadi 1 PDF. Drag-and-drop reorder (`@dnd-kit/react`), rotasi 90°, EXIF auto-fix, ukuran `A4`/`Letter`/`Fit`, orientasi `Auto`/`Portrait`/`Landscape`, margin `0`/`10`/`20mm`, preset `Original`/`Seimbang`/`Kecil (LMS-Ready)`, & paste `Ctrl+V`. |
| **PDF** | **Merge PDF** | `/merge-pdf` | Upload banyak file PDF dengan validasi `%PDF-` dan info jumlah halaman via Web Worker, susun urutan drag-and-drop atau *Sort A–Z / Z–A*, edit nama file output, dan gabungkan menjadi 1 PDF lokal. |
| **PDF** | **Split & Extract PDF** | `/split-pdf` | Upload 1 PDF dengan 2 mode: **Extract Range** (`1-3, 5, 8-10` dengan validasi real-time + pintasan ganjil/genap) menjadi 1 PDF baru, atau **Split All Pages** memecah setiap halaman ke 1 arsip `.zip`. |
| **PDF** | **PDF to Image** | `/pdf-to-image` | Render halaman PDF menjadi gambar **JPG** atau **PNG** menggunakan `pdfjs-dist` (worker aman untuk subpath GitHub Pages). Mendukung semua halaman atau rentang kustom, skala `1x Cepat`, `2x Tajam`, `3x Tinggi`, cleanup kanvas per halaman, & **Download All (.zip)**. |
| **Gambar** | **Image Converter** | `/image-converter` | Konversi **HEIC, HEIF, WebP, AVIF, BMP, GIF, JPG, & PNG** ke **JPG**, **PNG**, atau **WebP**. Kontrol kualitas (`50%–100%`), *resize* (`Original`, `1920px`, `1280px`), pengisian latar `#FFFFFF` otomatis untuk JPG, & **Download All (.zip)**. |
| **Gambar** | **Image Compressor** | `/image-compressor` | Kompresi batch **JPG, PNG, WebP, & HEIC** di Web Worker dengan 3 preset (`Balanced`, `LMS-Ready / Small`, `Custom Quality & Max Width`), metrik penghematan ukuran (`-68%`) per file maupun total, & **Download All (.zip)**. |
| **Video** | **Video Compressor** | `/video-compressor` | Kompresi video **MP4, MOV, WebM, & MKV** ke MP4 (H.264) berbasis **single-threaded `@ffmpeg/core`** (100% kompatibel GitHub Pages tanpa `COOP`/`COEP` atau `SharedArrayBuffer`). Preset `Ringan (WA/LMS 720p)`, `Seimbang (1080p)`, `Ekstra Kecil (480p)`, opsi **Hapus Audio (Mute)**, progress real-time, batal proses, dan cleanup virtual FS otomatis (`deleteFile`). |

---

## 🧱 Arsitektur Modular & Lazy Code-Splitting

Seluruh 7 utilitas terdaftar secara deklaratif di `src/core/registry.ts` menggunakan `React.lazy`, sementara runtime berat terisolasi di chunk asinkron masing-masing sehingga **initial bundle landing page tetap ringan (~90 kB gzip)**:

- `pdfjs-dist` + `pdf.worker.min.mjs` hanya dimuat saat membuka `/pdf-to-image`.
- `@ffmpeg/ffmpeg` + single-threaded `@ffmpeg/core` WASM hanya dimuat saat membuka `/video-compressor` (di-cache native oleh browser).
- `heic-to` hanya di-import saat header ISO BMFF HEIC/HEIF terdeteksi.
- `pdf-lib` hanya di-import di dalam Web Workers (`image-pdf.worker.ts` & `pdf-tools.worker.ts`).
- `fflate` hanya di-import saat mengemas unduhan `.zip`.

```text
JunTools/
├── .github/workflows/deploy.yml       # CI/CD GitHub Actions (tsc, lint, build, deploy Pages)
├── public/
│   ├── 404.html                       # Fallback SPA routing GitHub Pages
│   └── favicon.svg
├── src/
│   ├── components/
│   │   ├── layout/                    # Navbar, Footer, Layout (top-right ambient + dot-grid), PrivacyBadge
│   │   └── ui/                        # Dropzone, GlassCard, ProgressBar, StickyMobileBar
│   ├── core/
│   │   ├── registry.ts                # Tool Registry (7 tool aktif + kategori PDF, Gambar, Video)
│   │   ├── file-validator.ts          # Magic bytes: JPG, PNG, WebP, HEIC, AVIF, BMP, GIF, PDF, MP4/MOV/WebM/MKV
│   │   ├── page-range.ts              # Parser & validator rentang halaman (1-3, 5, 8-10)
│   │   ├── heic.ts                    # Lazy HEIC/HEIF decoder (dynamic import('heic-to'))
│   │   ├── zip.ts                     # Lazy ZIP archiver (dynamic import('fflate'))
│   │   ├── memory.ts                  # ObjectUrlRegistry & downscaled thumbnail (≤320px)
│   │   ├── download.ts                # Sanitasi nama file & Blob download trigger
│   │   └── format.ts                  # Format byte, stempel tanggal, & perbandingan ukuran
│   ├── pages/
│   │   ├── LandingPage.tsx            # Katalog 7 tool dengan filter kategori & tactile cards
│   │   └── NotFoundPage.tsx
│   ├── tools/
│   │   ├── jpg-to-pdf/                # Image to PDF (JPG/PNG/WebP/HEIC)
│   │   ├── image-converter/           # Image Converter
│   │   ├── merge-pdf/                 # Merge PDF
│   │   ├── split-pdf/                 # Split & Extract PDF
│   │   ├── pdf-to-image/              # PDF to Image (pdfjs-dist)
│   │   ├── image-compressor/          # Image Compressor
│   │   └── video-compressor/          # Video Compressor (single-threaded FFmpeg.wasm)
│   ├── workers/
│   │   ├── image-pdf.worker.ts
│   │   ├── image-process.worker.ts
│   │   └── pdf-tools.worker.ts
│   ├── App.tsx
│   └── index.css
├── index.html
├── vite.config.ts
└── package.json
```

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

Workflow `.github/workflows/deploy.yml` otomatis men-deploy branch `main` ke GitHub Pages dan mendeteksi `base_path` melalui `actions/configure-pages@v5` — mendukung penuh subpath (`https://juna-xyz.github.io/JunTools/`) maupun custom domain (`https://tools.junspace.dev/`), termasuk worker `pdfjs-dist` dan aset `@ffmpeg/core` single-threaded tanpa memerlukan header `COOP`/`COEP`.

---

## 📄 Lisensi

Proyek ini dirilis untuk keperluan portofolio dan utilitas terbuka di bawah ekosistem `junspace.dev`.
