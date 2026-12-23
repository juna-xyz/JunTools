<div align="center">

# JunTools `v3.2`

**Ekosistem utilitas web *privacy-first* (*zero-bloat*, 60fps, PWA offline-ready, *zero fake metrics*)**<br/>
Bagian dari **`junspace.dev`** (`tools.junspace.dev` menyusul) · **4 Sub-Suite · 18 Utilitas Aktif · 100% Client-Side**<br/>
JunTools difokuskan untuk pemakaian harian masyarakat Indonesia: PDF, foto, KTP & video langsung di HP — gratis, tanpa upload, tanpa daftar.

[![Release](https://img.shields.io/badge/Release-v3.2-38BDF8?style=flat-square)](#-riwayat-rilis-changelog)
[![Suites](https://img.shields.io/badge/Suites-4_Sub--Suites_(18_Tools)-38BDF8?style=flat-square)](#-4-sub-suite--18-utilitas-aktif)
[![Privacy](https://img.shields.io/badge/Privacy-100%25_Client--Side-34D399?style=flat-square)](#-kenapa-juntools)
[![Live App](https://img.shields.io/badge/Live-juntools.vercel.app-000000?style=flat-square&logo=vercel&logoColor=white)](https://juntools.vercel.app/)
[![Isolation](https://img.shields.io/badge/Vercel-COOP_%2F_COEP_Isolated-000000?style=flat-square&logo=vercel&logoColor=white)](#-arsitektur-keamanan--engineering)

[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=0A0A0C)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38BDF8?style=flat-square&logo=tailwindcss&logoColor=0A0A0C)](https://tailwindcss.com/)
[![FFmpeg.wasm](https://img.shields.io/badge/Video-FFmpeg.wasm_MT-007808?style=flat-square)](https://ffmpegwasm.netlify.app/)
[![ONNX Runtime](https://img.shields.io/badge/AI-ONNX_Runtime_Web-005CED?style=flat-square)](https://onnxruntime.ai/)
[![PWA](https://img.shields.io/badge/PWA-Offline_Ready-34D399?style=flat-square)](#-dukungan-lintas-platform--ergonomi)

**[🚀 Buka Live App (juntools.vercel.app)](https://juntools.vercel.app/)** · *(custom domain `tools.junspace.dev` menyusul)* · **[📋 Changelog v3.0](#-riwayat-rilis-changelog)**

</div>

---

**JunTools** adalah ekosistem utilitas harian untuk dokumen PDF (kompres, tanda tangan, watermark), pemindai kamera AI Hybrid, pas foto & cetak KTP, arsip ZIP, konversi & kompresi media, *AI Super Resolution* 3-level, serta diagnostik jaringan yang dibangun dengan prinsip ***functional minimalism*** (Dark Mode solid `#0A0A0C` & Light Mode kertas hangat `#ECEAE3`, antarmuka dwibahasa **`ID` / `EN`**) dan **kejujuran teknis penuh** (*zero fake/mocked hardware, AI, or network metrics*).

Seluruh pemrosesan dokumen, pemindaian kamera, arsip, gambar, video, dan AI Super Resolution (**JunFiles**, **JunPicts / JunVids**, & **JunSR**) berjalan **100% lokal di browser** tanpa pernah mengunggah file ke server mana pun. Suite diagnostik jaringan (**JunNet**) hanya menghubungi endpoint pengujian publik secara langsung setelah persetujuan eksplisit Anda — tanpa backend perantara dan tanpa telemetri.

---

## 💡 Kenapa JunTools?

- **100% Lokal & Tanpa Unggah File**: PDF, foto dokumen AI ONNX, arsip ZIP, gambar HEIC, video MP4, hingga inferensi model ONNX berjalan di perangkat Anda via Web Workers, WebAssembly (`SharedArrayBuffer` multi-threaded), Canvas, dan WebGPU/WASM.
- **Auto-Timestamp Tanggal & Jam (`YYYY-MM-DD_HH-mm`) + Custom Filename**: Seluruh 18 utilitas mencatat stempel waktu selesai (`Selesai · ...` / `Completed · ...`), sementara seluruh utilitas penghasil file/skrip menyisipkan tanggal & jam otomatis (dapat di-toggle **`Auto Tanggal & Jam`** yang persisten di `localStorage`) serta mengunci ekstensi (`.pdf`, `.zip`, `.mp4`, `.png`, `.jpg`, `.webp`, `.ps1`, `.sh`, `.mobileconfig`).
- **Foto Dokumen AI Hybrid + Ukuran Kertas Presisi (`/doc-scanner`)**: Menggabungkan model AI **`DocAligner LCNet-100` ONNX** (*on-demand* 4,77 MB via WebGPU/WASM, ter-cache lokal) + segmentasi jarak warna border & 4-line Hough clustering untuk membedakan kertas dari meja terang, **auto-snap ke rasio fisik A4 / F4 / Letter / Kartu ID (KTP)** dalam toleransi `±8,5%`, **fine-deskew horizontal garis teks `±6°`**, jeda ganti kertas **3,8 detik**, serta peringatan duplikat **>2×** (tahan rotasi 180°).
- **3 Level `JunSR` Nyata Tanpa *AI Slop***: L1 *Fast DSP* instan (`0 KB`), L2 *Balanced AI* (`espcn-x3.onnx`), hingga L3 *High-Detail AI + Deblur* (`realesr-general-x4v3.onnx`) dengan restorasi detail frekuensi terpisah teredam gradien (*zero halo, zero waxy skin*).
- **Zero Fake Metrics (`JunNet`)**: Uji kecepatan & DoH nyata ke endpoint publik (Cloudflare Speed / RFC 8484 DoH) dengan statistik **Average / Max / Min** jujur serta generator skrip OS anti-command-injection.
- **Mobile-First & PWA Ringan**: Tap target `≥ 44×44px`, *Sticky Mobile Action Bar*, input `16px` anti-zoom iOS, *Screen Wake Lock*, `Web Share API`, dan *Service Worker* tanpa menimbun file WASM/ONNX raksasa di precache awal.
- **Preset "Sekali Klik" Tanpa Mengorbankan Kontrol Manual (v3.0)**: Tombol preset untuk tugas umum (*Kirim WA*, *Lamaran*, *Cetak Tajam*, *Scan KTP*) hanya mengisi pengaturan; semua slider dan pilihan manual tetap bisa diubah.

---

## ✨ 4 Sub-Suite & 18 Utilitas Aktif

### 1. `JunFiles` — Dokumen & Arsip (10 Tools · 100% Lokal)

| # | Utilitas | Rute | Kemampuan Utama |
| :---: | :--- | :--- | :--- |
| **1** | **Image to PDF** | `/jpg-to-pdf` | *(Posisi #1 JunFiles)* Gabungkan **JPG, PNG, WebP, & HEIC/HEIF (iPhone)** menjadi 1 PDF. Drag-and-drop reorder (`@dnd-kit/react`), rotasi 90°, EXIF auto-fix, ukuran `A4`/`F4 / Folio (215 × 330 mm)`/`Letter`/`Fit`, orientasi `Auto`/`Portrait`/`Landscape`, margin `0`/`10`/`20mm`, preset `Original`/`Seimbang`/`Kecil (LMS-Ready)`, **Preset Sekali Klik** (*Lampiran Lamaran* A4 seimbang, *Cetak Tajam A4*, *Cetak Tajam F4*), paste `⌘V`/`Ctrl+V`, **ubah nama `.pdf` terkunci + auto-timestamp (`FilenameInput`)**, & Web Share. |
| **2** | **Foto Dokumen** | `/doc-scanner` | Pemindai dokumen kamera real-time via `getUserMedia` + fallback upload JPG/PNG/WebP/HEIC. Ditenagai mesin **Hybrid AI ONNX (`DocAligner LCNet-100`, Apache-2.0)** + CV multi-strategi (*border-color perceptual RGB distance*, 4-line Hough clustering, & *11-point IRLS sub-pixel edge snap* yang diulang di resolusi tinggi `640 → 1600 px` untuk sudut presisi sub-piksel). Hasil **HD hingga A4 300 DPI (`3508 px` desktop / `2800 px` mobile)** dari stream kamera **4K**. Dilengkapi **pemilihan ukuran kertas presisi (`Auto`, `A4`, `F4 / Folio`, `Letter`, `Kartu ID / KTP`, `Bebas`)** dengan auto-snap proyeksi `±8,5%` & dimensi halaman PDF fisik, **fine-deskew `±6°` yang dipanggang ke satu kali resample bicubic** (tanpa blur rotasi tambahan), jeda *auto-capture* **3,8 detik** dengan countdown live, **peringatan duplikat >2×** berbasis *perceptual 64-bit dHash*, filter *Original / Magic Enhance / Grayscale / B&W Crisp (Sauvola + anti-speckle)*, **Web Share API**, serta ekspor bernama kustom + auto-timestamp ke **PDF**, **JPG**, **PNG**, **WebP**, & **ZIP**. **Preset Sekali Klik** (*Scan KTP / Kartu*, *Dokumen A4*, *Dokumen F4 / Folio*) mengatur ukuran kertas & filter *Magic* sekaligus, tanpa menghapus kontrol manual. |
| **3** | **Merge PDF** | `/merge-pdf` | Upload multi-PDF dengan validasi `%PDF-` dan info jumlah halaman via Web Worker, susun urutan drag-and-drop atau *Sort A–Z / Z–A*, **ubah nama `.pdf` terkunci (`FilenameInput`)** dengan sinkronisasi live ke Download & Web Share, lalu gabungkan 100% lokal. |
| **4** | **Split & Extract PDF** | `/split-pdf` | 2 mode fleksibel: **Extract Range** (`1-3, 5, 8-10` dengan validasi real-time + pintasan ganjil/genap) → 1 PDF baru **tanpa sisa isi halaman lain**, atau **Split All Pages** memecah tiap halaman ke 1 arsip `.zip`. Keduanya mendukung **custom filename (`FilenameInput`)** dengan penomoran otomatis (`stem-halaman-01.pdf`) di mode Split All. |
| **5** | **PDF to Image** | `/pdf-to-image` | Render halaman PDF menjadi **JPG** atau **PNG** via `pdfjs-dist` (`isEvalSupported: false`). Mendukung semua halaman atau rentang kustom, skala `1x Cepat`, `2x Tajam`, `3x Tinggi`, **custom basename output (`FilenameInput`)** yang tetap sinkron meski diubah setelah render, cleanup kanvas per halaman, Web Share per halaman, & **Download All (.zip)**. |
| **6** | **ZIP Compressor** | `/zip-compressor` | Kemas & kompres **segala jenis file maupun folder bersarang** menjadi satu `.zip` via streaming `fflate` di Web Worker. 3 preset DEFLATE (**Cepat L1**, **Seimbang / Smart**, **Maksimal L9**), filter otomatis file sistem (`.DS_Store`, `._*`, `Thumbs.db`, `__MACOSX`), proteksi anti-Zip-Slip, normalisasi Unicode macOS (NFD → NFC), deduplikasi path, **custom `.zip` filename (`FilenameInput`)**, & `StickyMobileBar` download sync. |
| **7** | **Kompres PDF** | `/compress-pdf` | 2 mode: **Teks Tetap Tajam** (re-encode foto JPEG di dalam PDF, buang objek tak terpakai & metadata editor, object streams `pdf-lib`; teks tetap bisa dicari) dan **Target Ukuran Ketat** (`< 300 KB / 500 KB / 1 MB / 2 MB`, atau custom KB/MB: coba mode tajam dulu; kalau belum muat → rasterisasi adaptif `pdfjs-dist` + Canvas JPEG dengan pencarian biner tangga DPI/kualitas + verifikasi ukuran nyata). Dilengkapi tombol **Batal**, perbandingan **sebelum/sesudah**, dan catatan jujur saat teks berubah jadi gambar atau target terlalu ekstrem. |
| **8** | **Tanda Tangan PDF** | `/sign-pdf` | Tanda tangan dengan gambar jari/mouse (**Undo/Hapus**), **foto tanda tangan di kertas** (latar terang dihapus otomatis, adaptif bayangan), atau **ketik nama** (3 gaya huruf tangan). **Drag & resize** di halaman (juga via keyboard), tempel di **semua halaman** (paraf), opsional **cap tanggal**, embed `pdf-lib` dengan koreksi rotasi halaman & CropBox. Ini tanda tangan visual, bukan tanda tangan elektronik tersertifikasi (PSrE/BSrE). |
| **9** | **Watermark KTP & Dokumen** | `/watermark-doc` | Foto (JPG, PNG, WebP, HEIC) & **PDF multi-halaman**. Preset sekali klik *Verifikasi / Lamaran Kerja / Salinan* + teks custom + tanggal otomatis; pola **diagonal berulang** atau **tengah**; opasitas, ukuran, warna, & kemiringan; **pratinjau instan**; opsi **Kunci permanen** (watermark digabung ke piksel halaman agar tidak bisa dihapus di editor PDF). |
| **10** | **Pas Foto & Cetak KTP** | `/id-photo-sheet` | Crop rasio terkunci **2×3 / 3×4 / 4×6 cm** (geser, pinch/scroll zoom, putar 90°), isi otomatis kertas **A4 / F4 / 4R** (orientasi terbaik) + garis potong. Mode **KTP bolak-balik** skala fisik 1:1 (`85,6 × 53,98 mm`, 300 DPI, sudut membulat) di A4/F4. **Ganti latar polos** Merah `#DB1514` / Biru `#0090FF` / Putih via flood-fill + color-key (tanpa model AI) dengan slider toleransi. Unduh **PDF** ukuran kertas pas (cetak skala 100%) atau **JPG**. |

*Helper bersama: `src/core/pdf-stamp.ts` (Tanda Tangan & Watermark), `src/core/pdf-render.ts`, `src/core/pdf-compress.ts`, `src/core/id-photo-layout.ts`.*

### 2. `JunPicts / JunVids` — Gambar & Video (3 Tools · 100% Lokal)

| Utilitas | Rute | Kemampuan Utama |
| :--- | :--- | :--- |
| **Image Converter** | `/image-converter` | Konversi **HEIC, HEIF, WebP, AVIF, BMP, GIF, JPG, & PNG** ke **JPG**, **PNG**, atau **WebP**. Kontrol kualitas (`50%–100%`), *resize* (`Original`, `1920px`, `1600px`, `1280px`), pengisian latar `#FFFFFF` otomatis untuk JPG, paste `⌘V`/`Ctrl+V`, **ubah nama output kustom (`FilenameInput`)** untuk file tunggal maupun batch ZIP bernomor otomatis (`stem-01.<ext>`), Web Share sinkron, & **Download All (.zip)**. **Preset Sekali Klik**: *Kirim WA* (maks 1600px), *Email / Portal HRD* (< 500 KB, tajam), *Portal CPNS / Kampus* (< 300 KB JPG), plus **Batas ukuran per foto** manual (`< 1 MB / 500 / 300 / 200 KB`) lewat pencarian target nyata (kualitas dulu, lalu ukuran piksel) dengan catatan jujur bila foto tidak bisa mencapai batas. |
| **Image Compressor** | `/image-compressor` | Kompresi batch **JPG, PNG, WebP, & HEIC** di Web Worker dengan 3 preset (`Balanced`, `LMS-Ready / Small`, `Custom Quality & Max Width`), strategi format `Auto / JPG / WebP`, metrik penghematan ukuran per file & total, paste `⌘V`/`Ctrl+V`, **custom filename single/batch ZIP (`FilenameInput`)**, Web Share sinkron, & **Download All (.zip)**. **Preset Sekali Klik**: *Kirim WA* (maks 1600px), *Email / Portal HRD* (< 500 KB, tajam), *Portal CPNS / Kampus* (< 300 KB JPG), plus **Batas ukuran per foto** manual (`< 1 MB / 500 / 300 / 200 KB`) lewat pencarian target nyata (kualitas dulu, lalu ukuran piksel) dengan catatan jujur bila foto tidak bisa mencapai batas. |
| **Video Compressor** | `/video-compressor` | Kompresi video **MP4, MOV, WebM, & MKV** ke MP4 (H.264) via **multi-threaded `@ffmpeg/core-mt`** (aktif saat `self.crossOriginIsolated === true` & `SharedArrayBuffer` tersedia) dengan **runtime fallback otomatis ke single-threaded `@ffmpeg/core`**. Preset `Ringan (LMS / Chat)`, `Seimbang (1080p)`, `Ekstra Kecil (480p)`, **Preset Sekali Klik** (*Status / Chat WA* < 16 MB 720p dengan bitrate dihitung dari durasi, *Hemat Memori HP* 720p, *Jernih 1080p*), **Mute Audio**, **custom `.mp4` filename (`FilenameInput`)** yang langsung memperbarui nama Download & Share bahkan setelah kompresi selesai, batal proses aman per-run, & cleanup virtual FS otomatis. |

### 3. `JunSR` — AI & DSP Super Resolution (2 Tools · 3 Level Nyata, 100% Lokal)

| Utilitas | Rute | 3 Level Pemrosesan Nyata, Detail Alami & Kontrol Output |
| :--- | :--- | :--- |
| **Image Upscaler** | `/sr-image` | Memperbesar & memperjelas gambar blur secara lokal lewat 3 level yang benar-benar terbedakan:<br>• **Level 1 — Fast DSP (`1.5×`/`2×`, `0 KB`)**: Resampling cepat 4-tap **Catmull-Rom Cubic** (`resampleFastBicubic`) + *3-row luminance CAS* ringan di Web Worker (tanpa unduh model AI).<br>• **Level 2 — Balanced AI (`2×`/`3×`, `~242 KB`)**: *Edge-preserving 3×3 bilateral pre-denoise* (`sigmaRange: 10`) → model **`espcn-x3.onnx`** via `onnxruntime-web` (*WebGPU → WASM SIMD/MT fallback*) dengan *seamless feathered tiling* (`overlap: 14`) → *anti-ringing Lanczos-3* → *edge-aware micro-detail* seimbang (`CAS 0.40`, `deblur 0.22`).<br>• **Level 3 — High-Detail AI + Deblur (`3×`/`4×`, `~4.6 MB`)**: Model **`realesr-general-x4v3.onnx`** dengan *wide raised-cosine feathered tiling* (`overlap: 20` desktop / `16` mobile) → *anti-ringing Lanczos-3* → **Frequency-Separated Natural Detail Restoration** (5-row rolling buffer dengan jangkar ~15% pita rendah ke referensi Lanczos-3, redaman gradien tepi Sobel `1 / (1 + 7·edgeGrad)`, dan *strict local min/max clamping* `±0.016` — **bebas halo & efek plastik**).<br>Dilengkapi **Cache API (`juntools-sr-models-v1`)**, **Cancel**, **Before/After Slider + Side-by-Side + Zoom 200%**, **custom filename terkunci (`FilenameInput`)**, & Web Share sinkron. |
| **Video Upscaler** | `/sr-video` | Memperbesar & memperjelas video (MP4, MOV, WebM, MKV → MP4 H.264) dalam 3 level nyata:<br>• **Level 1 — Fast DSP (`1.5×`, maks 1080p, `0 KB`)**: Rantai FFmpeg WASM `scale` `bicubic+accurate_rnd` + `cas=strength=0.22` (`-preset ultrafast`, fallback `bilinear+unsharp`) dengan bitrate H.264 adaptif.<br>• **Level 2 — Balanced AI (`2×`, `~242 KB`)**: Restorasi *frame-by-frame* ONNX **`espcn-x3.onnx`** (*pre-denoise + feathered tiling + edge detail*) + mux H.264 adaptif (`CRF 19`, `veryfast` MT / `superfast` ST) + remux audio asli.<br>• **Level 3 — High-Detail AI + Deblur (`3×`, maks 1440p, `~4.6 MB`)**: Inferensi per-frame **`realesr-general-x4v3.onnx`** (*natural frequency-separated detail*) + mux H.264 (`CRF 17`) + *temporal shimmer smoothing* (`hqdn3d=0.5:0.4:2.0:1.5` dengan fallback otomatis).<br>Dilengkapi **guardrail ukuran, resolusi & durasi AI**, selector FPS AI (`10–24 fps`), **Mute Audio**, **Cancel**, **Before/After Video Sync Comparison**, **custom `.mp4` filename (`FilenameInput`)**, & Web Share sinkron. |

### 4. `JunNet` — Jaringan, DNS & Privasi (3 Tools · Zero Telemetry, 100% Real)

| Utilitas | Rute | Kemampuan Utama |
| :--- | :--- | :--- |
| **Real Speedtest & DoH** | `/net-speedtest` | Uji nyata **Ping (median RTT, 20 sampel)**, **Jitter**, **Download**, dan **Upload** (maks. `14 detik/fase` dan 260 MB total, irisan `≥ 250 ms`, sampel TCP *slow-start* awal dibuang saat ada `≥ 4` sampel) menampilkan **Average (total data ÷ total waktu)** bersama **Max** & **Min**, grafik SVG real-time + garis rata-rata, dan **DoH Latency Benchmark** (RFC 8484 CORS; resolver terbatas COEP ditandai badge **`CORS Terbatas`** + popover **`Info`**). |
| **Network Optimizer** | `/net-optimizer` | Catatan jujur batas *browser sandbox*, tombol 1-klik **Preset Optimal** (profil OS/perangkat, lingkungan, regulasi Wi-Fi region, serta hasil benchmark DoH/speedtest nyata), **Power User Manual Tuner**, dan **Generator Skrip OS Nyata** (`.ps1` Windows, `.sh` macOS/Linux, Private DNS Android, `.mobileconfig` iOS) dengan **validasi ketat anti-command-injection, XML 1.0 escaping, & `FilenameInput` mode `cliSafe` (`[A-Za-z0-9_-]`)** untuk nama skrip kustom. Skrip Windows benar-benar mengaktifkan DoH, dan setiap skrip diakhiri perintah untuk mengembalikan semua perubahan. |
| **CIDR & Privacy Inspector** | `/net-inspector` | Kalkulator subnet/CIDR IPv4 real-time (network, broadcast, rentang host, usable/total alamat, subnet/wildcard mask, `/31`, `/32`, layout bit biner 32-bit) + **Client Connection & Privacy Inspector** (HTTPS/Secure Context, Network Information API, Client Hints, opt-in kandidat lokal **WebRTC mDNS** 0 STUN, dan opt-in trace TLS/HTTP). |

---

## 🏠 Beranda & Kemudahan Harian

- **Beranda Baru (`/`)**: hero santai 1–2 kalimat, pencarian instan, chip use-case (*Lamaran Kerja*, *Kirim WA*, *Cetak KTP / Pas Foto*, *Perjelas Foto*), dan grid **6 tool terpopuler** yang langsung terlihat di layar pertama.
- **Quick Access — Favorit & Terakhir Dipakai**: tekan ikon bintang untuk menyematkan tool ke *Favorit* (maks 6, `juntools.pinnedTools`). *Terakhir Dipakai* (maks 6, `juntools.recentTools`) terisi otomatis dan bisa dihapus. Strip Pin & Recent hanya tampil jika ada isinya. Yang disimpan hanya ID tool di `localStorage`; isi file tidak pernah disimpan.
- **FAQ Privasi (accordion, 4 poin)**: apakah file di-upload ke server, kenapa bisa dipakai offline, aman untuk KTP & dokumen pribadi, dan benar-benar gratis tanpa watermark atau batas.
- **Banner Install PWA ringan**: di Android/Chrome memakai prompt pemasangan native (`beforeinstallprompt`); di iOS Safari muncul tips cara menambahkan ke Layar Utama. Tombol tutup bersifat permanen (`localStorage` `juntools.pwaInstallDismissed`).

---

## 🛡️ Arsitektur Keamanan & Engineering

JunTools dirancang dengan pertahanan berlapis untuk seluruh input file, nama unduhan, worker WASM, dan konfigurasi eksekusi:

1. **Sanitasi Nama File & Anti-Path-Traversal (`src/core/filename.ts`, `zip.ts`, `download.ts`)**:
   - Normalisasi Unicode `NFC`, pembersihan null byte (`\u0000`), karakter kontrol C0/DEL/C1, *Unicode Bidi overrides/isolates* (`U+202A–202E`, `U+2066–2069`, `U+200E/F`, `U+061C`), *zero-width chars*, dan *lone UTF-16 surrogates*.
   - Pemblokiran *path traversal* (`../`, `\`, prefix drive Windows `C:`), metakarakter shell/OS (``<>:"/\|?*`$;&'``), penamaan tersembunyi/flag CLI di awal nama (`.` / `-`), serta nama device terlarang Windows (`CON`, `PRN`, `AUX`, `NUL`, `COM1–9`, `LPT1–9`, termasuk bypass `con.backup.pdf`) dengan prefix aman `juntools-`.
   - Penguncian ekstensi otomatis (`normalizeFilenameExtension`), pemangkasan batas aman karakter (`80`/`100`) & byte UTF-8 (`≤ 200 B` tepat pada batas *codepoint*), mode **`cliSafe`** ketat (`[A-Za-z0-9_-]`) untuk skrip `JunNet`, *object map* bebas *prototype pollution* (`Object.create(null)`) di `createZipBlob`, serta sanitasi XML 1.0 (`escapeXml`) dan shell quoting di `script-generator.ts`.
2. **Validasi Biner Magic-Byte & Anti-Polyglot (`src/core/file-validator.ts`)**:
   - Memverifikasi struktur header biner nyata untuk JPG (`SOF/APP >= 0xC0`), PNG (`IHDR`), WebP (`RIFF`/`WEBP`/`VP8`), GIF (dimensi non-zero), BMP (`DIB` header & reserved bytes nol), HEIC vs AVIF (inspeksi lengkap kotak `ftyp`), PDF (`%PDF-1.x`/`2.x` dalam offset aman), serta video ISO BMFF/WebM/MKV (menolak audio-only `M4A` & gambar `HEIC/AVIF` yang menyamar).
   - **Anti Decompression-Bomb pra-dekode (`bitmap-utils.ts`)**: dimensi PNG/JPEG/WebP/GIF/BMP dibaca langsung dari header **sebelum** browser mengalokasikan buffer RGBA, sehingga file kecil yang mengaku `30.000×30.000 px` ditolak tanpa membuat tab/worker crash (batas `32.768 px` per sisi & `220 MP`, cukup untuk foto HP 200 MP).
   - Menolak secara eksplisit payload markup/skrip berbahaya (`<svg>`, `<!doctype>`, `<html`, `<script>`, `<?xml`, `javascript:`) meski disamarkan dengan ekstensi atau MIME gambar/PDF/video.
3. **Isolasi `COOP`/`COEP` & Kebijakan Keamanan HTTP (`vercel.json`)**:
   - Header produksi di seluruh rute Vercel: `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`, `Cross-Origin-Resource-Policy: same-origin`, `Content-Security-Policy` ketat (`object-src 'none'`, `frame-src 'none'`, `frame-ancestors 'none'`, `'wasm-unsafe-eval'`), `Strict-Transport-Security` (HSTS 2 tahun), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, dan `Permissions-Policy` yang hanya mengizinkan `camera` dan `geolocation` untuk situs ini.
   - `vercel.json` adalah **satu-satunya sumber CSP**: tag meta CSP di HTML dibuat dari sana saat build. `script-src` hanya `'self'` + `'wasm-unsafe-eval'` (tanpa `blob:`), `base-uri` dan `form-action` `'none'`.
   - **Tanpa permintaan pihak ketiga (v3.0.2)**: font Inter, JetBrains Mono, dan font tanda tangan di-host sendiri (`src/assets/fonts`, SIL OFL 1.1), sehingga CSP `style-src`, `font-src`, dan `connect-src` hanya mengizinkan `'self'` plus endpoint `JunNet` yang dipakai setelah persetujuan pengguna.
   - Mengaktifkan `self.crossOriginIsolated === true` untuk **`SharedArrayBuffer`**, **`@ffmpeg/core-mt` multi-threaded**, dan **WASM threads/SIMD `onnxruntime-web`** (dengan fallback otomatis *single-thread*).
4. **Manajemen Memori, Worker Concurrency & Lazy Bundle (`vite.config.ts`)**:
   - Zeroing dimensi `<canvas>` / `OffscreenCanvas` pada jalur `finally`/error, `ImageBitmap.close()`, pelepasan sesi ORT saat dibatalkan, `cancelledJobIds` Set & `activeRunIdRef` anti-stale-race di Web Workers / FFmpeg WASM, pembersihan virtual FS FFmpeg, `cameraRequestIdRef` guard untuk `getUserMedia`, serta jeda aman **30 detik** sebelum `URL.revokeObjectURL` agar unduhan iOS Safari tidak terputus.
   - Seluruh 18 utilitas di-code-split via `React.lazy` di `src/core/registry.ts`; model AI (`/models/*.onnx`), runtime WASM (ONNX Runtime, `@ffmpeg/*`, `heic-to`, `pdf.worker`), dan endpoint lintas-origin `JunNet` dikecualikan dari *precache* utama PWA (`vite-plugin-pwa`).
5. **SEO & Kesiapan Promosi (`index.html`, `public/`)**:
   - `<link rel="canonical">` ke `https://juntools.vercel.app/`, meta Open Graph & Twitter Card (gambar `public/og-image.png` 1200×630), serta JSON-LD `WebApplication` statis di `index.html`. JSON-LD berupa blok data `application/ld+json` yang tidak dieksekusi, sehingga tidak perlu melonggarkan CSP.
   - Build menulis satu halaman HTML per utilitas (`vite.config.ts`) dengan judul, deskripsi, dan *canonical* sendiri, plus `404.html` (alamat tak dikenal membalas status 404 sungguhan) dan `sitemap.xml`, semuanya dari `src/core/registry.ts`.
   - Lisensi pihak ketiga: `public/licenses/THIRD-PARTY-NOTICES.txt` dan `licenses/npm-packages.md` (dibuat saat build).
6. **Reliabilitas HP Spek Rendah (`src/core/ort-guard.ts`)**: guard bersama kini dipakai `ai-doc-engine.ts` (Foto Dokumen) dan `ai-sr-engine.ts` (JunSR):
   - Adapter WebGPU software (SwiftShader / llvmpipe / WARP / fallback) ditolak, lalu langsung memakai WASM.
   - Timeout inisialisasi sesi WebGPU **10 detik** dan `session.run()` **15 detik**.
   - Latch `webgpuDisabled`: setelah WebGPU gagal, sesi berikutnya tidak mencobanya lagi.
   - Fallback otomatis di tengah proses ke WASM multi-thread (`wasm-mt`, saat `crossOriginIsolated`) atau single-thread (`wasm-st`); tile yang gagal diulang di WASM.
   - Isolasi bundle tidak berubah: model `.onnx` & `ort-wasm` tetap *lazy-load*, tidak masuk precache `dist/sw.js`, dan tidak ada di `dist/assets/index-*.js`.

---

## 💻 Dukungan Lintas Platform & Ergonomi

- **macOS (Safari, Chrome, Arc, Finder, Retina Display)**: Pintasan tempel adaptif **`⌘V`** vs **`Ctrl+V`**, font smoothing Retina & anti *overscroll* putih, normalisasi Unicode NFD → NFC, serta penyaringan otomatis file sistem `.DS_Store` dan `._*`.
- **iOS Safari & Android Chrome (Mobile-First)**: Akses kamera belakang default + ganti kamera di **Foto Dokumen**, 3-layer Safari-safe image decoder (`heic-to/csp` + fallback native `<img>` → `safeCreateImageBitmap` → `<canvas>`), In-App Browser Guard, jeda aman `30 detik` sebelum `URL.revokeObjectURL`, `Web Share API`, **Screen Wake Lock**, input `16px` anti-zoom di layar `< 640px`, tap target `≥ 44×44px`, & *Sticky Mobile Action Bar*.
- **PWA Offline-Ready**: `vite-plugin-pwa`. Versi baru diunduh di latar belakang lalu **menunggu persetujuan pengguna** lewat banner (`src/core/app-update.ts`), jadi tab yang sedang dipakai tidak pernah berganti versi atau kehilangan hasil. Endpoint lintas-origin Speedtest & DoH tidak pernah di-cache oleh Service Worker; aset AI (`/models/*.onnx` & ONNX Runtime) dimuat *on-demand* di luar precache utama agar instalasi awal tetap ultra-cepat.

---

## 🧱 Struktur Proyek

```text
JunTools/
├── AGENTS.md                          # Aturan workflow dev → main → Vercel & guardrails proyek
├── .github/workflows/
│   ├── ci.yml                         # CI verification (tsc, oxlint, vite build)
│   ├── claude-code-review.yml         # Review otomatis Claude di setiap PR
│   └── claude.yml                     # Claude merespons mention @claude di issue & PR
├── vercel.json                        # Konfigurasi Vercel: COOP/COEP/CORP, CSP, Permissions-Policy, cache
├── public/
│   ├── favicon.svg
│   ├── icons/                         # Ikon PWA (192, 512, maskable, apple-touch-icon)
│   ├── og-image.png                   # Gambar Open Graph / Twitter Card 1200×630
│   ├── licenses/                      # Pemberitahuan & teks lisensi pihak ketiga (FFmpeg, libheif, model AI, font)
│   ├── robots.txt                     # Aturan crawler & rujukan sitemap
│   └── models/                        # Model AI ONNX on-demand (espcn-x3.onnx, realesr-general-x4v3.onnx, docaligner-lcnet100.onnx + NOTICE.txt)
├── src/
│   ├── components/
│   │   ├── layout/                    # Navbar (Dark/Light, ID/EN), Footer komunitas, Layout, PreferencesProvider, ToolHeader, PrivacyBadge
│   │   ├── pdf/                       # PdfPageCanvas, pdf-error.ts, use-output-name.ts (dipakai Kompres, Tanda Tangan & Watermark PDF)
│   │   └── ui/                        # FilenameInput (+ Auto-Timestamp), CompletedTimestampBadge, Dropzone, GlassCard, ProgressBar, ShareFileButton, StickyMobileBar, WakeLockNotice, PresetChips (Sekali Klik), InstallPwaBanner
│   ├── core/
│   │   ├── app-update.ts              # Registrasi Service Worker & pembaruan versi atas persetujuan pengguna
│   │   ├── locale.ts                  # tr(id, en) untuk modul inti & worker di luar React
│   │   ├── ort-runtime.ts             # Loader tunggal ONNX Runtime Web (aset ber-hash)
│   │   ├── pdf-copy-pages.ts          # Salin halaman PDF tanpa isi halaman lain (Merge & Split)
│   │   ├── jpeg-metadata.ts           # Buang GPS/EXIF dari JPEG & tulis DPI cetak
│   │   ├── registry.ts                # Registry 4 Sub-Suite & 18 tool aktif (React.lazy)
│   │   ├── preferences.ts             # State, konstanta & usePreferences/useT/useAutoTimestamp hooks (theme, locale, auto-timestamp, pinnedTools & recentTools)
│   │   ├── i18n.ts                    # Kamus ID/EN lengkap untuk seluruh suite & 18 utilitas
│   │   ├── filename.ts                # Sanitasi nama file ketat + auto-timestamp _YYYY-MM-DD_HH-mm anti-duplikasi & batas 200 B UTF-8
│   │   ├── doc-scanner/               # Engine Foto Dokumen (ai-doc-engine.ts DocAligner ONNX + vision.ts Border-Color/Hough/Deskew/Paper + export.ts)
│   │   ├── ffmpeg-engine.ts           # Loader bersama @ffmpeg/core-mt + fallback runtime @ffmpeg/core
│   │   ├── sr/                        # Engine JunSR (image-sr-dsp.ts Catmull-Rom/Bilateral/Freq-Detail + ai-sr-engine.ts ONNX WebGPU/WASM + Cache API)
│   │   ├── net/                       # Modul inti JunNet (speedtest Avg/Max/Min, DoH, optimizer, CIDR, WebRTC, XML/shell-safe script-generator)
│   │   ├── platform.ts                # Deteksi macOS (⌘V / Ctrl+V) & filter file sistem
│   │   ├── file-validator.ts          # Magic bytes gambar/PDF/video + blokir SVG/HTML polyglot & XSS
│   │   ├── image-decoder.ts           # 3-layer Safari-safe image decoder
│   │   ├── bitmap-utils.ts            # safeCreateImageBitmap & klasifikasi error dekode
│   │   ├── limits.ts                  # Batas aman dimensi kanvas & PDF render
│   │   ├── zip.ts                     # Anti-Zip-Slip, NFC Unicode, Object.create(null) & helper ZIP
│   │   ├── useWakeLock.ts             # Screen Wake Lock API hook
│   │   ├── memory.ts                  # ObjectUrlRegistry & downscaled thumbnail
│   │   ├── download.ts                # Delegasi sanitasi nama file, iOS-safe 30s revoke, & Web Share API
│   │   ├── format.ts                  # Format byte, stempel tanggal/jam (_YYYY-MM-DD_HH-mm & lokal), & komparasi ukuran ID/EN
│   │   ├── pdf-render.ts              # Render halaman PDF via pdfjs-dist untuk Kompres, Tanda Tangan & Watermark
│   │   ├── pdf-compress.ts            # Kompres PDF: mode Teks Tetap Tajam & Target Ukuran Ketat (pencarian biner + Canvas JPEG)
│   │   ├── pdf-stamp.ts               # Helper bersama Tanda Tangan & Watermark (embed pdf-lib, koreksi rotasi & CropBox)
│   │   ├── id-photo-layout.ts         # Layout kertas A4 / F4 / 4R, KTP 85,6 × 53,98 mm @300 DPI, & garis potong
│   │   ├── image-input.ts             # Normalisasi input gambar (JPG, PNG, WebP, HEIC) untuk tool-tool baru
│   │   ├── ort-guard.ts               # Guard WebGPU (tolak software adapter, timeout sesi & run, latch webgpuDisabled) bersama ONNX engines
│   │   └── target-size.ts             # Pencarian biner target ukuran (kualitas lalu dimensi) untuk Batas ukuran per foto
│   ├── pages/
│   │   ├── LandingPage.tsx            # Beranda: hero santai, pencarian instan, chip use-case, Quick Access Pin & Recent, grid tool terpopuler, FAQ Privasi (/)
│   │   └── NotFoundPage.tsx
│   ├── tools/
│   │   ├── jpg-to-pdf/                # JunFiles (#1) — Image to PDF
│   │   ├── doc-scanner/               # JunFiles (#2) — Foto Dokumen (Hybrid ONNX AI + Paper Sizing + Fine-Deskew)
│   │   ├── merge-pdf/                 # JunFiles (#3) — Merge PDF
│   │   ├── split-pdf/                 # JunFiles (#4) — Split & Extract PDF (Range + Split All ZIP)
│   │   ├── pdf-to-image/              # JunFiles (#5) — PDF to Image (Batch + ZIP)
│   │   ├── zip-compressor/            # JunFiles (#6) — Universal ZIP Compressor
│   │   ├── compress-pdf/              # JunFiles (#7) — Kompres PDF (Teks Tetap Tajam & Target Ukuran Ketat)
│   │   ├── sign-pdf/                  # JunFiles (#8) — Tanda Tangan PDF (SignPdfPage, SignaturePad, PlacementBox, placement.ts)
│   │   ├── watermark-doc/             # JunFiles (#9) — Watermark KTP & Dokumen (foto & PDF multi-halaman)
│   │   ├── id-photo-sheet/            # JunFiles (#10) — Pas Foto & Cetak KTP (IdPhotoSheetPage, CropFrame, crop.ts)
│   │   ├── image-converter/           # JunPicts / JunVids — Image Converter
│   │   ├── image-compressor/          # JunPicts / JunVids — Image Compressor
│   │   ├── video-compressor/          # JunPicts / JunVids — Video Compressor (MT + fallback)
│   │   ├── junsr/                     # Shared JunSR UI (JunSrSubNav & BeforeAfterSlider)
│   │   ├── sr-image/                  # JunSR — Image Upscaler (L1 DSP + L2/L3 ONNX AI)
│   │   ├── sr-video/                  # JunSR — Video Upscaler (L1 FFmpeg + L2/L3 ONNX AI)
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

### `v3.2.0` — FFmpeg 9: Kompres Video Lebih Cepat

- **FFmpeg 5.1 → 9** (`@ffmpeg/core-mt` 0.13): klip 1080p 6 detik di preset *Jernih 1080p* selesai 7,5 detik, sebelumnya 19,7 detik (PC 16-core, Chromium).
- Core baru mengatur thread sendiri, jadi `withThreadBudget()` dan pengecualian worker di `vite.config.ts` dihapus.
- Diuji di Chromium, Firefox, dan WebKit, dengan 2–64 core dan mode *single-thread*. Memori saat mesin siap naik sekitar 13–18%.

### `v3.1.0` — Audit Menyeluruh: Privasi, Keamanan & Keandalan

**Privasi & keamanan**
- **Split PDF tidak lagi menyembunyikan isi halaman lain.** Mengekstrak halaman yang punya tautan internal (misalnya daftar isi) dulu ikut menyimpan halaman tujuan secara tak kasatmata di file hasil; daftar gambar bersama dan isian formulir juga ikut terbawa. Kini hasil hanya berisi halaman yang dipilih, dan lapisan tersembunyi tetap tersembunyi.
- **Lokasi GPS, model kamera, dan waktu rekam dibuang** dari hasil Video Compressor, Video Upscaler, dan Image to PDF preset *Original*.
- **JunNet berhenti total saat izin dicabut** (dulu masih ada permintaan keluar), dan teks persetujuan menyebut semua server yang dihubungi.
- **CSP lebih ketat** dan hanya ditulis di `vercel.json`: skrip `blob:` tidak lagi diizinkan. Alamat tak dikenal membalas 404 sungguhan.
- Rantai pasok: GitHub Actions dikunci ke commit, npm tidak menjalankan skrip instalasi dan menolak rilis berumur < 7 hari, Dependabot bulanan ke `dev`.

**Video**
- Video tegak (rekaman HP) tidak lagi mengecil: 1080×1920 dulu menjadi 606×1080 di preset 1080p dan semua level upscaler.
- Video Upscaler Level 1 jalan untuk video yang dimensinya tidak terbaca browser (HEVC, MKV); target 16 MB WhatsApp juga berlaku untuk video itu.
- Video AI tidak lagi terpotong saat audionya lebih pendek.

**PDF & dokumen**
- Scan faks, JBIG2, JPEG 2000, dan teks Asia tidak lagi kosong; ekspor dihentikan bila ada isi yang tidak terbaca, bukan pura-pura berhasil. PDF bisa dibuka lagi di Safari 16.4+.
- Kompres PDF tidak membuang isi, mencapai target yang memang mungkin, dan memperingatkan soal tanda tangan digital / e-Meterai.
- Foto Dokumen: halaman kosong tetap putih, blok hitam tetap hitam, warna KTP dipertahankan, struk panjang tidak gepeng, dan deteksi duplikat tahan cahaya tidak rata.
- JPG pas foto membawa 300 DPI supaya cetakannya pas.

**Gambar, ZIP & nama file**
- Upscaler AI memakai jauh lebih sedikit memori, logo transparan bebas pinggiran gelap, dan nama file selalu cocok dengan hasilnya.
- Kompres & konversi gambar memberi catatan jujur per foto (terpotong, bergerak, tidak bisa lebih kecil); warna foto HEIC iPhone kini tepat.
- ZIP: folder kosong dan nama asli (`.env`, `README.MD`) terjaga, file yang tidak terbaca dilaporkan, dan nomor induk atau tanggal di nama file tidak lagi terpotong.

**Aplikasi**
- Versi baru menunggu persetujuan; tab yang sedang dipakai tidak berganti versi sendiri. Kode yang gagal dimuat menampilkan tombol muat ulang.
- Setiap utilitas punya judul, deskripsi, dan alamat sendiri untuk mesin pencari dan saat dibagikan.
- Tidak ada pelanggaran WCAG A/AA menurut axe di 19 halaman (gelap & terang), dan seluruh pesan tersedia dalam Indonesia & Inggris.
- Skrip Network Optimizer benar-benar mengaktifkan DoH di Windows 11 dan bisa dikembalikan sepenuhnya.
- Untuk pengembang: `npx tsc --noEmit` dulu tidak memeriksa apa pun dan kini memeriksa seluruh aplikasi; tool video jalan lagi di `npm run dev`; ONNX Runtime tidak lagi terkirim dua kali (−29,5 MB).

### `v3.0.2` — Font Di-host Sendiri (Tanpa Google Fonts) & Ekspor WebP Foto Dokumen Aman di Safari

- **Tanpa permintaan pihak ketiga**: Inter, JetBrains Mono, dan tiga font tanda tangan (Caveat, Dancing Script, Great Vibes) kini di-host sendiri sebagai subset WOFF2 latin/latin-ext (`src/assets/fonts`, SIL OFL 1.1). Google Fonts dihapus dari `index.html` dan dari CSP (`style-src`, `font-src`, `connect-src`). Font UI ikut *precache* PWA, jadi tampilan tetap utuh saat offline; font tanda tangan hanya dimuat saat Tanda Tangan PDF dipakai. Teks JetBrains Mono ketebalan 600 kini dirender asli dari *variable font*, bukan tebal tiruan browser.
- **Ekspor WebP di Foto Dokumen aman di Safari**: Safari tidak bisa meng-encode WebP dan diam-diam menghasilkan PNG berukuran besar berlabel `.webp`. Kini ekspor otomatis jatuh ke JPEG dengan ekstensi `.jpg` yang benar, baik per halaman maupun ZIP.
- Audit statis API rawan di Safari pada seluruh `src/` (*iterator helpers*, `Promise.withResolvers`, `AbortSignal.any`, canvas `filter`, dll.): tidak ada temuan lain; baseline tetap Safari 16.4+ (syarat Tailwind v4).
- Diverifikasi: 19 rute tanpa satu pun permintaan pihak ketiga dan tanpa pelanggaran CSP, `crossOriginIsolated` tetap `true`, FAQ privasi diperbarui.
- **Diuji juga di engine Safari (WebKit)**: WebKitGTK 2.54 *headless*, baik dengan `SharedArrayBuffer` aktif seperti Safari maupun tanpa SAB (jalur *fallback single-thread*). Sweep 19 rute × desktop/mobile × dark/light **76/76 bersih** di build lokal dan situs live. Delapan alur lolos tanpa error: Kompres PDF (target 300 KB → 242.876 B), Tanda Tangan (font tulisan tangan), Watermark, Pas Foto 3×4 latar merah, Image Compressor CPNS (296.262 B), Image to PDF Lamaran, Foto Dokumen, dan Video Compressor (FFmpeg multi-thread & single-thread).

### `v3.0.1` — Video Compressor & Video Upscaler Tidak Lagi Macet di 0%

- **Kompres video & SR Video kembali jalan di HP octa-core dan PC/laptop modern**: `@ffmpeg/core-mt` hanya menyiapkan 32 *thread* WebAssembly, sedangkan jumlah *thread* otomatis FFmpeg 5.1 (decoder, filter, dan x264) melampauinya di perangkat ≥ 8 core, sehingga proses berhenti di 0% tanpa pesan. Semua perintah FFmpeg kini lewat `withThreadBudget()` (`src/core/ffmpeg-engine.ts`): decoder & filter maks. 4 *thread*, encoder maks. 6 (±19 dari 32).
- **Preset `veryfast` tidak lagi crash** (*Status / Chat WA*, *Jernih 1080p*, mux AI Video Upscaler): *lookahead thread pool* x264 memicu `RuntimeError: function signature mismatch` di build WASM ini, jadi kini dikunci `lookahead-threads=1`.
- Diverifikasi di Chromium 16-core (desktop & mobile `390×844`): klip 1080p 10 detik selesai 2–11 detik di keempat preset, klip 30 detik 33,8 MB → 9,99 MB lewat preset WA (< 16 MB), Video Upscaler Level 1 & Level 2 AI menghasilkan MP4 valid, 0 error konsol.

### `v3.0` — JunFiles Harian: Kompres & Tanda Tangan PDF, Watermark KTP, Pas Foto & KTP Siap Cetak + Preset Sekali Klik & Beranda Baru
- **4 Tool Baru di `JunFiles` (14 → 18 tool aktif)**, semua lazy-loaded dengan Dark/Light, `ID`/`EN`, dan tap target `≥ 44×44px`:
  - **Kompres PDF (`/compress-pdf`)**: mode *Teks Tetap Tajam* dan *Target Ukuran Ketat* (`< 300 KB / 500 KB / 1 MB / 2 MB` atau custom), tombol Batal, perbandingan sebelum/sesudah, serta catatan jujur saat mode raster dipakai.
  - **Tanda Tangan PDF (`/sign-pdf`)**: gambar, foto tanda tangan di kertas, atau ketik nama; drag & resize di halaman; opsi cap tanggal. Helper bersama `src/core/pdf-stamp.ts`.
  - **Watermark KTP & Dokumen (`/watermark-doc`)**: foto & PDF multi-halaman, preset *Verifikasi / Lamaran Kerja / Salinan*, pola diagonal atau tengah, serta pratinjau instan.
  - **Pas Foto & Cetak KTP (`/id-photo-sheet`)**: crop `2×3 / 3×4 / 4×6 cm` di kertas A4 / F4 / 4R, mode KTP bolak-balik 1:1 (300 DPI), dan ganti latar polos Merah / Biru / Putih tanpa model AI.
- **Preset "Sekali Klik"** (tidak menghapus kontrol manual): *Image Compressor* & *Image Converter* (*Kirim WA*, *Email / Portal HRD*, *Portal CPNS / Kampus*) dengan **Batas ukuran per foto** manual; *Video Compressor* (*Status / Chat WA*, *Hemat Memori HP*, *Jernih 1080p*; label `Ringan` kini `Ringan (LMS / Chat)`); *Image to PDF* (*Lampiran Lamaran*, *Cetak Tajam A4*, *Cetak Tajam F4*) dengan ukuran halaman **F4 / Folio** baru; *Foto Dokumen* (*Scan KTP / Kartu*, *Dokumen A4*, *Dokumen F4 / Folio*).
- **Beranda Baru & Quick Access**: hero santai, pencarian instan, chip use-case, grid tool terpopuler di layar pertama, *Favorit* (pin, maks 6, `juntools.pinnedTools`) & *Terakhir Dipakai* (maks 6, `juntools.recentTools`), FAQ Privasi 4 poin, serta banner `InstallPwaBanner` (dismiss permanen).
- **Kesiapan Promosi**: canonical, Open Graph & Twitter Card, JSON-LD `WebApplication` statis di `index.html`, `public/og-image.png` (1200×630), `public/robots.txt`, dan `public/sitemap.xml` (19 URL).
- **Reliabilitas HP Spek Rendah**: `src/core/ort-guard.ts` dipakai bersama oleh `ai-doc-engine.ts` dan `ai-sr-engine.ts`. Software WebGPU ditolak, timeout sesi `10 detik` dan `session.run()` `15 detik`, latch `webgpuDisabled`, serta fallback otomatis ke `wasm-mt` / `wasm-st`. Model `.onnx` & `ort-wasm` tetap lazy-load.

### `v2.8` — Foto Dokumen Lebih Lurus, Lebih HD & Efek Lebih Bersih + Audit `vision.ts` / `image-sr-dsp.ts`
Diukur dengan harness objektif (halaman A4 sintetis diproyeksikan kamera pinhole nyata: miring, bayangan, blur, noise; 12 MP, 48 MP, frame 1080p, landscape, & fotokopi miring):
- **Halaman lebih lurus & rapi (`refineQuadHighRes`)**: sudut dokumen kini di-*refit* sub-piksel di resolusi tinggi: CV (grid 280 px) lewat `640 → 1600 px`, AI (sudah presisi ±0,1%) cukup pass halus `1600 px` ±0,3% agar tidak tertarik ke garis meja/sambungan di dekat kertas. Error sudut turun dari **2–5 px → 0,2 px**, kemiripan hasil ke halaman asli (NCC) naik hingga **0,36 → 0,84**, dan sisa miring `−0,35° → 0°`. Berlaku untuk unggah foto, shutter manual, maupun *auto-capture* (quad live yang tertinggal EMA ikut diperbaiki di frame penuh).
- **Deskew tanpa blur**: sudut miring sisa diestimasi pada *probe* 800 px (ambang tinta persentil-97, tidak terganggu logo/stempel hitam, langkah `0,05°`) lalu dipanggang langsung ke homografi — halaman kini di-resample **satu kali** (sebelumnya warp + rotasi bilinear terpisah). Fotokopi miring `1,5°` kini terkoreksi tepat `1,50°` (sebelumnya `1,35°`).
- **Lebih HD**: batas output naik ke **`3508 px` (A4 300 DPI) desktop / `2800 px` mobile** (sebelumnya `2400/1900`), interpolasi bicubic Catmull-Rom hingga **12 MP** (sebelumnya jatuh ke bilinear di atas 4,5 MP), *prefilter* anti-aliasing saat foto diperkecil ekstrem, stream kamera **4K** (sebelumnya 1080p ≈ 100 DPI), dan JPEG **0,92** (sebelumnya 0,86–0,88).
- **Efek filter lebih bersih**: *B&W Crisp* tidak lagi membuat blok/judul hitam pekat jadi "bolong" putih (isian abu sedang & kertas berbayang tetap memakai ambang adaptif); *Magic* memakai white-balance global + koreksi bayangan pada luma sehingga kotak warna pastel & stabilo tidak lagi belang putih, transisi warna kontinu (tanpa bintik di kertas berwarna); *Grayscale* menghapus bayangan lebih tuntas; estimasi iluminasi kertas memakai rata-rata area (kebal glare/hot pixel) tanpa ekstrapolasi di tepi halaman.
- **Robustness**: quad cekung/kolinear dari editor sudut kini ditolak dengan pesan jelas (sebelumnya halaman terlipat diam-diam), *non-max suppression* Hough benar di wrap `θ=0/π` (tepi vertikal), hash duplikat memakai downscale kualitas tinggi.
- **`JunSR` DSP (`image-sr-dsp.ts`)**: penajaman CAS & micro-detail kini diskalakan alpha pada buffer *premultiplied* (menghilangkan halo abu di tepi logo semi-transparan, deviasi warna 19 → 2 level), dan clamp anti-ringing hanya aktif saat upscale agar garis tipis tidak hilang saat downscale.

### `v2.7` — Hardening Keamanan & Perbaikan Bug untuk Pemakaian Harian
Audit menyeluruh branch `dev` dengan pendekatan *smallest complete change* (perbaikan di *shared code*, tanpa dependensi baru):
- **Anti Decompression-Bomb sebelum dekode (`src/core/bitmap-utils.ts`, `image-decoder.ts`)**: sebelumnya batas resolusi baru dicek *setelah* gambar didekode penuh, sehingga PNG beberapa KB berdimensi palsu `30.000×30.000` (≈3,6 GB RGBA) bisa membuat tab crash. Kini dimensi dibaca dari header PNG/JPEG (termasuk EXIF/ICC besar)/WebP (`VP8`/`VP8L`/`VP8X`)/GIF/BMP dan ditolak sebelum `createImageBitmap` maupun fallback `HTMLImageElement` — melindungi Image Converter/Compressor, Image to PDF, JunSR Image, dan Foto Dokumen sekaligus.
- **Verifikasi Integritas Model AI SHA-256 (`src/core/integrity.ts`)**: model `ESPCN 3×`, `Real-ESRGAN v3`, dan `DocAligner` kini dicocokkan dengan hash SHA-256 yang di-*pin* baik saat diunduh maupun saat dibaca dari Cache API. Cache yang korup/usang (mis. model diperbarui di URL yang sama) otomatis diunduh ulang, bukan membuat sesi ONNX gagal permanen.
- **Batas Format ZIP Aman (`zip-archive.worker.ts`)**: `fflate` menulis ZIP klasik tanpa Zip64, sehingga arsip > 4 GB atau > 65.535 file sebelumnya **korup diam-diam**. Kini ditolak di awal dengan pesan jelas untuk membagi arsip.
- **Batas Keras Ukuran Video Compressor**: input di atas `~2 GB` (desktop) / `512 MB` (mobile) kini ditolak dengan pesan jelas, bukan membuat FFmpeg.wasm kehabisan memori dan tab crash tanpa penjelasan.
- **Kamera Foto Dokumen Terputus Sistem**: jika izin kamera dicabut, kamera direbut aplikasi lain, atau perangkat dicabut, status kamera kini kembali *idle* dengan pesan jelas — sebelumnya UI tetap "aktif" dengan video beku dan loop deteksi terus memproses frame hitam.
- **Header HSTS (`vercel.json`)**: `Strict-Transport-Security: max-age=63072000; includeSubDomains` ditambahkan eksplisit ke seluruh rute.
- **Pembaruan Patch Dependensi**: `vite 8.4.4`, `react-router 8.5.5`, `fflate 0.8.4`, `@dnd-kit 0.5.4` (`npm audit --omit=dev`: 0 kerentanan runtime).

### `v2.6` — Foto Dokumen Hybrid AI ONNX + Ukuran Kertas Presisi & Auto-Timestamp di Seluruh Suite
- **Foto Dokumen Hybrid AI ONNX + CV Presisi (`/doc-scanner`)**:
  - **Model AI Deteksi Sudut Kertas (`DocAligner LCNet-100`, Apache-2.0)**: Dimuat *lazy on-demand* (~4,77 MB dari `/models/docaligner-lcnet100.onnx`, lengkap dengan `public/models/NOTICE.txt`, dicache di Cache API `juntools-doc-models-v1`, dieksekusi di GPU/CPU browser via `onnxruntime-web` WebGPU → WASM fallback) dengan *serialized queue* anti-tabrakan & tombol toggle/hapus cache AI.
  - **Multi-Strategy CV Upgrade**: Menambahkan *Border-Color Perceptual RGB Distance Segmentation* untuk membedakan kertas putih/berwarna pada latar meja terang/krem/kayu serta *Gradient-Guided 4-Line Hough Clustering* dan `snapAiQuadToEdges` sebagai pasangan AI maupun fallback offline.
  - **Auto-Snap Ukuran Kertas Standar & Dimensi PDF Fisik**: Mengenali dan mengunci proyeksi dalam toleransi `±8,5%` ke **A4 (`210×297 mm`)**, **F4 / Folio (`215×330 mm`)**, **Letter (`216×279 mm`)**, atau **Kartu ID / KTP (`85,6×54 mm`)** beserta pilihan preset manual (`Auto`, `A4`, `F4`, `Letter`, `KTP/ID`, `Bebas`), termasuk penerbitan dimensi PDF presisi di `export.ts`.
  - **Fine-Deskew Pasca-Warp (`±6°`)**: Pelurusan sisa kemiringan garis teks/ink secara otomatis berbasis proyeksi horizontal berlatar dinormalisasi tanpa memotong tepi halaman.
- **Auto-Timestamp Tanggal & Jam (`_YYYY-MM-DD_HH-mm` + `CompletedTimestampBadge`) di Seluruh 14 Utilitas**:
  - Menambahkan toggle persisten **`Auto Tanggal & Jam`** (`localStorage` `juntools.autoTimestamp`, default ON) langsung pada komponen `FilenameInput` (`src/core/filename.ts`), lengkap dengan logika anti-duplikasi & penjagaan batas aman **≤ 200 byte UTF-8**.
  - Menampilkan komponen ringkas `<CompletedTimestampBadge />` (`Selesai · <waktu lokal>` / `Completed · <local time>`) di seluruh 14 utilitas lintas `JunFiles`, `JunPicts / JunVids`, `JunSR`, dan `JunNet`.
- **Poles Kontras Light Mode**: Menambahkan warna status *disabled* bernada lembut pada tombol CTA utama di **Light Mode** (`src/index.css`) agar konsisten bebas silau.

### `v2.5` — Rename File Sebelum Unduh di Seluruh Suite, Upgrade Foto Dokumen Proyeksi/Anti-Duplikat & JunSR 3-Level Alami
- **Ubah Nama File Kustom Sebelum Unduh (`src/core/filename.ts` + `FilenameInput`)**:
  - Hadir di seluruh **12 utilitas penghasil file/skrip** lintas `JunFiles` (`Image to PDF`, `Foto Dokumen`, `Merge PDF`, `Split & Extract PDF` baik mode Range maupun Split All ZIP, `PDF to Image` termasuk setelah render, `ZIP Compressor`), `JunPicts / JunVids` (`Image Converter`, `Image Compressor`, `Video Compressor`), `JunSR` (`Image Upscaler`, `Video Upscaler`), hingga `JunNet` (`Network Optimizer` mode `cliSafe` untuk `.ps1`, `.sh`, `.mobileconfig`).
  - Mengedit *basename* dengan ekstensi terkunci otomatis, pratinjau output *live*, penomoran batch zero-padded (`-01`, `-halaman-01`), sinkronisasi penuh ke `Web Share API`, serta sanitasi ketat terhadap *path traversal*, Unicode Bidi/kontrol, nama device Windows, dan batas 200 byte UTF-8.
- **Upgrade `JunFiles` #2 Foto Dokumen (`/doc-scanner`)**:
  - **Koreksi Perspektif Lebih Lurus & Proporsional**: Penyempurnaan tepi 11-titik sub-pixel Sobel + *Huber-IRLS line fitting*, perlindungan rotasi 90° pada `orderQuadPoints`, serta **pemulihan rasio aspek proyeksi Zhang & He (2007)** agar dokumen miring tetap proporsional persegi panjang.
  - **Jeda Auto-Capture ~3,8 Detik + Countdown Live**: Memberi waktu ganti kertas nyaman setelah capture otomatis dengan pill indikator & bar hitung mundur (`Ganti kertas… / Switch paper…`), serta mulai menghitung *setelah* pemrosesan frame selesai.
  - **Peringatan Dokumen Duplikat (>2×)**: Deteksi kemiripan *perceptual 64-bit dHash* (tahan orientasi normal & terbalik 180°) yang memunculkan banner aksesibel saat halaman yang sama terekam **≥ 3 kali**, dengan aksi 1-klik **Hapus Duplikat** atau **Tetap Simpan**.
- **Diferensiasi Nyata 3 Level `JunSR` (`/sr-image` & `/sr-video`) Tanpa Efek Plastik/Halo**:
  - **Level 1 (`Fast DSP`)**: `resampleFastBicubic` 4-tap Catmull-Rom + CAS ringan (gambar) dan `bicubic+accurate_rnd,cas` `-preset ultrafast` (video) untuk kecepatan instan.
  - **Level 2 (`Balanced AI`)**: *3×3 bilateral pre-denoise* (`sigmaRange: 10`) → **`espcn-x3.onnx`** feathered tiling → Lanczos-3 → *edge-aware micro-detail* terukur.
  - **Level 3 (`High-Detail AI + Deblur`)**: **`realesr-general-x4v3.onnx`** (*raised-cosine overlap* 20/16px) → **Frequency-Separated Natural Detail Restoration** (jangkar 15% pita rendah ke Lanczos-3, redaman tepi Sobel `edgeDamp`, & *clamping* anti-halo `±0.016`) + *temporal shimmer smoothing* (`hqdn3d`) pada video.
- **Hardening Keamanan, Konkurensi Worker & Memori**:
  - Menambahkan `frame-src 'none'` pada HTTP CSP `vercel.json`, `escapeXml()` ketat pada `.mobileconfig` & proteksi *shell-quoting* di `JunNet`, deteksi polyglot/SVG/XSS dan validasi header biner ketat (`file-validator.ts`), proteksi *prototype pollution* ZIP (`Object.create(null)`), perbaikan *race condition* kamera `getUserMedia`, pembatalan sesi ORT/FFmpeg/Web Worker berbasis token run & `cancelledJobIds` Set, serta penyempurnaan `i18n` `ID`/`EN` dan tap target mobile `≥ 44px`.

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
- **Migrasi Vercel & Multi-Threaded FFmpeg**: Bermigrasi dari hosting statis GitHub Pages ke Vercel dengan `vercel.json` (`COOP: same-origin`, `COEP: require-corp`, HTTP-level CSP, SPA rewrites), mengaktifkan `@ffmpeg/core-mt` dengan fallback `@ffmpeg/core`, menyelaraskan Vite `base: '/'` & Workbox PWA, serta menghapus `public/404.html`.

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

Perintah verifikasi sebelum commit:

```bash
npx tsc --noEmit      # Type-check ketat TypeScript
npx tsc -b --noEmit   # Project references type-check
npm run lint          # Oxlint (0 warning / 0 error)
npm run build         # Production build (base '/')
npm run preview       # Pratinjau build produksi dengan header COOP/COEP
```

### Workflow Rilis (`dev` → `main` → Vercel)

1. Kembangkan & uji perubahan di branch `dev` (`npx tsc --noEmit`, `npx tsc -b --noEmit`, `npm run lint`, `npm run build`), sekaligus perbarui `README.md`.
2. Buka Pull Request `dev` → `main`, lalu merge setelah GitHub Actions CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) lolos dan temuan Claude Code Review ([`.github/workflows/claude-code-review.yml`](.github/workflows/claude-code-review.yml)) ditangani.
3. Deploy & verifikasi live URL Vercel ([https://juntools.vercel.app/](https://juntools.vercel.app/)) dengan `self.crossOriginIsolated === true` dan seluruh header keamanan aktif (lihat [`AGENTS.md`](AGENTS.md)).

---

## 📄 Lisensi

Proyek ini dirilis untuk keperluan portofolio dan utilitas terbuka di bawah ekosistem **`junspace.dev`**.

---

## 📄 Lisensi

© 2026 **Achmad Arjuna Nur Syahid** ([@juna-xyz](https://github.com/juna-xyz)). Dirilis dengan [GNU GPL v3.0 atau lebih baru](LICENSE).

Kode ini boleh dipakai, dipelajari, dan diubah. Versi yang dibagikan ulang wajib tetap terbuka dengan lisensi yang sama dan **wajib mempertahankan atribusi pembuat** di kode sumber maupun di footer aplikasi, sesuai [NOTICE.md](NOTICE.md). Komponen pihak ketiga memakai lisensinya masing-masing (`public/licenses/`).
