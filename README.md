# JunTools

> **Ekosistem utilitas web *privacy-first* (*zero-bloat*, 60fps, PWA offline-ready, zero-fake-metrics)** — bagian dari **`junspace.dev`** (`tools.junspace.dev`), kini memasuki **v2.2** dengan **4 sub-suite** (**JunFiles**, **JunPicts / JunVids**, **JunSR**, dan **JunNet**) berisi **14 utilitas aktif**, **AI Super Resolution** berbasis `onnxruntime-web` on-demand (seamless overlapping tiling + edge-aware micro-detail), **Foto Dokumen (`Doc Scanner`)** dengan stabilisasi tepi & *shadow removal*, dukungan **Dark / Light Mode**, antarmuka dwibahasa **`ID` / `EN`**, serta di-deploy ke **Vercel** dengan isolasi `COOP`/`COEP` untuk Multi-Threaded WebAssembly.

[![Release](https://img.shields.io/badge/Release-v2.2-38BDF8?style=flat-square)](#-riwayat-rilis-changelog)
[![Suites](https://img.shields.io/badge/Suites-4_Sub--Suites_(14_Tools)-38BDF8?style=flat-square)](#-4-sub-suite--14-utilitas-aktif)
[![Hosting](https://img.shields.io/badge/Deploy-Vercel_(COOP%2FCOEP)-000000?style=flat-square&logo=vercel&logoColor=white)](https://juntools.vercel.app)
[![Live App](https://img.shields.io/badge/Live-juntools.vercel.app-34D399?style=flat-square&logo=vercel&logoColor=white)](https://juntools.vercel.app)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=0A0A0C)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38BDF8?style=flat-square&logo=tailwindcss&logoColor=0A0A0C)](https://tailwindcss.com/)
[![FFmpeg.wasm](https://img.shields.io/badge/Video-FFmpeg.wasm_MT-007808?style=flat-square)](https://ffmpegwasm.netlify.app/)
[![ONNX Runtime](https://img.shields.io/badge/AI-ONNX_Runtime_Web-005CED?style=flat-square)](https://onnxruntime.ai/)
[![PWA](https://img.shields.io/badge/PWA-Offline_Ready-34D399?style=flat-square)](#-dukungan-lintas-platform--reliabilitas-harian)

**🌐 Live App (Vercel):** [https://juntools.vercel.app](https://juntools.vercel.app) *(rencana custom domain: `tools.junspace.dev`)*

**JunTools** dibangun dengan pendekatan *functional minimalism* (Dark & Light Mode berkelas, dwibahasa `ID` / `EN`, desktop & mobile-first ergonomics) dan kejujuran teknis penuh (*zero fake/mocked hardware, AI, or network claims*). Seluruh utilitas dokumen, pemindaian kamera, arsip, gambar, video, dan Super Resolution AI (**JunFiles**, **JunPicts / JunVids**, & **JunSR**) berjalan **100% lokal di browser** tanpa pernah mengunggah file ke server mana pun, sementara suite diagnostik jaringan (**JunNet**) hanya menghubungi endpoint pengujian publik secara langsung saat Anda menyetujuinya — tanpa telemetri dan tanpa backend JunTools.

---

## ✨ 4 Sub-Suite & 14 Utilitas Aktif

### 1. `JunFiles` — Dokumen & Arsip (6 Tools · 100% Lokal)

| # | Utilitas | Rute | Kemampuan Utama |
| :---: | :--- | :--- | :--- |
| **1** | **Image to PDF** | `/jpg-to-pdf` | *(Posisi #1 JunFiles)* Gabungkan **JPG, PNG, WebP, & HEIC/HEIF (iPhone)** menjadi 1 PDF. Drag-and-drop reorder (`@dnd-kit/react`), rotasi 90°, EXIF auto-fix, ukuran `A4`/`Letter`/`Fit`, orientasi `Auto`/`Portrait`/`Landscape`, margin `0`/`10`/`20mm`, preset `Original`/`Seimbang`/`Kecil (LMS-Ready)`, & paste `⌘V` / `Ctrl+V`. |
| **2** | **Foto Dokumen** | `/doc-scanner` | Pemindai dokumen kamera real-time via `getUserMedia` (izin eksplisit, default kamera belakang, ganti kamera, + *fallback* upload file). Mode **Auto** (deteksi tepi kertas adaptif + *temporal anti-jitter* & *outlier rejection* + indikator *low-light* + *auto-capture* & *perspective warp/deskew* 4×4 Catmull-Rom) & **Manual** (bebas jepret + 4 titik sudut *draggable*). Multi-halaman tanpa batas (tambah, hapus, reorder, rotasi), normalisasi iluminasi / *shadow removal*, filter *Original / Magic Enhance / Grayscale / B&W Crisp (Sauvola + anti-speckle)*, tombol **Share** (`Web Share API`), & export ke **PDF** multi-halaman, **JPG**, **PNG**, **WebP**, serta **ZIP** (`fflate`). |
| **3** | **Merge PDF** | `/merge-pdf` | Upload banyak file PDF dengan validasi `%PDF-` dan info jumlah halaman via Web Worker, susun urutan drag-and-drop atau *Sort A–Z / Z–A*, edit nama file output, dan gabungkan menjadi 1 PDF lokal. |
| **4** | **Split & Extract PDF** | `/split-pdf` | Upload 1 PDF dengan 2 mode: **Extract Range** (`1-3, 5, 8-10` dengan validasi real-time + pintasan ganjil/genap) menjadi 1 PDF baru, atau **Split All Pages** memecah setiap halaman ke 1 arsip `.zip`. |
| **5** | **PDF to Image** | `/pdf-to-image` | Render halaman PDF menjadi gambar **JPG** atau **PNG** menggunakan `pdfjs-dist` (`isEvalSupported: false`). Mendukung semua halaman atau rentang kustom, skala `1x Cepat`, `2x Tajam`, `3x Tinggi`, cleanup kanvas per halaman, & **Download All (.zip)**. |
| **6** | **ZIP Compressor** | `/zip-compressor` | Kemas & kompres **segala jenis file maupun folder bersarang** menjadi satu `.zip` via streaming `fflate` di Web Worker. 3 preset DEFLATE (**Cepat L1**, **Seimbang / Smart**, **Maksimal L9**), filter otomatis file sistem (`.DS_Store`, `._*`, `Thumbs.db`, `__MACOSX`), proteksi anti-Zip-Slip, normalisasi Unicode macOS (NFD → NFC), & deduplikasi path otomatis. |

### 2. `JunPicts / JunVids` — Gambar & Video (3 Tools · 100% Lokal)

| Utilitas | Rute | Kemampuan Utama |
| :--- | :--- | :--- |
| **Image Converter** | `/image-converter` | Konversi **HEIC, HEIF, WebP, AVIF, BMP, GIF, JPG, & PNG** ke **JPG**, **PNG**, atau **WebP**. Kontrol kualitas (`50%–100%`), *resize* (`Original`, `1920px`, `1280px`), pengisian latar `#FFFFFF` otomatis untuk JPG, paste `⌘V` / `Ctrl+V`, & **Download All (.zip)**. |
| **Image Compressor** | `/image-compressor` | Kompresi batch **JPG, PNG, WebP, & HEIC** di Web Worker dengan 3 preset (`Balanced`, `LMS-Ready / Small`, `Custom Quality & Max Width`), metrik penghematan ukuran (`-68%`) per file maupun total, paste `⌘V` / `Ctrl+V`, & **Download All (.zip)**. |
| **Video Compressor** | `/video-compressor` | Kompresi video **MP4, MOV, WebM, & MKV** ke MP4 (H.264) menggunakan **multi-threaded `@ffmpeg/core-mt`** (aktif saat `self.crossOriginIsolated === true` & `SharedArrayBuffer` tersedia di Vercel) dengan **runtime fallback otomatis ke single-threaded `@ffmpeg/core`**. Preset `Ringan (WA/LMS 720p)`, `Seimbang (1080p)`, `Ekstra Kecil (480p)`, opsi **Mute Audio**, progress real-time, batal proses, & cleanup virtual FS otomatis. |

### 3. `JunSR` — AI & DSP Super Resolution (2 Tools · 3 Level Nyata, 100% Lokal)

| Utilitas | Rute | 3 Level Pemrosesan Nyata & Optimasi AI Client-Side |
| :--- | :--- | :--- |
| **Image Upscaler** | `/sr-image` | Memperbesar & memperjelas gambar blur secara lokal lewat 3 level:<br>• **Level 1 — Fast DSP (`1.5×` / `2×`, 0 KB)**: Resampling **Separable Lanczos-3** + *Edge-Aware Micro-Detail & Contrast-Adaptive Sharpen (CAS)* anti-halo di Web Worker (tanpa unduh model AI).<br>• **Level 2 — Balanced AI (`2×`, ONNX)**: Model compact **`espcn-x3.onnx`** via `onnxruntime-web` (*WebGPU → WASM SIMD/MT fallback*) *lazy-loaded on-demand* + *overlapping seamless tiling* & *micro-detail* halus + cache lokal permanen.<br>• **Level 3 — High-Detail AI + Deblur (`3×` / `4×`, ONNX)**: Model **`realesr-general-x4v3.onnx`** dengan **seamless overlapping tiled inference + raised-cosine feathering** (bebas *seam* sambungan tile, hemat RAM mobile) + *edge-aware deblur* terkontrol anti-halo.<br>Dilengkapi Cache API persistence (`juntools-sr-models-v1`), progress bar, tombol **Cancel**, batas aman file/dimensi, & **Before/After Slider + Side-by-Side + Zoom 200%**. |
| **Video Upscaler** | `/sr-video` | Memperbesar & memperjelas video blur (MP4, MOV, WebM, MKV → MP4 H.264) dalam 3 level nyata:<br>• **Level 1 — Fast DSP (`1.5×`, maks 1080p)**: FFmpeg `scale` Lanczos (`accurate_rnd+full_chroma_int`) + `cas` + `unsharp` (dengan *fallback* filter kompatibilitas) & bitrate H.264 adaptif.<br>• **Level 2 — Balanced AI (`2×`)**: Restorasi *frame-by-frame* ONNX **`espcn-x3.onnx`** (*WebGPU/WASM* dengan *seamless feathered tiling*) + *micro-detail* + encoding H.264 adaptif & remux audio asli via FFmpeg WASM.<br>• **Level 3 — High-Detail AI + Deblur (`3×`)**: Inferensi *seamless overlapping tiled* ONNX **`realesr-general-x4v3.onnx`** per frame + encoding H.264 (`-crf`/`-maxrate`/`-bufsize` adaptif).<br>Dilengkapi **guardrail ukuran, resolusi & durasi video AI**, selector target FPS AI (`10–24 fps`), cache lokal model, opsi **Mute Audio**, tombol **Cancel**, & **Before/After Video Sync Comparison**. |

### 4. `JunNet` — Jaringan, DNS & Privasi (3 Tools · Zero Telemetry, 100% Real)

| Utilitas | Rute | Kemampuan Utama |
| :--- | :--- | :--- |
| **Real Speedtest & DoH** | `/net-speedtest` | Uji nyata **Ping (median RTT, 20 sampel)**, **Jitter**, serta **Download** dan **Upload** dengan jendela sampling lebih panjang (`14 detik/fase`, irisan `250 ms` untuk streaming download, membuang sampel TCP slow-start awal saat `≥ 4` sampel) guna menampilkan **Average (hero utama)** bersama **Max** & **Min** di bawahnya, grafik SVG real-time + garis rata-rata, dan **DoH Latency Benchmark** (RFC 8484 CORS) untuk Cloudflare `1.1.1.1`/`1.1.1.2` & Google `8.8.8.8` (resolver terbatas COEP seperti AdGuard / Quad9 HTTP/3 ditandai badge **`CORS Terbatas`** + popover **`Info`** serta tetap tersedia di Network Optimizer). |
| **Network Optimizer** | `/net-optimizer` | Catatan jujur batas *browser sandbox*, tombol 1-klik **Preset Optimal** (menggabungkan profil OS/perangkat lokal, profil lingkungan, regulasi kanal Wi-Fi region, serta hasil benchmark DoH/speedtest nyata), **Power User Manual Tuner**, dan **Generator Skrip OS Nyata** (`.ps1` Windows, `.sh` macOS/Linux, Private DNS Android, `.mobileconfig` iOS) dengan **validasi ketat anti-command-injection**. |
| **CIDR & Privacy Inspector** | `/net-inspector` | Kalkulator subnet/CIDR IPv4 real-time (network, broadcast, rentang host, usable/total alamat, subnet/wildcard mask, `/31`, `/32`, bit biner 32-bit) + **Client Connection & Privacy Inspector** (HTTPS/Secure Context, Network Information API, Client Hints, opt-in kandidat lokal **WebRTC mDNS** 0 STUN, dan opt-in trace TLS/HTTP). |

---

## 🌐 Migrasi Deployment: GitHub Pages → Vercel (`tools.junspace.dev`)

Pada **JunTools v2**, hosting produksi bermigrasi dari **GitHub Pages** ke **Vercel** (`vercel.json`) — saat ini aktif di **[https://juntools.vercel.app](https://juntools.vercel.app)** (`self.crossOriginIsolated === true` terverifikasi, bersiap untuk custom domain `tools.junspace.dev`) — untuk menyelesaikan keterbatasan infrastruktur statis GitHub Pages sekaligus meningkatkan performa & keamanan:

1. **Custom HTTP Headers `COOP` & `COEP` untuk `SharedArrayBuffer`**:
   - GitHub Pages tidak menyediakan kontrol atas HTTP response headers `Cross-Origin-Opener-Policy: same-origin` dan `Cross-Origin-Embedder-Policy: require-corp`. Tanpa kedua header tersebut, browser modern menonaktifkan `SharedArrayBuffer` dan `self.crossOriginIsolated` tetap `false`, memaksa FFmpeg dan ONNX Runtime WebAssembly berjalan di mode *single-thread*.
   - Di Vercel (`vercel.json`), kedua header dipasang di seluruh rute sehingga `self.crossOriginIsolated === true` aktif secara native — membuka jalur **multi-threaded `@ffmpeg/core-mt`** serta **WASM threads/SIMD `onnxruntime-web`** sambil tetap menjaga **runtime fallback otomatis ke single-thread**.
2. **HTTP-Level Security Headers, Kamera & Sinkronisasi COEP**:
   - `Content-Security-Policy` dikirim di level HTTP header melalui `vercel.json` (mendukung `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `wasm-unsafe-eval` untuk runtime WASM, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: same-origin` pada aset `/models/*` dan `/ort/*`, serta `Permissions-Policy: camera=(self), microphone=(), usb=(), payment=(), geolocation=(self)` untuk fitur **Foto Dokumen**).
   - Seluruh aset eksternal (`fonts.googleapis.com` dengan `crossorigin="anonymous"`) dan request `JunNet` (`mode: 'cors'`, melewati probe non-CORS saat `crossOriginIsolated`) diselaraskan agar kompatibel penuh dengan kebijakan `COEP: require-corp`.
3. **Native SPA Rewrites Tanpa Trik `404.html`**:
   - Vercel melayani fallback SPA (`/((?!assets/|icons/|models/|ort/|sw.js|...).*) → /index.html`) langsung di edge dengan status `200 OK`, menggantikan file `public/404.html` dan trik `sessionStorage` redirect warisan GitHub Pages.
4. **Root `/` PWA & Lazy On-Demand AI/WASM Assets**:
   - `vite.config.ts` diseragamkan ke `base: '/'` dan Workbox PWA disesuaikan untuk domain akar (`tools.junspace.dev`) tanpa *precache* file WASM/ONNX raksasa (`@ffmpeg/*`, `heic-to`, `pdf.worker`, `/models/*.onnx`, `/ort/*.wasm`). Model AI diunduh *on-demand* hanya saat Level 2/3 dipicu lalu disimpan di browser melalui Cache API (`juntools-sr-models-v1`).

---

## 💻 Dukungan Lintas Platform & Reliabilitas Harian

- **macOS (Safari, Chrome, Arc, Finder, Retina Display)**: Pintasan adaptif **`⌘V`** vs **`Ctrl+V`**, font smoothing Retina & anti *overscroll* putih, normalisasi Unicode NFD → NFC, serta penyaringan otomatis `.DS_Store` dan `._*`.
- **iOS Safari & Android Chrome (Mobile-First)**: Akses kamera belakang default + ganti kamera di **Foto Dokumen**, 3-layer Safari-safe image decoder (`heic-to/csp` + fallback native `<img>` → `safeCreateImageBitmap` → `<canvas>`), In-App Browser Guard, jeda aman `30 detik` sebelum `URL.revokeObjectURL`, Web Share API, **Screen Wake Lock**, touch target `≥ 44×44px`, & *Sticky Mobile Action Bar*.
- **PWA Offline-Ready**: `vite-plugin-pwa` (auto-update Service Worker pada akar `/`). Endpoint lintas-origin Speedtest & DoH tidak pernah di-cache oleh Service Worker; aset AI (`/models/*.onnx`, `/ort/*.wasm`) dimuat *on-demand* di luar precache utama agar instalasi awal tetap ultra-cepat.

---

## 🧱 Arsitektur Modular & Lazy Code-Splitting

Seluruh 14 utilitas terdaftar deklaratif di `src/core/registry.ts` menggunakan `React.lazy`, sehingga initial bundle landing page tetap ringan dan seluruh runtime berat (`onnxruntime-web`, `pdfjs-dist`, `@ffmpeg/ffmpeg`, `@ffmpeg/core-mt`, `heic-to/csp`, `pdf-lib`, `fflate`, JunSR DSP/AI engine, JunFiles Doc Scanner vision engine) maupun modul `JunNet` hanya dimuat saat rutenya/fiturnya dipakai.

```text
JunTools/
├── AGENTS.md                          # Aturan workflow dev → main → Vercel & standar proyek
├── .github/workflows/ci.yml           # CI verification (tsc, oxlint, vite build)
├── vercel.json                        # Konfigurasi Vercel: COOP/COEP, HTTP CSP, Permissions-Policy, SPA rewrites
├── public/
│   ├── favicon.svg
│   ├── icons/                         # Ikon PWA (192, 512, maskable, apple-touch-icon)
│   └── models/                        # Model AI ONNX on-demand (espcn-x3.onnx, realesr-general-x4v3.onnx)
├── src/
│   ├── components/
│   │   ├── layout/                    # Navbar (tema Dark/Light, ID/EN), Footer komunitas, Layout, PreferencesProvider, ToolHeader, PrivacyBadge
│   │   └── ui/                        # Dropzone, GlassCard, ProgressBar, ShareFileButton, StickyMobileBar, WakeLockNotice
│   ├── core/
│   │   ├── registry.ts                # Registry 4 Sub-Suite & 14 tool aktif (React.lazy)
│   │   ├── preferences.ts             # State, konstanta & usePreferences/useT hooks (theme Dark/Light & locale ID/EN)
│   │   ├── i18n.ts                    # Kamus & teks terstruktur ID/EN untuk shell & suite metadata
│   │   ├── doc-scanner/               # Engine Foto Dokumen (vision.ts Otsu/Sobel/Homography + export.ts PDF/JPG/PNG/WebP/ZIP)
│   │   ├── ffmpeg-engine.ts           # Loader bersama @ffmpeg/core-mt + fallback runtime @ffmpeg/core
│   │   ├── sr/                        # Engine JunSR (image-sr-dsp.ts + ai-sr-engine.ts ONNX WebGPU/WASM + Cache API)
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
│   │   └── format.ts                  # Format byte, stempel tanggal, & komparasi ukuran ID/EN
│   ├── pages/
│   │   ├── LandingPage.tsx            # Katalog 4 sub-suite dengan tab switcher & instant search
│   │   └── NotFoundPage.tsx
│   ├── tools/
│   │   ├── jpg-to-pdf/                # JunFiles (#1) — Image to PDF
│   │   ├── doc-scanner/               # JunFiles (#2) — Foto Dokumen (Kamera Auto/Manual + Crop + Filter)
│   │   ├── merge-pdf/                 # JunFiles (#3) — Merge PDF
│   │   ├── split-pdf/                 # JunFiles (#4) — Split & Extract PDF
│   │   ├── pdf-to-image/              # JunFiles (#5) — PDF to Image
│   │   ├── zip-compressor/            # JunFiles (#6) — Universal ZIP Compressor
│   │   ├── image-converter/           # JunPicts / JunVids — Image Converter
│   │   ├── image-compressor/          # JunPicts / JunVids — Image Compressor
│   │   ├── video-compressor/          # JunPicts / JunVids — Video Compressor (MT + fallback)
│   │   ├── junsr/                     # Shared JunSR UI (JunSrSubNav & BeforeAfterSlider)
│   │   ├── sr-image/                  # JunSR — Image Upscaler (L1 DSP + L2/L3 ONNX AI)
│   │   ├── sr-video/                  # JunSR — Video Upscaler (L1 FFmpeg + L2/L3 ONNX AI frame-by-frame)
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

### `v2.2` — Foto Dokumen AI & Shadow Removal, `JunSR` Seamless Tiled Detail & Kontras Tema Dark/Light
- **Upgrade Kualitas Scan Foto Dokumen (`/doc-scanner`)**: Menambahkan *contour smoothing* & *temporal anti-jitter* (`QuadStabilityTracker` dengan *outlier rejection*, *deadband*, & penyempurnaan tepi Sobel), penanganan *low-light* / latar rendah kontras dengan indikator viewfinder, *morphological illumination normalization / shadow removal*, preset **Magic Enhance** & **B&W Crisp** (Sauvola + *anti-speckle*), *perspective warp* 4×4 Catmull-Rom, dan optimasi kompresi export PDF/JPG/PNG/WebP/ZIP tetap tajam tanpa membengkakkan ukuran file.
- **Upgrade Detail `JunSR` (`/sr-image` & `/sr-video`)**: Menerapkan *seamless overlapping tiled inference* dengan *raised-cosine feathered blending* (bebas garis sambungan antar tile + hemat RAM mobile), *edge-aware micro-detail / Contrast-Adaptive Sharpen (CAS)* anti-halo, serta rantai filter video FFmpeg (`scale` Lanczos + `cas` + `unsharp` dengan *fallback* kompatibilitas) & bitrate H.264 adaptif — tetap 100% *lazy-loaded on-demand* di luar *main bundle* / *precache* PWA.
- **Kontras Kartu Dark/Light & Poles UI**: Pemisahan kontras kartu pada **Dark Mode** (`#151821` / `#14161D` di atas kanvas `#0A0A0C`) dan **Light Mode** kertas hangat (`#FCFBF8` di atas kanvas `#ECEAE3`), pintasan fokus pencarian `/` (`Escape` untuk bersih), `viewport-fit=cover`, pencegahan auto-zoom input `16px` di mobile (`< 640px`), serta pembersihan lint (`oxlint` 0 error / 0 warning).

### `v2.1` — AI Super Resolution (`ONNX`), Foto Dokumen (`/doc-scanner`), Tema Light/Dark & Dwibahasa `ID`/`EN`
- **Upgrade `JunSR` ke AI Super Resolution Nyata (`onnxruntime-web`)**: Menambahkan runtime AI client-side *on-demand* (`WebGPU` → `WASM SIMD/MT` fallback, model **`espcn-x3.onnx`** di L2 dan tiled **`realesr-general-x4v3.onnx`** + *deblur* di L3) untuk gambar (`/sr-image`) & video frame-by-frame (`/sr-video`), lengkap dengan persistent **Cache API**, guardrail durasi/ukuran video, & tombol kelola cache.
- **Tool Baru `JunFiles` #2 — Foto Dokumen (`/doc-scanner`)**: Pemindai dokumen kamera (`getUserMedia` + `Permissions-Policy: camera=(self)`), mode **Auto** (deteksi tepi real-time & *auto-capture* + *perspective warp/deskew*) & **Manual** (4 titik sudut *draggable*), multi-halaman tanpa batas, filter *Original / Magic / Grayscale / B&W*, **Web Share API**, & export **PDF / JPG / PNG / WebP / ZIP**.
- **UI/UX Global, Dwibahasa & Footer Komunitas**: Toggle tema **Dark / Light** minimalis di header (`localStorage`), toggle bahasa **`ID` / `EN`** untuk seluruh antarmuka, popover info **`CORS Terbatas`** di `/net-speedtest`, serta footer komunitas hangat dengan tautan GitHub, email, & Instagram.

### `v2.0` — JunSR 3-Level Super Resolution, Upgrade Speedtest & Migrasi ke Vercel
- **Reorganisasi `JunFiles`**: Memindahkan **Image to PDF** (`/jpg-to-pdf`) ke urutan **#1** di `JunFiles` (diikuti Merge PDF, Split PDF, PDF to Image, dan ZIP Compressor).
- **Sub-Suite Baru `JunSR` (Super Resolution 3-Level)**: Meluncurkan `/sr-image` dan `/sr-video` beserta pembanding interaktif Before/After Slider + Zoom 200%.
- **Upgrade `JunNet` Speedtest (`/net-speedtest`)**: Memperpanjang sampling uji (20 sampel ping, 14 detik/fase download & upload, irisan 250 ms) dan menampilkan **Average** sebagai angka hero utama bersama **Max** & **Min** di bawahnya.
- **Migrasi Vercel & Multi-Threaded FFmpeg**: Menambahkan `vercel.json` (`COOP: same-origin`, `COEP: require-corp`, HTTP-level CSP, SPA rewrites), mengaktifkan `@ffmpeg/core-mt` dengan fallback `@ffmpeg/core`, menyelaraskan Vite `base: '/'` & Workbox PWA, serta menghapus `public/404.html`.

### `v1.5` — Restrukturisasi Sub-Suite & Peluncuran Suite `JunNet`
- Mengelompokkan katalog ke **JunFiles**, **JunPicts / JunVids**, dan **JunNet** beserta generator skrip OS anti-command-injection dan CIDR/Privacy Inspector.

### `v1.2` — Universal ZIP Compressor & Optimasi macOS
- Menambahkan `/zip-compressor` (streaming `fflate`, proteksi anti-Zip-Slip, normalisasi NFD → NFC) dan adaptasi `⌘V` vs `Ctrl+V`.

### `v1.1` — Perbaikan Dekode iOS Safari & Reliabilitas Daily-Use
- 3-layer Safari-safe decoder (`heic-to/csp` → `safeCreateImageBitmap` → `<canvas>`), In-App Browser Guard, Screen Wake Lock, Error Boundary, & PWA.

### `v1.0` — Rilis Baseline 7 Tool Aktif & Hardening Keamanan
- Rilis awal dengan tema gelap *functional minimalism*, CSP ketat, validasi *magic bytes*, & sanitasi nama file.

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
