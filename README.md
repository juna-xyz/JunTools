# JunTools

> **Utilitas web 100% client-side (*privacy-first*, zero-bloat, 60fps)** — bagian dari ekosistem **`junspace.dev`** (`tools.junspace.dev`).

[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=0B0F19)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38BDF8?style=flat-square&logo=tailwindcss&logoColor=0B0F19)](https://tailwindcss.com/)
[![pdf-lib](https://img.shields.io/badge/PDF_Engine-pdf--lib-10B981?style=flat-square)](https://pdf-lib.js.org/)
[![Privacy](https://img.shields.io/badge/Processing-100%25_Local_Browser-34D399?style=flat-square)](#-privasi--performa)

**JunTools** dirancang khusus untuk mahasiswa, engineer, dan pengguna umum yang membutuhkan utilitas dokumen cepat tanpa iklan, tanpa batas jumlah file, tanpa watermark, dan tanpa paywall. Seluruh pemrosesan berjalan langsung di browser Anda — file tidak pernah meninggalkan perangkat.

---

## ✨ Fitur MVP Fase 1 — JPG/PNG to PDF Converter

- **Input Fleksibel**: Multi-file *drag-and-drop*, file picker mobile, dan *clipboard paste* langsung (`Ctrl+V` / `Cmd+V`).
- **Validasi *Magic Bytes* Ketat**: Memeriksa signature biner asli (`FF D8 FF` untuk JPEG & `89 50 4E 47` untuk PNG) — bukan sekadar ekstensi file. File palsu atau korup diisolasi dengan pesan error spesifik per file tanpa menggagalkan batch file yang valid.
- **Manajemen Antrean 60fps**:
  - Grid responsif (2 kolom di mobile, 4–5 kolom di desktop) menggunakan thumbnail *downscaled* (maks lebar `320px`) agar DOM tetap ringan.
  - Reorder *drag-and-drop* berbasis `@dnd-kit/react` dengan *drag handle* eksplisit (`touch-action: none` khusus di handle) supaya scroll layar sentuh HP tetap mulus.
  - Putar `90°`, hapus per item, *Sort A–Z / Z–A* (natural numeric sort), dan tambah gambar tanpa mereset antrean.
- **Konfigurasi PDF Lengkap**:
  - **Ukuran Halaman**: `A4`, `Letter`, `Fit to Image`.
  - **Orientasi**: `Auto` (menyesuaikan rasio tiap gambar), `Portrait`, `Landscape`.
  - **Margin**: `Tanpa Margin (0mm)`, `Tipis (10mm)`, `Normal (20mm)`.
  - **Preset Kompresi**:
    - `Original` — tanpa re-encode jika tidak dirotasi & EXIF normal.
    - `Seimbang` — JPEG `80%`, maks `2000px`.
    - `Kecil / LMS-Ready` — JPEG `65%`, maks `1400px` untuk batas unggah LMS kampus.
- **Pipeline Web Worker & Manajemen Memori**:
  - `pdf-lib` di-import secara lazy di dalam Web Worker sehingga bundle halaman utama tetap sangat ringan.
  - Pemrosesan **sekuensial 1 per 1** dengan progress bar real-time (`Memproses X dari Y...`).
  - Koreksi EXIF Orientation otomatis via `createImageBitmap(file, { imageOrientation: 'from-image' })`.
  - Pengisian latar `#FFFFFF` pada `OffscreenCanvas` sebelum menggambar PNG transparan saat mode kompresi JPEG aktif (mencegah latar hitam).
  - Pembersihan memori deterministik (`bitmap.close()`, reset dimensi `OffscreenCanvas` ke `0×0`, dan `URL.revokeObjectURL()` otomatis saat hapus/unmount).
  - *Soft warning* non-blocking bila total ukuran `> 100 MB` atau `> 50` file pada perangkat mobile.
- **Output Siap Unduh**: Edit nama file sebelum unduh (default `juntools-YYYYMMDD.pdf`), perbandingan total ukuran input vs ukuran PDF hasil, tombol **Unduh PDF** & **Bersihkan Semua**.

---

## 🧱 Arsitektur Proyek

```text
JunTools/
├── .github/workflows/deploy.yml     # CI/CD GitHub Actions (typecheck, lint, build, deploy Pages)
├── public/
│   ├── 404.html                     # Fallback SPA routing untuk GitHub Pages
│   └── favicon.svg                  # Ikon vektor JunTools (Obsidian Slate + Electric Cyan)
├── src/
│   ├── components/
│   │   ├── layout/                  # Navbar, Footer, Layout, PrivacyBadge
│   │   └── ui/                      # GlassCard, Dropzone, ProgressBar
│   ├── core/
│   │   ├── registry.ts              # Tool Registry berbasis metadata + React.lazy
│   │   ├── file-validator.ts        # Validasi magic bytes JPEG & PNG
│   │   ├── memory.ts                # ObjectUrlRegistry & downscaled thumbnail (≤320px)
│   │   ├── download.ts              # Sanitasi nama file & Blob download helper
│   │   └── format.ts                # Format ukuran byte, tanggal lokal, & rasio penghematan
│   ├── pages/
│   │   ├── LandingPage.tsx          # Katalog tool dinamis dari TOOL_REGISTRY
│   │   └── NotFoundPage.tsx         # Halaman 404
│   ├── tools/
│   │   └── jpg-to-pdf/              # Isolasi penuh MVP JPG/PNG to PDF
│   │       ├── components/          # ImageGrid, ImageCard, PdfSettingsPanel, PdfResultBanner, SoftWarningBanner
│   │       ├── hooks/               # useJpgToPdf, useClipboardPaste
│   │       ├── types.ts
│   │       └── JpgToPdfPage.tsx
│   ├── workers/
│   │   ├── image-pdf.types.ts       # Kontrak pesan terketik main-thread ↔ worker
│   │   └── image-pdf.worker.ts      # Web Worker sekuensial: EXIF, OffscreenCanvas, & lazy pdf-lib
│   ├── App.tsx                      # Router dinamis berdasarkan TOOL_REGISTRY
│   ├── index.css                    # Design system Tailwind v4 (Obsidian Slate & Electric Cyan)
│   └── main.tsx
├── index.html
├── vite.config.ts                   # Konfigurasi base path dinamis & injeksi 404.html
└── package.json
```

### Menambah Tool Baru (Fase 2–3)

Arsitektur `Tool Registry` memungkinkan penambahan utilitas baru (mis. **Merge PDF**, **Split PDF**, **Image Compressor**) tanpa mengubah `App.tsx` atau `LandingPage.tsx`:

1. Buat folder modul terisolasi di `src/tools/<nama-tool>/`.
2. Daftarkan metadata dan `lazy(() => import('../tools/<nama-tool>/<Page>'))` dengan `status: 'active'` di `src/core/registry.ts`.
3. Rute halaman, code-splitting, dan kartu katalog di landing page aktif secara otomatis.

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

Perintah verifikasi lainnya:

```bash
# Type-check ketat TypeScript
npx tsc -b --noEmit

# Linting (Oxlint)
npm run lint

# Production build (default base '/')
npm run build

# Production build dengan subpath kustom (mis. project GitHub Pages)
VITE_BASE_PATH=/JunTools/ npm run build

# Pratinjau hasil build produksi
npm run preview
```

---

## 🌐 Deployment ke GitHub Pages

Workflow `.github/workflows/deploy.yml` menggunakan `actions/configure-pages@v5` yang otomatis meneruskan `steps.pages.outputs.base_path` ke `VITE_BASE_PATH`:

- Jika diakses via project URL (`https://juna-xyz.github.io/JunTools/`), `base` otomatis menjadi `/JunTools/`.
- Jika custom domain (`tools.junspace.dev`) aktif di pengaturan GitHub Pages, `base` otomatis menjadi `/`.
- Plugin Vite di `vite.config.ts` otomatis menyuntikkan `base` tersebut ke `dist/404.html` agar *deep-link* seperti `/jpg-to-pdf` tetap bekerja saat halaman di-refresh.

---

## 🗺️ Roadmap

- **Fase 1**: Fondasi JunTools, Tool Registry, **JPG/PNG to PDF Converter** (Aktif), Merge PDF, Split PDF.
- **Fase 2**: Image Compressor, PDF to Images, Image Format Converter (`WebP ↔ PNG ↔ JPG`).

---

## 📄 Lisensi

Proyek ini dirilis untuk keperluan portofolio dan utilitas terbuka di bawah ekosistem `junspace.dev`.
