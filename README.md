# JunTools

> **Ekosistem utilitas web *privacy-first* (*zero-bloat*, 60fps, PWA offline-ready, zero-fake-metrics)** — bagian dari **`junspace.dev`** (`tools.junspace.dev`), kini terstruktur ke dalam **3 sub-suite** (**JunFiles**, **JunPicts / JunVids**, dan **JunNet**) dengan **11 utilitas aktif**.

[![Release](https://img.shields.io/badge/Release-v1.5-38BDF8?style=flat-square)](#-riwayat-rilis-changelog)
[![Suites](https://img.shields.io/badge/Suites-3_Sub--Suites_(11_Tools)-38BDF8?style=flat-square)](#-3-sub-suite--11-utilitas-aktif)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=0A0A0C)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38BDF8?style=flat-square&logo=tailwindcss&logoColor=0A0A0C)](https://tailwindcss.com/)
[![FFmpeg.wasm](https://img.shields.io/badge/Video-FFmpeg.wasm-007808?style=flat-square)](https://ffmpegwasm.netlify.app/)
[![PWA](https://img.shields.io/badge/PWA-Offline_Ready-34D399?style=flat-square)](#-dukungan-lintas-platform--reliabilitas-harian)

**JunTools** dibangun dengan pendekatan *functional minimalism* (desktop & mobile-first ergonomics) dan kejujuran teknis penuh (*zero fake/mocked hardware or network claims*). Seluruh utilitas dokumen, arsip, gambar, dan video (**JunFiles** & **JunPicts / JunVids**) berjalan **100% lokal di browser** tanpa pernah mengunggah file ke server mana pun, sementara suite diagnostik jaringan (**JunNet**) hanya menghubungi server pengujian publik secara langsung saat Anda menyetujuinya — tanpa telemetri dan tanpa backend JunTools.

---

## ✨ 3 Sub-Suite & 11 Utilitas Aktif

### 1. `JunFiles` — Dokumen & Arsip (4 Tools · 100% Lokal)

| Utilitas | Rute | Kemampuan Utama |
| :--- | :--- | :--- |
| **Merge PDF** | `/merge-pdf` | Upload banyak file PDF dengan validasi `%PDF-` dan info jumlah halaman via Web Worker, susun urutan drag-and-drop atau *Sort A–Z / Z–A*, edit nama file output, dan gabungkan menjadi 1 PDF lokal. |
| **Split & Extract PDF** | `/split-pdf` | Upload 1 PDF dengan 2 mode: **Extract Range** (`1-3, 5, 8-10` dengan validasi real-time + pintasan ganjil/genap) menjadi 1 PDF baru, atau **Split All Pages** memecah setiap halaman ke 1 arsip `.zip`. |
| **PDF to Image** | `/pdf-to-image` | Render halaman PDF menjadi gambar **JPG** atau **PNG** menggunakan `pdfjs-dist` (worker aman untuk subpath GitHub Pages). Mendukung semua halaman atau rentang kustom, skala `1x Cepat`, `2x Tajam`, `3x Tinggi`, cleanup kanvas per halaman, & **Download All (.zip)**. |
| **ZIP Compressor** | `/zip-compressor` | Kemas & kompres **segala jenis file maupun folder bersarang** (`.pdf`, `.docx`, `.pptx`, `.xlsx`, foto, video, teks, kode, dll.) menjadi satu `.zip` via streaming `fflate` di Web Worker. 3 preset DEFLATE (**Cepat L1**, **Seimbang / Smart**, **Maksimal L9**), filter otomatis file sistem (`.DS_Store`, `._*`, `Thumbs.db`, `__MACOSX`), proteksi anti-Zip-Slip, normalisasi Unicode macOS (NFD → NFC), & deduplikasi path otomatis. |

### 2. `JunPicts / JunVids` — Gambar & Video (4 Tools · 100% Lokal)

| Utilitas | Rute | Kemampuan Utama |
| :--- | :--- | :--- |
| **Image to PDF** | `/jpg-to-pdf` | Gabungkan **JPG, PNG, WebP, & HEIC/HEIF (iPhone)** menjadi 1 PDF. Drag-and-drop reorder (`@dnd-kit/react`), rotasi 90°, EXIF auto-fix, ukuran `A4`/`Letter`/`Fit`, orientasi `Auto`/`Portrait`/`Landscape`, margin `0`/`10`/`20mm`, preset `Original`/`Seimbang`/`Kecil (LMS-Ready)`, & paste `⌘V` / `Ctrl+V`. |
| **Image Converter** | `/image-converter` | Konversi **HEIC, HEIF, WebP, AVIF, BMP, GIF, JPG, & PNG** ke **JPG**, **PNG**, atau **WebP**. Kontrol kualitas (`50%–100%`), *resize* (`Original`, `1920px`, `1280px`), pengisian latar `#FFFFFF` otomatis untuk JPG, paste `⌘V` / `Ctrl+V`, & **Download All (.zip)**. |
| **Image Compressor** | `/image-compressor` | Kompresi batch **JPG, PNG, WebP, & HEIC** di Web Worker dengan 3 preset (`Balanced`, `LMS-Ready / Small`, `Custom Quality & Max Width`), metrik penghematan ukuran (`-68%`) per file maupun total, paste `⌘V` / `Ctrl+V`, & **Download All (.zip)**. |
| **Video Compressor** | `/video-compressor` | Kompresi video **MP4, MOV, WebM, & MKV** ke MP4 (H.264) berbasis **single-threaded `@ffmpeg/core`** (100% kompatibel GitHub Pages tanpa `COOP`/`COEP` atau `SharedArrayBuffer`). Preset `Ringan (WA/LMS 720p)`, `Seimbang (1080p)`, `Ekstra Kecil (480p)`, opsi **Hapus Audio (Mute)**, progress real-time, batal proses, & cleanup virtual FS otomatis. |

### 3. `JunNet` — Jaringan, DNS & Privasi (3 Tools · Zero Telemetry, 100% Real)

| Utilitas | Rute | Kemampuan Utama |
| :--- | :--- | :--- |
| **Real Speedtest & DoH** | `/net-speedtest` | Uji nyata **Ping (median RTT)**, **Jitter**, **Download (P90)**, dan **Upload (P90)** via endpoint publik `speed.cloudflare.com/__down` & `__up` (dikoreksi `Server-Timing`, dengan grafik throughput real-time & error handling jujur bila diblokir CORS/adblocker) + **Real DoH Latency Benchmark** (RFC 8484 wire-format) untuk Cloudflare `1.1.1.1`, Cloudflare Security `1.1.1.2`, Quad9 `9.9.9.9`, Google `8.8.8.8`, dan AdGuard DNS. |
| **Network Optimizer** | `/net-optimizer` | Catatan jujur batas *browser sandbox*, tombol 1-klik **Preset Optimal** (menggabungkan profil OS/perangkat lokal, profil lingkungan *Rumah / Kost Padat / Kampus-Kafe / Gaming*, regulasi kanal Wi-Fi region, serta hasil benchmark DoH/speedtest nyata), **Power User Manual Tuner** dengan indikator *trade-off*, dan **Generator Skrip OS Nyata** (`.ps1` Windows, `.sh` macOS/Linux `networksetup`/`nmcli`/`resolvectl`, Private DNS Android, serta profil `.mobileconfig` iOS) dengan **validasi ketat anti-command-injection**. |
| **CIDR & Privacy Inspector** | `/net-inspector` | Kalkulator subnet/CIDR IPv4 real-time (network, broadcast, rentang host, usable/total alamat, subnet/wildcard mask, dukungan RFC 3021 `/31` & host route `/32`, dan bit biner 32-bit) + **Client Connection & Privacy Inspector** (HTTPS/Secure Context, Network Information API, UA/Client Hints, timezone, opt-in uji kandidat lokal **WebRTC mDNS** tanpa STUN, dan opt-in verifikasi versi TLS/HTTP via Cloudflare Trace). |

---

## 🛡️ JunNet: Kejujuran Teknis, Persetujuan, & Anti-Command-Injection

1. **Unified 1-Click Consent**: Seluruh tool `JunNet` diawali panel persetujuan transparan yang menjelaskan bahwa data perangkat (`hardwareConcurrency`, `deviceMemory`, `navigator.connection`, OS/browser) diproses lokal, lokasi (opsional 1×) langsung dibuang setelah dipetakan ke kode region Wi-Fi (dengan fallback zona waktu & tombol **"Lewati Izin Lokasi / Pakai Mode Manual"**), dan uji speedtest/DoH menghubungi endpoint publik langsung tanpa server JunTools.
2. **Transparansi Sandbox Browser**: JunNet tidak pernah mengklaim mampu mengubah DNS OS, MTU, atau kanal router secara ajaib dari tab browser. Generator menghasilkan skrip nyata yang mudah diaudit (lengkap dengan perintah *rollback* DHCP) agar pengguna meninjau sendiri sebelum mengeksekusi.
3. **Allow-List Ketat Anti-Command-Injection**: Seluruh input yang masuk ke generator skrip (`src/core/net/validators.ts`) diverifikasi dengan allow-list ketat (oktet IPv4 `0–255`, literal IPv6, RFC 1123 hostname, URL `https://` DoH bersih, nama interface alfanumerik aman tanpa karakter shell, serta rentang integer MTU `576–9000`). Payload berbahaya seperti `1.1.1.1; rm -rf /`, `$(whoami)`, atau backtick ditolak total dan pemblokir mencegah skrip dibuat.
4. **CSP Ketat & Selektif**: `connect-src` di `index.html` diperluas hanya untuk domain eksak Cloudflare Speed & 5 endpoint DoH, sementara `script-src`, `object-src 'none'`, `base-uri 'self'`, dan `form-action 'self'` tetap terkunci ketat.

---

## 💻 Dukungan Lintas Platform & Reliabilitas Harian

- **macOS (Safari, Chrome, Arc, Finder, Retina Display)**: Pintasan adaptif **`⌘V`** vs **`Ctrl+V`**, rendering tipografi Retina & anti *overscroll* putih, normalisasi Unicode NFD → NFC, serta penyaringan otomatis `.DS_Store` dan `._*`.
- **iOS Safari & Android Chrome (Mobile-First)**: 3-layer Safari-safe image decoder (`heic-to/csp` + fallback native `<img>` → `safeCreateImageBitmap` → `<canvas>` main-thread aman memori), In-App Browser Guard, penundaan aman `30 detik` sebelum `URL.revokeObjectURL`, Web Share API, **Screen Wake Lock**, touch target `≥ 44px`, & *Sticky Mobile Action Bar*.
- **PWA Offline-Ready**: `vite-plugin-pwa` (auto-update Service Worker aman subpath `/JunTools/`). Endpoint lintas-origin Speedtest & DoH tidak pernah di-cache oleh Service Worker sehingga hasil pengujian selalu asli sementara `JunFiles` & `JunPicts / JunVids` tetap siap dipakai offline.

---

## 🧱 Arsitektur Modular & Lazy Code-Splitting

Seluruh 11 utilitas terdaftar deklaratif di `src/core/registry.ts` menggunakan `React.lazy`, sehingga initial bundle landing page tetap sangat ringan dan seluruh runtime berat (`pdfjs-dist`, `@ffmpeg/ffmpeg`, `heic-to/csp`, `pdf-lib`, `fflate`) maupun modul `JunNet` hanya diunduh saat rutenya dibuka.

```text
JunTools/
├── .github/workflows/deploy.yml       # CI/CD GitHub Actions (tsc, lint, build, deploy Pages)
├── public/
│   ├── 404.html                       # Fallback SPA routing GitHub Pages
│   ├── favicon.svg
│   └── icons/                         # Ikon PWA (192, 512, maskable, apple-touch-icon)
├── src/
│   ├── components/
│   │   ├── layout/                    # Navbar (suite breadcrumb), Footer, Layout, PrivacyBadge, InAppBrowserBanner
│   │   └── ui/                        # Dropzone, GlassCard, ProgressBar, ShareFileButton, StickyMobileBar, WakeLockNotice
│   ├── core/
│   │   ├── registry.ts                # Registry 3 Sub-Suite & 11 tool aktif (React.lazy)
│   │   ├── net/                       # Modul inti JunNet
│   │   │   ├── validators.ts          # Allow-list ketat anti-command-injection
│   │   │   ├── resolvers.ts           # Katalog 5 resolver publik (IPv4/IPv6/DoH/DoT)
│   │   │   ├── doh.ts                 # RFC 8484 wire-format DoH latency benchmark
│   │   │   ├── speedtest.ts           # Engine speedtest Cloudflare nyata (ping/jitter/DL/UL)
│   │   │   ├── region.ts              # Inferensi kode region kasar (timezone / koordinat ephemeral)
│   │   │   ├── wifi-regdomain.ts      # Tabel regulasi kanal Wi-Fi (ID, SG, MY, US, EU, JP, AU, GLOBAL)
│   │   │   ├── device-profile.ts      # Profiler hardware, OS, browser, & Network Info lokal
│   │   │   ├── optimizer.ts           # Engine preset optimal & evaluator trade-off
│   │   │   ├── script-generator.ts    # Generator skrip OS (.ps1, .sh, Android DoT, iOS .mobileconfig)
│   │   │   ├── cidr.ts                # Kalkulator IPv4 CIDR + biner 32-bit
│   │   │   └── webrtc-check.ts        # Cek kandidat lokal WebRTC (0 STUN) & Cloudflare trace opt-in
│   │   ├── platform.ts                # Deteksi macOS (⌘V / Ctrl+V) & filter file sistem
│   │   ├── file-validator.ts          # Magic bytes gambar, PDF, & video
│   │   ├── image-decoder.ts           # 3-layer Safari-safe image decoder
│   │   ├── bitmap-utils.ts            # safeCreateImageBitmap & klasifikasi error dekode
│   │   ├── page-range.ts              # Parser rentang halaman PDF
│   │   ├── heic.ts                    # Lazy HEIC/HEIF decoder (heic-to/csp)
│   │   ├── zip.ts                     # Anti-Zip-Slip, NFC Unicode, & helper ZIP
│   │   ├── useWakeLock.ts             # Screen Wake Lock API hook
│   │   ├── memory.ts                  # ObjectUrlRegistry & downscaled thumbnail
│   │   ├── download.ts                # Sanitasi nama file, iOS-safe 30s revoke, & Web Share API
│   │   └── format.ts                  # Format byte & stempel tanggal
│   ├── pages/
│   │   ├── LandingPage.tsx            # Katalog 3 sub-suite dengan suite switcher tabs
│   │   └── NotFoundPage.tsx
│   ├── tools/
│   │   ├── jpg-to-pdf/                # JunPicts — Image to PDF
│   │   ├── image-converter/           # JunPicts — Image Converter
│   │   ├── image-compressor/          # JunPicts — Image Compressor
│   │   ├── video-compressor/          # JunVids  — Video Compressor
│   │   ├── merge-pdf/                 # JunFiles — Merge PDF
│   │   ├── split-pdf/                 # JunFiles — Split & Extract PDF
│   │   ├── pdf-to-image/              # JunFiles — PDF to Image
│   │   ├── zip-compressor/            # JunFiles — Universal ZIP Compressor
│   │   ├── junnet/                    # Shared JunNet consent store & ConsentPanel UI
│   │   ├── net-speedtest/             # JunNet   — Real Speedtest & DoH Benchmark
│   │   ├── net-optimizer/             # JunNet   — Network Optimizer & OS Script Generator
│   │   └── net-inspector/             # JunNet   — Subnet/CIDR & Client Privacy Inspector
│   ├── workers/                       # Web Workers (image-pdf, image-process, pdf-tools, zip-archive)
│   ├── App.tsx
│   └── index.css
├── index.html
├── vite.config.ts
└── package.json
```

---

## 📋 Riwayat Rilis (Changelog)

### `v1.5` — Restrukturisasi 3 Sub-Suite & Peluncuran Suite `JunNet`
- **Arsitektur 3 Sub-Suite**: Mengelompokkan seluruh katalog ke **JunFiles** (4 tool dokumen & arsip), **JunPicts / JunVids** (4 tool gambar & video), dan **JunNet** (3 tool jaringan & privasi) dengan *suite switcher tabs* responsif dan *breadcrumb* sub-suite di navbar — seluruh 8 rute lama tetap aktif 100%.
- **Suite Baru `JunNet` (Lazy-Loaded & 100% Real)**:
  - **Unified 1-Click Consent**: Persetujuan transparan + opsi *"Lewati Izin Lokasi / Pakai Mode Manual"* tanpa menyimpan koordinat mentah.
  - **`/net-speedtest`**: Speedtest nyata (Ping, Jitter, Download/Upload P90 via Cloudflare Speed + grafik throughput SVG real-time + error handling jujur) & benchmark latensi DoH nyata (Cloudflare `1.1.1.1`/`1.1.1.2`, Quad9, Google, AdGuard).
  - **`/net-optimizer`**: Catatan transparansi *browser sandbox*, tombol 1-klik **Preset Optimal**, **Mode Power User** (DNS, Band, Channel, Channel Width, MTU + indikator *trade-off*), dan generator skrip OS nyata (`.ps1` Windows, `.sh` macOS/Linux, Android DoT, iOS `.mobileconfig`) dengan **validasi ketat anti-command-injection**.
  - **`/net-inspector`**: Kalkulator IPv4 Subnet/CIDR real-time (+ biner 32-bit, `/31`, `/32`) dan Client Connection & Privacy Inspector (HTTPS, Network Info API, opt-in WebRTC mDNS check, opt-in verifikasi TLS/HTTP).
- **Hardening CSP & Versi `1.5.0`**: Perluasan selektif `connect-src` hanya untuk endpoint Speedtest & DoH tanpa melemahkan kebijakan keamanan lain maupun PWA offline.

### `v1.2` — Universal ZIP Compressor & Optimasi macOS
- **Tool Baru `/zip-compressor` (Kategori `Arsip`)**: Kompres segala format file & folder bersarang menjadi satu `.zip` via streaming `fflate` di Web Worker dengan 3 preset DEFLATE (**Cepat**, **Seimbang / Smart**, **Maksimal**), filter otomatis file sistem (`.DS_Store`, `._*`, `Thumbs.db`, `__MACOSX`), proteksi anti-Zip-Slip, normalisasi Unicode NFD → NFC, dan penamaan duplikat deterministik (`nama (1).ext`).
- **Optimasi Lintas Platform macOS**: Pintasan adaptif **`⌘V`** di macOS (`Cmd+V` / `metaKey`) vs **`Ctrl+V`** di Windows/Linux, font smoothing Retina & anti *rubber-band overscroll* putih, normalisasi nama file Finder NFD → NFC, serta penyaringan otomatis `.DS_Store`/`._*`.

### `v1.1` — Perbaikan Dekode iOS Safari & Reliabilitas Daily-Use
- **3-Layer Safari-Safe Image Decoder**: Memperbaiki kegagalan dekode foto galeri iPhone di iOS Safari melalui `heic-to/csp` + fallback native `<img>` Safari, `safeCreateImageBitmap`, dan fallback universal `HTMLImageElement` + `<canvas>` dengan batas aman memori iOS (`≤4096px` / `≤16MP`).
- **4 Lapisan Reliabilitas Harian**: In-App Browser Guard, jeda aman `30 detik` sebelum `URL.revokeObjectURL` + tombol **Bagikan / Simpan** berbasis Web Share API, **Screen Wake Lock**, **React Error Boundary** global & per-tool, serta **PWA (`vite-plugin-pwa`)** auto-update aman subpath `/JunTools/`.

### `v1.0` — Rilis Baseline 7 Tool Aktif & Hardening Keamanan
- **7 Tool Aktif**: Image to PDF, Image Converter, Merge PDF, Split & Extract PDF, PDF to Image (`pdfjs-dist`), Image Compressor, dan Video Compressor (`@ffmpeg/core` single-threaded).
- **Desain Simplicity & Audit Keamanan v1**: Tema gelap minimal dengan *single-directional top-right ambient light*, touch target `≥ 44px`, *Sticky Mobile Action Bar*, CSP ketat tanpa `'unsafe-eval'`, dan sanitasi nama file anti-XSS & anti-Zip-Slip.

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

Workflow `.github/workflows/deploy.yml` otomatis men-deploy branch `main` ke GitHub Pages dan mendeteksi `base_path` melalui `actions/configure-pages@v5` — mendukung penuh subpath (`https://juna-xyz.github.io/JunTools/`) maupun custom domain (`https://tools.junspace.dev/`), termasuk Service Worker PWA, seluruh worker lokal, dan kebijakan CSP untuk `JunNet`.

---

## 📄 Lisensi

Proyek ini dirilis untuk keperluan portofolio dan utilitas terbuka di bawah ekosistem `junspace.dev`.
