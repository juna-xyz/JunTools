# Arsitektur & keamanan JunTools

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
   - **FFmpeg** (`src/core/ffmpeg-engine.ts`) dimuat saat video dipilih dan dihentikan saat halaman ditinggalkan, karena core multi-thread langsung memesan memori 1 GB dan 64 worker. File input di-*mount* lewat `WORKERFS`, jadi dibaca per potongan dan tidak disalin ke memori. Bila memori itu ditolak perangkat, mesin otomatis memakai core single-thread.
   - Zeroing dimensi `<canvas>` / `OffscreenCanvas` pada jalur `finally`/error, `ImageBitmap.close()`, pelepasan sesi ORT saat dibatalkan, `cancelledJobIds` Set & `activeRunIdRef` anti-stale-race di Web Workers / FFmpeg WASM, pembersihan virtual FS FFmpeg, `cameraRequestIdRef` guard untuk `getUserMedia`, serta jeda aman **30 detik** sebelum `URL.revokeObjectURL` agar unduhan iOS Safari tidak terputus.
   - Seluruh 18 utilitas di-code-split via `React.lazy` di `src/core/registry.ts`; model AI (`/models/*.onnx`), runtime berat (ONNX Runtime, `@ffmpeg/*`, `heic-to`, pdf.js), dan endpoint lintas-origin `JunNet` dikecualikan dari *precache* utama PWA (`vite-plugin-pwa`).
5. **SEO & Kesiapan Promosi (`index.html`, `public/`)**:
   - `<link rel="canonical">` ke `https://juntools.vercel.app/`, meta Open Graph & Twitter Card (gambar `public/og-image.png` 1200×630), serta JSON-LD `WebApplication` statis di `index.html`. JSON-LD berupa blok data `application/ld+json` yang tidak dieksekusi, sehingga tidak perlu melonggarkan CSP.
   - Build menulis satu halaman HTML per utilitas (`vite.config.ts`) dengan judul, deskripsi, dan *canonical* sendiri, plus `404.html` (alamat tak dikenal membalas status 404 sungguhan) dan `sitemap.xml`, semuanya dari `src/core/registry.ts`.
   - Lisensi pihak ketiga: `public/licenses/THIRD-PARTY-NOTICES.txt` dan `licenses/npm-packages.md` (dibuat saat build).
6. **Reliabilitas HP Spek Rendah (`src/core/ort-guard.ts`)**: guard bersama kini dipakai `ai-doc-engine.ts` (Foto Dokumen) dan `ai-sr-engine.ts` (JunSR):
   - Adapter WebGPU software (SwiftShader / llvmpipe / WARP / fallback) ditolak, lalu langsung memakai WASM.
   - Timeout inisialisasi sesi WebGPU **10 detik** dan `session.run()` **15 detik**.
   - Latch `webgpuDisabled`: setelah WebGPU gagal, sesi berikutnya tidak mencobanya lagi.
   - Fallback otomatis di tengah proses ke WASM multi-thread (`wasm-mt`, saat `crossOriginIsolated`) atau single-thread (`wasm-st`); tile yang gagal diulang di WASM.
   - Tanpa adapter WebGPU yang layak, `src/core/ort-runtime.ts` mengunduh build khusus CPU (14,8 MB, bukan 29,5 MB).
   - Isolasi bundle tidak berubah: model `.onnx` & `ort-wasm` tetap *lazy-load*, tidak masuk precache `dist/sw.js`, dan tidak ada di `dist/assets/index-*.js`.

## Dukungan lintas platform

- **macOS (Safari, Chrome, Arc, Finder, Retina Display)**: Pintasan tempel adaptif **`⌘V`** vs **`Ctrl+V`**, font smoothing Retina & anti *overscroll* putih, normalisasi Unicode NFD → NFC, serta penyaringan otomatis file sistem `.DS_Store` dan `._*`.
- **iOS Safari & Android Chrome (Mobile-First)**: Akses kamera belakang default + ganti kamera di **Foto Dokumen**, 3-layer Safari-safe image decoder (`heic-to/csp` + fallback native `<img>` → `safeCreateImageBitmap` → `<canvas>`), In-App Browser Guard, jeda aman `30 detik` sebelum `URL.revokeObjectURL`, `Web Share API`, **Screen Wake Lock**, input `16px` anti-zoom di layar `< 640px`, tap target `≥ 44×44px`, & *Sticky Mobile Action Bar*.
- **PWA Offline-Ready**: `vite-plugin-pwa`. Versi baru diunduh di latar belakang lalu **menunggu persetujuan pengguna** lewat banner (`src/core/app-update.ts`), jadi tab yang sedang dipakai tidak pernah berganti versi atau kehilangan hasil. Endpoint lintas-origin Speedtest & DoH tidak pernah di-cache oleh Service Worker; aset AI (`/models/*.onnx` & ONNX Runtime) dimuat *on-demand* di luar precache utama agar instalasi awal tetap ultra-cepat.
