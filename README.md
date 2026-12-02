# JunTools

> **Multi-tool web utility suite 100% client-side (*privacy-first*, zero-bloat, 60fps)** — bagian dari ekosistem **`junspace.dev`** (`tools.junspace.dev`).

[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=0A0A0C)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38BDF8?style=flat-square&logo=tailwindcss&logoColor=0A0A0C)](https://tailwindcss.com/)
[![pdf-lib](https://img.shields.io/badge/PDF_Engine-pdf--lib-10B981?style=flat-square)](https://pdf-lib.js.org/)
[![Privacy](https://img.shields.io/badge/Processing-100%25_Local_Browser-34D399?style=flat-square)](#fitur-utilitas-aktif)

**JunTools** dibangun dengan pendekatan *functional minimalism* untuk mahasiswa, engineer, dan pengguna umum yang membutuhkan utilitas file cepat tanpa iklan, tanpa batas jumlah file, tanpa watermark, dan tanpa paywall. Seluruh pemrosesan berjalan langsung di browser Anda melalui Web Workers dan Canvas/WASM — file tidak pernah diunggah ke server mana pun.

---

## ✨ Fitur Utilitas Aktif (5 Tool Client-Side)

| Utilitas | Rute | Kemampuan Utama |
| :--- | :--- | :--- |
| **Image to PDF** | `/jpg-to-pdf` | Gabungkan **JPG, PNG, WebP, & HEIC/HEIF (foto iPhone)** menjadi 1 PDF. Drag-and-drop reorder (`@dnd-kit/react`), rotasi 90°, EXIF auto-fix, ukuran `A4`/`Letter`/`Fit`, orientasi `Auto`/`Portrait`/`Landscape`, margin `0`/`10`/`20mm`, preset `Original`/`Seimbang`/`Kecil (LMS-Ready)`, validasi *magic bytes*, & paste `Ctrl+V`. |
| **Image Converter** | `/image-converter` | Konversi **HEIC, HEIF, WebP, AVIF, BMP, GIF, JPG, & PNG** ke **JPG**, **PNG**, atau **WebP**. Kontrol kualitas (`50%–100%`), *resize* (`Original`, `1920px`, `1280px`), pengisian latar `#FFFFFF` otomatis saat konversi transparan ke JPG, unduh per file, & **Download All (.zip)** via `fflate`. |
| **Merge PDF** | `/merge-pdf` | Upload banyak file PDF dengan validasi signature `%PDF-` dan pembacaan jumlah halaman otomatis via Web Worker, susun urutan dengan drag-and-drop atau *Sort A–Z / Z–A*, edit nama file output, dan gabungkan menjadi 1 PDF secara lokal. |
| **Split & Extract PDF** | `/split-pdf` | Upload 1 PDF dan pilih 2 mode: **Extract Range** (`1-3, 5, 8-10` dengan validasi real-time + pintasan ganjil/genap) menjadi 1 PDF baru, atau **Split All Pages** untuk memecah tiap halaman menjadi PDF terpisah yang otomatis dikemas dalam 1 `.zip`. |
| **Image Compressor** | `/image-compressor` | Kompresi batch **JPG, PNG, WebP, & HEIC** via Web Worker dengan 3 preset (`Balanced`, `LMS-Ready / Small`, `Custom Quality & Max Width`), menampilkan persentase penghematan (`-68%`) per file maupun total batch, serta **Download All (.zip)**. |

---

## 🧱 Arsitektur Code-Split & Zero-Bloat

Seluruh tool terdaftar secara deklaratif di `src/core/registry.ts` menggunakan `React.lazy`, sedangkan library berat (`pdf-lib`, `heic-to`, `fflate`) dipisahkan melalui *dynamic import* agar **bundle awal halaman utama tetap sangat ringan**:

- `heic-to` hanya diunduh secara lazy jika pengguna benar-benar memasukkan file ber-header ISO BMFF HEIC/HEIF.
- `pdf-lib` hanya di-import di dalam Web Worker (`image-pdf.worker.ts` & `pdf-tools.worker.ts`) saat operasi PDF dijalankan.
- `fflate` hanya di-import saat pengguna mengunduh arsip `.zip`.

```text
JunTools/
├── .github/workflows/deploy.yml       # CI/CD GitHub Actions (tsc, lint, build, Pages deploy)
├── public/
│   ├── 404.html                       # Fallback SPA routing GitHub Pages
│   └── favicon.svg
├── src/
│   ├── components/
│   │   ├── layout/                    # Navbar, Footer, Layout, PrivacyBadge
│   │   └── ui/                        # Dropzone (corner brackets), GlassCard, ProgressBar
│   ├── core/
│   │   ├── registry.ts                # Tool Registry (5 tool aktif + React.lazy)
│   │   ├── file-validator.ts          # Magic bytes: JPG, PNG, WebP, HEIC, AVIF, BMP, GIF, PDF
│   │   ├── heic.ts                    # Deteksi ISO BMFF & lazy decode via dynamic import('heic-to')
│   │   ├── zip.ts                     # Lazy ZIP archiver via dynamic import('fflate')
│   │   ├── memory.ts                  # ObjectUrlRegistry & downscaled thumbnail (≤320px)
│   │   ├── download.ts                # Sanitasi nama file & trigger download Blob
│   │   └── format.ts                  # Format byte, stempel tanggal, & metrik penghematan
│   ├── pages/
│   │   ├── LandingPage.tsx            # Katalog tool dengan filter kategori & tactile cards
│   │   └── NotFoundPage.tsx
│   ├── tools/
│   │   ├── jpg-to-pdf/                # Image to PDF (JPG/PNG/WebP/HEIC)
│   │   ├── image-converter/           # Image Converter (HEIC/WebP/AVIF/BMP/GIF/PNG/JPG)
│   │   ├── merge-pdf/                 # Merge PDF (drag-and-drop reorder)
│   │   ├── split-pdf/                 # Split & Extract PDF (range parser & ZIP export)
│   │   └── image-compressor/          # Image Compressor (Balanced / LMS-Ready / Custom)
│   ├── workers/
│   │   ├── image-pdf.worker.ts        # Worker sekuensial Image → PDF
│   │   ├── image-process.worker.ts    # Worker sekuensial OffscreenCanvas Convert & Compress
│   │   └── pdf-tools.worker.ts        # Worker sekuensial Inspect, Merge, & Split PDF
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

Workflow `.github/workflows/deploy.yml` otomatis men-deploy branch `main` ke GitHub Pages dan mendeteksi `base_path` melalui `actions/configure-pages@v5` — bekerja mulus baik pada subpath repositori (`https://juna-xyz.github.io/JunTools/`) maupun custom domain (`https://tools.junspace.dev/`).

---

## 📄 Lisensi

Proyek ini dirilis untuk keperluan portofolio dan utilitas terbuka di bawah ekosistem `junspace.dev`.
