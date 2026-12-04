# JunTools

> **Ekosistem utilitas web *privacy-first* (*zero-bloat*, 60fps, PWA offline-ready, zero-fake-metrics)** — bagian dari **`junspace.dev`** (`tools.junspace.dev`), kini memasuki **v2.0** dengan **4 sub-suite** (**JunFiles**, **JunPicts / JunVids**, **JunSR**, dan **JunNet**) berisi **13 utilitas aktif** serta di-deploy ke **Vercel** dengan isolasi `COOP`/`COEP` untuk Multi-Threaded FFmpeg WebAssembly.

[![Release](https://img.shields.io/badge/Release-v2.0-38BDF8?style=flat-square)](#-riwayat-rilis-changelog)
[![Suites](https://img.shields.io/badge/Suites-4_Sub--Suites_(13_Tools)-38BDF8?style=flat-square)](#-4-sub-suite--13-utilitas-aktif)
[![Hosting](https://img.shields.io/badge/Deploy-Vercel_(COOP%2FCOEP)-000000?style=flat-square&logo=vercel&logoColor=white)](https://juntools.vercel.app)
[![Live App](https://img.shields.io/badge/Live-juntools.vercel.app-34D399?style=flat-square&logo=vercel&logoColor=white)](https://juntools.vercel.app)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=0A0A0C)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38BDF8?style=flat-square&logo=tailwindcss&logoColor=0A0A0C)](https://tailwindcss.com/)
[![FFmpeg.wasm](https://img.shields.io/badge/Video-FFmpeg.wasm_MT-007808?style=flat-square)](https://ffmpegwasm.netlify.app/)
[![PWA](https://img.shields.io/badge/PWA-Offline_Ready-34D399?style=flat-square)](#-dukungan-lintas-platform--reliabilitas-harian)

**🌐 Live App (Vercel):** [https://juntools.vercel.app](https://juntools.vercel.app) *(rencana custom domain: `tools.junspace.dev`)*

**JunTools** dibangun dengan pendekatan *functional minimalism* (desktop & mobile-first ergonomics) dan kejujuran teknis penuh (*zero fake/mocked hardware, AI, or network claims*). Seluruh utilitas dokumen, arsip, gambar, video, dan Super Resolution (**JunFiles**, **JunPicts / JunVids**, & **JunSR**) berjalan **100% lokal di browser** tanpa pernah mengunggah file ke server mana pun, sementara suite diagnostik jaringan (**JunNet**) hanya menghubungi endpoint pengujian publik secara langsung saat Anda menyetujuinya — tanpa telemetri dan tanpa backend JunTools.

---

## ✨ 4 Sub-Suite & 13 Utilitas Aktif

### 1. `JunFiles` — Dokumen & Arsip (5 Tools · 100% Lokal)

| # | Utilitas | Rute | Kemampuan Utama |
| :---: | :--- | :--- | :--- |
| **1** | **Image to PDF** | `/jpg-to-pdf` | *(Posisi #1 JunFiles)* Gabungkan **JPG, PNG, WebP, & HEIC/HEIF (iPhone)** menjadi 1 PDF. Drag-and-drop reorder (`@dnd-kit/react`), rotasi 90°, EXIF auto-fix, ukuran `A4`/`Letter`/`Fit`, orientasi `Auto`/`Portrait`/`Landscape`, margin `0`/`10`/`20mm`, preset `Original`/`Seimbang`/`Kecil (LMS-Ready)`, & paste `⌘V` / `Ctrl+V`. |
| **2** | **Merge PDF** | `/merge-pdf` | Upload banyak file PDF dengan validasi `%PDF-` dan info jumlah halaman via Web Worker, susun urutan drag-and-drop atau *Sort A–Z / Z–A*, edit nama file output, dan gabungkan menjadi 1 PDF lokal. |
| **3** | **Split & Extract PDF** | `/split-pdf` | Upload 1 PDF dengan 2 mode: **Extract Range** (`1-3, 5, 8-10` dengan validasi real-time + pintasan ganjil/genap) menjadi 1 PDF baru, atau **Split All Pages** memecah setiap halaman ke 1 arsip `.zip`. |
| **4** | **PDF to Image** | `/pdf-to-image` | Render halaman PDF menjadi gambar **JPG** atau **PNG** menggunakan `pdfjs-dist` (`isEvalSupported: false`). Mendukung semua halaman atau rentang kustom, skala `1x Cepat`, `2x Tajam`, `3x Tinggi`, cleanup kanvas per halaman, & **Download All (.zip)**. |
| **5** | **ZIP Compressor** | `/zip-compressor` | Kemas & kompres **segala jenis file maupun folder bersarang** menjadi satu `.zip` via streaming `fflate` di Web Worker. 3 preset DEFLATE (**Cepat L1**, **Seimbang / Smart**, **Maksimal L9**), filter otomatis file sistem (`.DS_Store`, `._*`, `Thumbs.db`, `__MACOSX`), proteksi anti-Zip-Slip, normalisasi Unicode macOS (NFD → NFC), & deduplikasi path otomatis. |

### 2. `JunPicts / JunVids` — Gambar & Video (3 Tools · 100% Lokal)

| Utilitas | Rute | Kemampuan Utama |
| :--- | :--- | :--- |
| **Image Converter** | `/image-converter` | Konversi **HEIC, HEIF, WebP, AVIF, BMP, GIF, JPG, & PNG** ke **JPG**, **PNG**, atau **WebP**. Kontrol kualitas (`50%–100%`), *resize* (`Original`, `1920px`, `1280px`), pengisian latar `#FFFFFF` otomatis untuk JPG, paste `⌘V` / `Ctrl+V`, & **Download All (.zip)**. |
| **Image Compressor** | `/image-compressor` | Kompresi batch **JPG, PNG, WebP, & HEIC** di Web Worker dengan 3 preset (`Balanced`, `LMS-Ready / Small`, `Custom Quality & Max Width`), metrik penghematan ukuran (`-68%`) per file maupun total, paste `⌘V` / `Ctrl+V`, & **Download All (.zip)**. |
| **Video Compressor** | `/video-compressor` | Kompresi video **MP4, MOV, WebM, & MKV** ke MP4 (H.264) menggunakan **multi-threaded `@ffmpeg/core-mt`** (aktif saat `self.crossOriginIsolated === true` & `SharedArrayBuffer` tersedia di Vercel) dengan **runtime fallback otomatis ke single-threaded `@ffmpeg/core`**. Preset `Ringan (WA/LMS 720p)`, `Seimbang (1080p)`, `Ekstra Kecil (480p)`, opsi **Mute Audio**, progress real-time, batal proses, & cleanup virtual FS otomatis. |

### 3. `JunSR` — Super Resolution (2 Tools · 3 Level Pemrosesan Nyata, 100% Lokal)

| Utilitas | Rute | 3 Level Pemrosesan Nyata & Proteksi Memori |
| :--- | :--- | :--- |
| **Image Upscaler** | `/sr-image` | Memperbesar gambar (JPG, PNG, WebP, HEIC, AVIF) di **Web Worker** (dengan fallback Safari main-thread) melalui 3 pipeline DSP piksel nyata:<br>• **Level 1 — Fast Crisp (`1.5×` / `2×`)**: Resampling **Separable Lanczos-3** + *Luma-Weighted Unsharp Mask*.<br>• **Level 2 — Balanced Detail (`2×`)**: **Anti-Ringing Lanczos-3** (4-tap local extrema clamping) + **Contrast-Adaptive Sharpening (CAS)** + *micro-contrast*.<br>• **Level 3 — High-Detail Ultra (`3×` / `4×`)**: **3×3 Bilateral Edge-Preserving Pre-Denoise** → **Progressive 2-Pass Anti-Ringing Lanczos-3** → **Luminance-Guided CAS**.<br>Dilengkapi batas aman file (`12 MB` mobile / `25 MB` desktop) & ceiling output (`3072px / 9 MP` mobile · `4096px / 16 MP` desktop), estimasi dimensi & RAM, tombol **Cancel**, serta **Before/After Slider + Side-by-Side + Zoom 200%**. |
| **Video Upscaler** | `/sr-video` | Memperbesar resolusi video (MP4, MOV, WebM, MKV → MP4 H.264 `yuv420p`) via **multi-threaded FFmpeg WASM** (dengan fallback single-thread) dalam 3 level filter nyata:<br>• **Level 1 — Fast Crisp (`1.5×`, maks 1080p)**: `scale` (`lanczos+accurate_rnd`) + `unsharp=3:3:0.35`.<br>• **Level 2 — Balanced Detail (`2×`, maks 1440p desktop / 1080p mobile)**: `hqdn3d` denoise temporal + `scale` Lanczos penuh chroma + `cas=strength=0.35` + `unsharp=5:5:0.45`.<br>• **Level 3 — High-Detail Multi-Pass (`3×`, maks 4K desktop / 1440p mobile)**: `hqdn3d` 3D + **2-Pass progressive `scale` Lanczos** dengan *intermediate sharpening* + `cas=strength=0.55` + `unsharp=5:5:0.55`.<br>Dilengkapi hard limit ukuran (`40 MB` mobile / `120 MB` desktop), opsi **Mute Audio**, tombol **Cancel**, & **Before/After Video Sync Comparison**. |

### 4. `JunNet` — Jaringan, DNS & Privasi (3 Tools · Zero Telemetry, 100% Real)

| Utilitas | Rute | Kemampuan Utama |
| :--- | :--- | :--- |
| **Real Speedtest & DoH** | `/net-speedtest` | Uji nyata **Ping (median RTT, 20 sampel)**, **Jitter**, serta **Download** dan **Upload** dengan jendela sampling lebih panjang (`14 detik/fase`, irisan `250 ms` untuk streaming download, membuang sampel TCP slow-start awal saat `≥ 4` sampel) guna menampilkan **Average (hero utama)** bersama **Max** & **Min** di bawahnya, grafik SVG real-time + garis rata-rata, dan **DoH Latency Benchmark** (RFC 8484 CORS) untuk Cloudflare `1.1.1.1`/`1.1.1.2` & Google `8.8.8.8` (Quad9 HTTP/3 & AdGuard dilewati bersih di mode `COEP` dan tetap tersedia di Network Optimizer). |
| **Network Optimizer** | `/net-optimizer` | Catatan jujur batas *browser sandbox*, tombol 1-klik **Preset Optimal** (menggabungkan profil OS/perangkat lokal, profil lingkungan, regulasi kanal Wi-Fi region, serta hasil benchmark DoH/speedtest nyata), **Power User Manual Tuner**, dan **Generator Skrip OS Nyata** (`.ps1` Windows, `.sh` macOS/Linux, Private DNS Android, `.mobileconfig` iOS) dengan **validasi ketat anti-command-injection**. |
| **CIDR & Privacy Inspector** | `/net-inspector` | Kalkulator subnet/CIDR IPv4 real-time (network, broadcast, rentang host, usable/total alamat, subnet/wildcard mask, `/31`, `/32`, bit biner 32-bit) + **Client Connection & Privacy Inspector** (HTTPS/Secure Context, Network Information API, Client Hints, opt-in kandidat lokal **WebRTC mDNS** 0 STUN, dan opt-in trace TLS/HTTP). |

---

## 🌐 Migrasi Deployment: GitHub Pages → Vercel (`tools.junspace.dev`)

Pada **JunTools v2.0**, hosting produksi bermigrasi dari **GitHub Pages** ke **Vercel** (`vercel.json`) — saat ini aktif di **[https://juntools.vercel.app](https://juntools.vercel.app)** (`self.crossOriginIsolated === true` terverifikasi, bersiap untuk custom domain `tools.junspace.dev`) — untuk menyelesaikan keterbatasan infrastruktur statis GitHub Pages sekaligus meningkatkan performa & keamanan:

1. **Custom HTTP Headers `COOP` & `COEP` untuk `SharedArrayBuffer`**:
   - GitHub Pages tidak menyediakan kontrol atas HTTP response headers `Cross-Origin-Opener-Policy: same-origin` dan `Cross-Origin-Embedder-Policy: require-corp`. Tanpa kedua header tersebut, browser modern menonaktifkan `SharedArrayBuffer` dan `self.crossOriginIsolated` tetap `false`, memaksa FFmpeg WebAssembly berjalan di mode *single-thread*.
   - Di Vercel (`vercel.json`), kedua header dipasang di seluruh rute sehingga `self.crossOriginIsolated === true` aktif secara native — membuka jalur **multi-threaded `@ffmpeg/core-mt`** untuk **Video Compressor** dan **Video Upscaler (JunSR)** sambil tetap menjaga **runtime fallback otomatis ke `@ffmpeg/core` single-threaded** bila browser pengguna membatasi `SharedArrayBuffer`.
2. **HTTP-Level Security Headers & Sinkronisasi COEP**:
   - `Content-Security-Policy` kini dikirim di level HTTP header melalui `vercel.json` (mendukung direktif `frame-ancestors 'none'` dan `X-Frame-Options: DENY` yang tidak bisa dieksekusi di `<meta>` HTML), ditambah `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: same-origin`, dan `Permissions-Policy` bebas direktif usang (*zero console warnings*).
   - Seluruh aset eksternal (`fonts.googleapis.com` dengan `crossorigin="anonymous"`) dan request `JunNet` (`mode: 'cors'`, melewati probe non-CORS saat `crossOriginIsolated`) diselaraskan agar kompatibel penuh dengan kebijakan `COEP: require-corp`.
3. **Native SPA Rewrites Tanpa Trik `404.html`**:
   - Vercel melayani fallback SPA (`/((?!assets/|icons/|sw.js|...).*) → /index.html`) langsung di edge dengan status `200 OK`, menggantikan file `public/404.html` dan trik `sessionStorage` redirect yang sebelumnya diperlukan di GitHub Pages.
4. **Root `/` PWA & Custom Domain `tools.junspace.dev`**:
   - `vite.config.ts` diseragamkan ke `base: '/'` dan Workbox PWA disesuaikan untuk domain akar (`tools.junspace.dev`) tanpa *precache* file WASM raksasa (`@ffmpeg/core`, `@ffmpeg/core-mt`, `heic-to`, `pdf.worker`).

---

## 💻 Dukungan Lintas Platform & Reliabilitas Harian

- **macOS (Safari, Chrome, Arc, Finder, Retina Display)**: Pintasan adaptif **`⌘V`** vs **`Ctrl+V`**, font smoothing Retina & anti *overscroll* putih, normalisasi Unicode NFD → NFC, serta penyaringan otomatis `.DS_Store` dan `._*`.
- **iOS Safari & Android Chrome (Mobile-First)**: 3-layer Safari-safe image decoder (`heic-to/csp` + fallback native `<img>` → `safeCreateImageBitmap` → `<canvas>` main-thread aman memori), In-App Browser Guard, jeda aman `30 detik` sebelum `URL.revokeObjectURL`, Web Share API, **Screen Wake Lock**, touch target `≥ 44×44px`, & *Sticky Mobile Action Bar*.
- **PWA Offline-Ready**: `vite-plugin-pwa` (auto-update Service Worker pada akar `/`). Endpoint lintas-origin Speedtest & DoH tidak pernah di-cache oleh Service Worker; cache font menggunakan `statuses: [200]` agar tetap patuh pada `COEP: require-corp`.

---

## 🧱 Arsitektur Modular & Lazy Code-Splitting

Seluruh 13 utilitas terdaftar deklaratif di `src/core/registry.ts` menggunakan `React.lazy`, sehingga initial bundle landing page tetap ringan dan seluruh runtime berat (`pdfjs-dist`, `@ffmpeg/ffmpeg`, `@ffmpeg/core-mt`, `heic-to/csp`, `pdf-lib`, `fflate`, JunSR DSP worker) maupun modul `JunNet` hanya dimuat saat rutenya dibuka.

```text
JunTools/
├── AGENTS.md                          # Aturan workflow dev → main → Vercel & standar proyek
├── .github/workflows/ci.yml           # CI verification (tsc, oxlint, vite build)
├── vercel.json                        # Konfigurasi Vercel: COOP/COEP, HTTP CSP, Cache-Control, SPA rewrites
├── public/
│   ├── favicon.svg
│   └── icons/                         # Ikon PWA (192, 512, maskable, apple-touch-icon)
├── src/
│   ├── components/
│   │   ├── layout/                    # Navbar (v2 breadcrumb), Footer, Layout, ToolHeader, PrivacyBadge, ErrorBoundary
│   │   └── ui/                        # Dropzone, GlassCard, ProgressBar, ShareFileButton, StickyMobileBar, WakeLockNotice
│   ├── core/
│   │   ├── registry.ts                # Registry 4 Sub-Suite & 13 tool aktif (React.lazy)
│   │   ├── ffmpeg-engine.ts           # Loader bersama @ffmpeg/core-mt + fallback runtime @ffmpeg/core
│   │   ├── sr/
│   │   │   ├── image-sr-types.ts      # Spesifikasi 3 level JunSR gambar & batas aman memori perangkat
│   │   │   └── image-sr-dsp.ts        # DSP nyata: Lanczos-3, Anti-Ringing, Bilateral Denoise 3x3, CAS
│   │   ├── net/                       # Modul inti JunNet (speedtest Avg/Max/Min, DoH, optimizer, CIDR, WebRTC)
│   │   ├── platform.ts                # Deteksi macOS (⌘V / Ctrl+V) & filter file sistem
│   │   ├── file-validator.ts          # Magic bytes gambar, PDF, & video
│   │   ├── image-decoder.ts           # 3-layer Safari-safe image decoder
│   │   ├── bitmap-utils.ts            # safeCreateImageBitmap & klasifikasi error dekode
│   │   ├── limits.ts                  # Batas aman dimensi kanvas & PDF render
│   │   ├── zip.ts                     # Anti-Zip-Slip, NFC Unicode, & helper ZIP
│   │   ├── useWakeLock.ts             # Screen Wake Lock API hook
│   │   ├── memory.ts                  # ObjectUrlRegistry & downscaled thumbnail
│   │   ├── download.ts                # Sanitasi nama file, iOS-safe 30s revoke, & Web Share API
│   │   └── format.ts                  # Format byte & stempel tanggal
│   ├── pages/
│   │   ├── LandingPage.tsx            # Katalog 4 sub-suite dengan tab switcher & instant search
│   │   └── NotFoundPage.tsx
│   ├── tools/
│   │   ├── jpg-to-pdf/                # JunFiles (#1) — Image to PDF
│   │   ├── merge-pdf/                 # JunFiles (#2) — Merge PDF
│   │   ├── split-pdf/                 # JunFiles (#3) — Split & Extract PDF
│   │   ├── pdf-to-image/              # JunFiles (#4) — PDF to Image
│   │   ├── zip-compressor/            # JunFiles (#5) — Universal ZIP Compressor
│   │   ├── image-converter/           # JunPicts / JunVids — Image Converter
│   │   ├── image-compressor/          # JunPicts / JunVids — Image Compressor
│   │   ├── video-compressor/          # JunPicts / JunVids — Video Compressor (MT + fallback)
│   │   ├── junsr/                     # Shared JunSR UI (JunSrSubNav & BeforeAfterSlider)
│   │   ├── sr-image/                  # JunSR — Image Upscaler (3 Level Nyata)
│   │   ├── sr-video/                  # JunSR — Video Upscaler (3 Level FFmpeg WASM)
│   │   ├── junnet/                    # Shared JunNet consent store & ConsentPanel UI
│   │   ├── net-speedtest/             # JunNet — Real Speedtest (Avg/Max/Min) & DoH Benchmark
│   │   ├── net-optimizer/             # JunNet — Network Optimizer & OS Script Generator
│   │   └── net-inspector/             # JunNet — Subnet/CIDR & Client Privacy Inspector
│   ├── workers/                       # Web Workers (image-pdf, image-process, image-sr, pdf-tools, zip-archive)
│   ├── App.tsx
│   └── index.css
├── index.html
├── vite.config.ts
└── package.json
```

---

## 📋 Riwayat Rilis (Changelog)

### `v2.0` — JunSR 3-Level Super Resolution, Upgrade Speedtest & Migrasi ke Vercel
- **Reorganisasi `JunFiles`**: Memindahkan **Image to PDF** (`/jpg-to-pdf`) dari `JunPicts / JunVids` ke urutan **#1** di `JunFiles` (diikuti Merge PDF, Split PDF, PDF to Image, dan ZIP Compressor).
- **Sub-Suite Baru `JunSR` (Super Resolution 3-Level Nyata)**:
  - **`/sr-image`**: Web Worker DSP nyata dengan 3 level (`Fast Crisp` Lanczos-3 + Unsharp, `Balanced Detail` Anti-Ringing Lanczos-3 + CAS, `High-Detail Ultra` 3×3 Bilateral Pre-Denoise + 2-Pass Anti-Ringing Lanczos-3 + CAS), estimasi dimensi/RAM, batas aman perangkat (`12 MB / 9 MP` mobile · `25 MB / 16 MP` desktop), tombol batal, & pembanding interaktif **Before/After Slider + Zoom 200%**.
  - **`/sr-video`**: 3 level peningkatan video nyata berbasis FFmpeg WASM (`hqdn3d`, `scale` Lanczos, `cas`, `unsharp`), batas aman memori (`40 MB` mobile / `120 MB` desktop), opsi mute audio, tombol batal, & pemutar Before/After sinkron.
- **Upgrade `JunNet` Speedtest (`/net-speedtest`)**: Memperpanjang sampling uji (20 sampel ping, 14 detik/fase download & upload, irisan 250 ms) dan merombak kartu metrik agar menampilkan **Average** sebagai angka hero utama bersama **Max** & **Min** di bawahnya.
- **Upgrade UI/UX Global**: Pembaruan tipografi & *surface polish* (`.surface-panel` specular edge, `ToolHeader` terpadu di 13 tool, ikon & *highlights* kartu landing, pencarian instan katalog, & slider kustom) dengan tetap mempertahankan tema gelap *functional minimalism*.
- **Migrasi Vercel & Multi-Threaded FFmpeg**: Menambahkan `vercel.json` (`COOP: same-origin`, `COEP: require-corp`, HTTP-level CSP, SPA rewrites), mengaktifkan `@ffmpeg/core-mt` dengan runtime fallback ke `@ffmpeg/core`, menyelaraskan Vite `base: '/'` & Workbox PWA, serta menghapus `public/404.html` warisan GitHub Pages.
- **Hardening QA & Ergonomi Mobile**: Membersihkan `Permissions-Policy` (`0 console warnings`), penanganan DoH bebas blokir COEP & toleransi latensi Speedtest, perbaikan tap target `≥ 44×44px` & re-run `StickyMobileBar`, dokumentasi workflow `AGENTS.md`, serta perapihan `.github/workflows/ci.yml`.

### `v1.5` — Restrukturisasi 3 Sub-Suite & Peluncuran Suite `JunNet`
- **Arsitektur 3 Sub-Suite**: Mengelompokkan katalog ke **JunFiles**, **JunPicts / JunVids**, dan **JunNet** dengan *suite switcher tabs* dan *breadcrumb* sub-suite di navbar.
- **Suite Baru `JunNet`**: Menambahkan **Real Speedtest & DoH**, **Network Optimizer & OS Script Generator** (anti-command-injection), serta **CIDR & Privacy Inspector**.

### `v1.2` — Universal ZIP Compressor & Optimasi macOS
- **Tool Baru `/zip-compressor`**: Streaming `fflate` di Web Worker dengan 3 preset DEFLATE, filter file sistem, proteksi anti-Zip-Slip, dan normalisasi Unicode NFD → NFC.
- **Optimasi macOS**: Pintasan adaptif **`⌘V`** vs **`Ctrl+V`**, normalisasi nama Finder, dan filter `.DS_Store` / `._*`.

### `v1.1` — Perbaikan Dekode iOS Safari & Reliabilitas Daily-Use
- **3-Layer Safari-Safe Image Decoder** (`heic-to/csp` + fallback native `<img>` → `safeCreateImageBitmap` → `<canvas>`), In-App Browser Guard, jeda 30 detik `URL.revokeObjectURL`, Web Share API, **Screen Wake Lock**, **React Error Boundary**, dan **PWA**.

### `v1.0` — Rilis Baseline 7 Tool Aktif & Hardening Keamanan
- **7 Tool Aktif** dengan desain *functional minimalism*, CSP ketat tanpa `'unsafe-eval'`, validasi *magic bytes*, dan sanitasi nama file anti-XSS.

---

## 🚀 Menjalankan Secara Lokal

Prasyarat: **Node.js 20+** (disarankan Node 22) dan **npm**.

```bash
# 1. Clone repositori
git clone https://github.com/juna-xyz/JunTools.git
cd JunTools

# 2. Install dependensi
npm install

# 3. Jalankan development server (sudah menyertakan header COOP/COEP)
npm run dev
```

Perintah verifikasi:

```bash
npx tsc --noEmit      # Type-check ketat TypeScript
npx tsc -b --noEmit   # Project references type-check
npm run lint          # Oxlint
npm run build         # Production build (base '/')
npm run preview       # Pratinjau build produksi dengan header COOP/COEP
```

### Workflow Rilis (`dev` → `main` → Vercel)

1. Kembangkan & uji perubahan di branch `dev` (`npx tsc --noEmit`, `npm run lint`, `npm run build`).
2. Merge & push `dev` ke `main` untuk sinkronisasi repositori serta pengecekan GitHub Actions CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).
3. Deploy & verifikasi live URL Vercel ([https://juntools.vercel.app](https://juntools.vercel.app)) dengan `self.crossOriginIsolated === true` (lihat [`AGENTS.md`](AGENTS.md)).

---

## 📄 Lisensi

Proyek ini dirilis untuk keperluan portofolio dan utilitas terbuka di bawah ekosistem `junspace.dev`.
