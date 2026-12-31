# Riwayat rilis JunTools

Rilis terbaru ada di [README](README.md#yang-baru). Halaman ini menyimpan rilis sebelumnya.

## `v3.6.0` — Atur halaman PDF sambil melihat isinya

- **Tool baru: Atur Halaman PDF.** Geser gambar kecil tiap halaman untuk mengubah urutan, putar hasil scan yang miring, dan buang halaman yang tidak perlu. Ada tombol panah kalau kamu tidak ingin menggeser, dan setiap perubahan bisa diurungkan.
- **Halaman yang dihapus benar-benar hilang** dari file hasil, bukan cuma disembunyikan. Isian formulir tetap terlihat tapi tidak bisa diubah lagi, dan bookmark tidak ikut. JunTools memberi tahu kalau PDF-mu memilikinya.

## `v3.5.0` — Lanjut ke tool lain tanpa memilih file lagi

- **Tombol "Lanjut ke".** Setelah hasil selesai, pilih langkah berikutnya, misalnya Foto Dokumen → Kompres PDF → Tanda Tangan PDF. Filenya langsung terbuka di sana, jadi tidak perlu diunduh dan dipilih ulang. Unduh hasil yang ingin kamu simpan sebelum menutup atau memuat ulang halaman.
- **Bagikan file ke JunTools di Android.** Pasang JunTools ke layar utama, lalu pilih JunTools dari menu Bagikan di WhatsApp, Galeri, atau Files. JunTools menampilkan tool yang cocok untuk foto, PDF, video, atau audio itu. Kalau aplikasinya sudah terpasang sebelum versi ini, menunya bisa baru muncul setelah beberapa hari; pasang ulang supaya langsung ada. iPhone belum mendukung fitur ini.

## `v3.4.1` — Hasil unduhan selalu MP4 dan pesan yang lebih jelas

- **Hasil unduhan video selalu MP4.** Sebagian situs hanya menyediakan WebM, dan siaran TikTok LIVE tersimpan sebagai FLV. File seperti itu tidak selalu bisa diputar di HP, jadi sekarang diubah ke MP4 setelah diunduh dan prosesnya lebih lama. Video yang sudah MP4 tidak diproses ulang.
- **Pesan yang lebih jelas di Video ke MP3.** JunTools kini membedakan file yang rusak, file yang sudah dipindah atau dihapus, dan format yang tidak didukung.
- **Perbaikan kecil di Unduh YT / IG / TT / FB.** Petunjuk waktu ditulis MM:SS, menempel beberapa baris teks tidak lagi menghapus link yang sudah ada, dan tanda "Tersalin" selalu tampil dua detik penuh.
- Pembaca layar tidak lagi diarahkan ke Opsi Lanjutan yang masih tertutup.

## `v3.4.0` — JunSave: ambil audio dan simpan video

- **Video ke MP3.** Pilih video, voice note WhatsApp, atau rekaman iPhone, lalu simpan suaranya sebagai MP3. Bisa juga dipotong untuk ringtone, atau disimpan sebagai M4A, WAV, dan audio asli. Filemu tidak diunggah.
- **Unduh YT / IG / TT / FB.** Tempel link, pilih MP4 atau MP3, lalu salin satu perintah ke terminal Windows, Mac, Linux, atau Termux. Videonya masuk ke folder Downloads. Link yang mencurigakan ditolak, jadi perintahnya aman ditempel.
- **Belum pernah pakai yt-dlp?** Cara pasangnya ada di halaman yang sama. Kalau kamu membuka dari HP, kirim linknya ke laptop dengan satu tombol.
- Teks contoh di kolom nama file kini lebih mudah dibaca.

## `v3.3.1` — Pindah versi lebih andal di koneksi lambat

- **Tombol muat ulang menunggu versi baru selesai diunduh.** Di koneksi lambat, tombol itu dulu bisa memuat ulang halaman sebelum versi baru siap, jadi kamu perlu menekannya dua kali. Sekarang JunTools menunggu sampai 45 detik lalu langsung pindah ke versi terbaru.

## `v3.3.0` — Perbaikan di iPhone dan nama file yang mengikuti filemu

- **Tool bisa dibuka lagi di iPhone.** Pengunjung lama bisa melihat pesan "Importing a module script failed" di semua tool. Sekarang JunTools pindah sendiri ke versi terbaru saat kamu membuka tool. Kalau pesan itu masih muncul di tab lama, muat ulang halaman sekali.
- **Nama hasil mengikuti nama filemu.** `foto-ktp.jpg` menjadi `foto-ktp.pdf`, dan `lamaran.pdf` menjadi `lamaran-kompres.pdf` atau `lamaran-ttd.pdf`. Tidak ada lagi awalan `juntools-`.
- **Nama yang kamu ketik tidak berubah** saat kamu mengganti pengaturan atau file. Tanggal dan jam otomatis tetap bisa dinyalakan atau dimatikan.

## `v3.2.1` — Peringatan untuk PDF Bertanda Tangan Digital

- Tanda Tangan PDF dan Watermark kini memberi tahu jika PDF sudah memuat **tanda tangan digital atau e-Meterai**, karena keabsahannya hilang di file hasil. Simpan file aslinya.

## `v3.2.0` — Kompres Video Lebih Cepat dan Hemat Memori

- JunTools baru mengunduh mesin **FFmpeg 9** (33 MB) saat kamu memilih video, dan file besar dibaca sedikit demi sedikit.
- Dalam pengujian di PC, penggunaan memori saat membuka halaman video turun dari **1,4 GB menjadi 0,15 GB**.

## `v3.1.2` — Lebih Ringan Dibuka

- **Halaman PDF sampai 90% lebih ringan saat dibuka.** Kompres PDF turun dari 338 KB ke 33 KB, Tanda Tangan dari
  344 KB ke 41 KB. Mesin PDF baru diunduh saat kamu memilih file.
- **Alat AI mengunduh separuhnya di perangkat tanpa WebGPU**: mesinnya 14,8 MB, dulu 29,5 MB. Hasilnya sama.
- **Kunjungan pertama 18% lebih hemat kuota**: 1,09 MB, dulu 1,33 MB.
- **Lebih aman dan terbaru**: TypeScript 7.1, Node.js 24 untuk build, semua paket diperbarui ke rilis yang sudah
  berumur minimal 7 hari, dan satu paket yang tidak perlu (`@ffmpeg/util`) dihapus.
- README disederhanakan. Rilis lama pindah ke halaman ini.

<sub>Ukuran halaman dan kunjungan pertama dihitung setelah kompresi Brotli. Ukuran halaman tidak termasuk kerangka
aplikasi (103 KB) yang dipakai bersama.</sub>

## `v3.1.1` — Pengunjung Lama Pindah Versi Otomatis

- Browser yang pernah membuka v3.0 tertahan di versi lama sampai semua tabnya ditutup. Kini pindah otomatis setelah satu kali muat ulang; rilis berikutnya tetap menunggu persetujuan lewat banner.

## `v3.1.0` — Audit Menyeluruh: Privasi, Keamanan & Keandalan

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

## `v3.0.2` — Font Di-host Sendiri (Tanpa Google Fonts) & Ekspor WebP Foto Dokumen Aman di Safari

- **Tanpa permintaan pihak ketiga**: Inter, JetBrains Mono, dan tiga font tanda tangan (Caveat, Dancing Script, Great Vibes) kini di-host sendiri sebagai subset WOFF2 latin/latin-ext (`src/assets/fonts`, SIL OFL 1.1). Google Fonts dihapus dari `index.html` dan dari CSP (`style-src`, `font-src`, `connect-src`). Font UI ikut *precache* PWA, jadi tampilan tetap utuh saat offline; font tanda tangan hanya dimuat saat Tanda Tangan PDF dipakai. Teks JetBrains Mono ketebalan 600 kini dirender asli dari *variable font*, bukan tebal tiruan browser.
- **Ekspor WebP di Foto Dokumen aman di Safari**: Safari tidak bisa meng-encode WebP dan diam-diam menghasilkan PNG berukuran besar berlabel `.webp`. Kini ekspor otomatis jatuh ke JPEG dengan ekstensi `.jpg` yang benar, baik per halaman maupun ZIP.
- Audit statis API rawan di Safari pada seluruh `src/` (*iterator helpers*, `Promise.withResolvers`, `AbortSignal.any`, canvas `filter`, dll.): tidak ada temuan lain; baseline tetap Safari 16.4+ (syarat Tailwind v4).
- Diverifikasi: 19 rute tanpa satu pun permintaan pihak ketiga dan tanpa pelanggaran CSP, `crossOriginIsolated` tetap `true`, FAQ privasi diperbarui.
- **Diuji juga di engine Safari (WebKit)**: WebKitGTK 2.54 *headless*, baik dengan `SharedArrayBuffer` aktif seperti Safari maupun tanpa SAB (jalur *fallback single-thread*). Sweep 19 rute × desktop/mobile × dark/light **76/76 bersih** di build lokal dan situs live. Delapan alur lolos tanpa error: Kompres PDF (target 300 KB → 242.876 B), Tanda Tangan (font tulisan tangan), Watermark, Pas Foto 3×4 latar merah, Image Compressor CPNS (296.262 B), Image to PDF Lamaran, Foto Dokumen, dan Video Compressor (FFmpeg multi-thread & single-thread).

## `v3.0.1` — Video Compressor & Video Upscaler Tidak Lagi Macet di 0%

- **Kompres video & SR Video kembali jalan di HP octa-core dan PC/laptop modern**: `@ffmpeg/core-mt` hanya menyiapkan 32 *thread* WebAssembly, sedangkan jumlah *thread* otomatis FFmpeg 5.1 (decoder, filter, dan x264) melampauinya di perangkat ≥ 8 core, sehingga proses berhenti di 0% tanpa pesan. Semua perintah FFmpeg kini lewat `withThreadBudget()` (`src/core/ffmpeg-engine.ts`): decoder & filter maks. 4 *thread*, encoder maks. 6 (±19 dari 32).
- **Preset `veryfast` tidak lagi crash** (*Status / Chat WA*, *Jernih 1080p*, mux AI Video Upscaler): *lookahead thread pool* x264 memicu `RuntimeError: function signature mismatch` di build WASM ini, jadi kini dikunci `lookahead-threads=1`.
- Diverifikasi di Chromium 16-core (desktop & mobile `390×844`): klip 1080p 10 detik selesai 2–11 detik di keempat preset, klip 30 detik 33,8 MB → 9,99 MB lewat preset WA (< 16 MB), Video Upscaler Level 1 & Level 2 AI menghasilkan MP4 valid, 0 error konsol.

## `v3.0` — JunFiles Harian: Kompres & Tanda Tangan PDF, Watermark KTP, Pas Foto & KTP Siap Cetak + Preset Sekali Klik & Beranda Baru
- **4 Tool Baru di `JunFiles` (14 → 18 tool aktif)**, semua lazy-loaded dengan Dark/Light, `ID`/`EN`, dan tap target `≥ 44×44px`:
  - **Kompres PDF (`/compress-pdf`)**: mode *Teks Tetap Tajam* dan *Target Ukuran Ketat* (`< 300 KB / 500 KB / 1 MB / 2 MB` atau custom), tombol Batal, perbandingan sebelum/sesudah, serta catatan jujur saat mode raster dipakai.
  - **Tanda Tangan PDF (`/sign-pdf`)**: gambar, foto tanda tangan di kertas, atau ketik nama; drag & resize di halaman; opsi cap tanggal. Helper bersama `src/core/pdf-stamp.ts`.
  - **Watermark KTP & Dokumen (`/watermark-doc`)**: foto & PDF multi-halaman, preset *Verifikasi / Lamaran Kerja / Salinan*, pola diagonal atau tengah, serta pratinjau instan.
  - **Pas Foto & Cetak KTP (`/id-photo-sheet`)**: crop `2×3 / 3×4 / 4×6 cm` di kertas A4 / F4 / 4R, mode KTP bolak-balik 1:1 (300 DPI), dan ganti latar polos Merah / Biru / Putih tanpa model AI.
- **Preset "Sekali Klik"** (tidak menghapus kontrol manual): *Image Compressor* & *Image Converter* (*Kirim WA*, *Email / Portal HRD*, *Portal CPNS / Kampus*) dengan **Batas ukuran per foto** manual; *Video Compressor* (*Status / Chat WA*, *Hemat Memori HP*, *Jernih 1080p*; label `Ringan` kini `Ringan (LMS / Chat)`); *Image to PDF* (*Lampiran Lamaran*, *Cetak Tajam A4*, *Cetak Tajam F4*) dengan ukuran halaman **F4 / Folio** baru; *Foto Dokumen* (*Scan KTP / Kartu*, *Dokumen A4*, *Dokumen F4 / Folio*).
- **Beranda Baru & Quick Access**: hero santai, pencarian instan, chip use-case, grid tool terpopuler di layar pertama, *Favorit* (pin, maks 6, `juntools.pinnedTools`) & *Terakhir Dipakai* (maks 6, `juntools.recentTools`), FAQ Privasi 4 poin, serta banner `InstallPwaBanner` (dismiss permanen).
- **Kesiapan Promosi**: canonical, Open Graph & Twitter Card, JSON-LD `WebApplication` statis di `index.html`, `public/og-image.png` (1200×630), `public/robots.txt`, dan `public/sitemap.xml` (19 URL).
- **Reliabilitas HP Spek Rendah**: `src/core/ort-guard.ts` dipakai bersama oleh `ai-doc-engine.ts` dan `ai-sr-engine.ts`. Software WebGPU ditolak, timeout sesi `10 detik` dan `session.run()` `15 detik`, latch `webgpuDisabled`, serta fallback otomatis ke `wasm-mt` / `wasm-st`. Model `.onnx` & `ort-wasm` tetap lazy-load.

## `v2.8` — Foto Dokumen Lebih Lurus, Lebih HD & Efek Lebih Bersih + Audit `vision.ts` / `image-sr-dsp.ts`
Diukur dengan harness objektif (halaman A4 sintetis diproyeksikan kamera pinhole nyata: miring, bayangan, blur, noise; 12 MP, 48 MP, frame 1080p, landscape, & fotokopi miring):
- **Halaman lebih lurus & rapi (`refineQuadHighRes`)**: sudut dokumen kini di-*refit* sub-piksel di resolusi tinggi: CV (grid 280 px) lewat `640 → 1600 px`, AI (sudah presisi ±0,1%) cukup pass halus `1600 px` ±0,3% agar tidak tertarik ke garis meja/sambungan di dekat kertas. Error sudut turun dari **2–5 px → 0,2 px**, kemiripan hasil ke halaman asli (NCC) naik hingga **0,36 → 0,84**, dan sisa miring `−0,35° → 0°`. Berlaku untuk unggah foto, shutter manual, maupun *auto-capture* (quad live yang tertinggal EMA ikut diperbaiki di frame penuh).
- **Deskew tanpa blur**: sudut miring sisa diestimasi pada *probe* 800 px (ambang tinta persentil-97, tidak terganggu logo/stempel hitam, langkah `0,05°`) lalu dipanggang langsung ke homografi — halaman kini di-resample **satu kali** (sebelumnya warp + rotasi bilinear terpisah). Fotokopi miring `1,5°` kini terkoreksi tepat `1,50°` (sebelumnya `1,35°`).
- **Lebih HD**: batas output naik ke **`3508 px` (A4 300 DPI) desktop / `2800 px` mobile** (sebelumnya `2400/1900`), interpolasi bicubic Catmull-Rom hingga **12 MP** (sebelumnya jatuh ke bilinear di atas 4,5 MP), *prefilter* anti-aliasing saat foto diperkecil ekstrem, stream kamera **4K** (sebelumnya 1080p ≈ 100 DPI), dan JPEG **0,92** (sebelumnya 0,86–0,88).
- **Efek filter lebih bersih**: *B&W Crisp* tidak lagi membuat blok/judul hitam pekat jadi "bolong" putih (isian abu sedang & kertas berbayang tetap memakai ambang adaptif); *Magic* memakai white-balance global + koreksi bayangan pada luma sehingga kotak warna pastel & stabilo tidak lagi belang putih, transisi warna kontinu (tanpa bintik di kertas berwarna); *Grayscale* menghapus bayangan lebih tuntas; estimasi iluminasi kertas memakai rata-rata area (kebal glare/hot pixel) tanpa ekstrapolasi di tepi halaman.
- **Robustness**: quad cekung/kolinear dari editor sudut kini ditolak dengan pesan jelas (sebelumnya halaman terlipat diam-diam), *non-max suppression* Hough benar di wrap `θ=0/π` (tepi vertikal), hash duplikat memakai downscale kualitas tinggi.
- **`JunSR` DSP (`image-sr-dsp.ts`)**: penajaman CAS & micro-detail kini diskalakan alpha pada buffer *premultiplied* (menghilangkan halo abu di tepi logo semi-transparan, deviasi warna 19 → 2 level), dan clamp anti-ringing hanya aktif saat upscale agar garis tipis tidak hilang saat downscale.

## `v2.7` — Hardening Keamanan & Perbaikan Bug untuk Pemakaian Harian
Audit menyeluruh branch `dev` dengan pendekatan *smallest complete change* (perbaikan di *shared code*, tanpa dependensi baru):
- **Anti Decompression-Bomb sebelum dekode (`src/core/bitmap-utils.ts`, `image-decoder.ts`)**: sebelumnya batas resolusi baru dicek *setelah* gambar didekode penuh, sehingga PNG beberapa KB berdimensi palsu `30.000×30.000` (≈3,6 GB RGBA) bisa membuat tab crash. Kini dimensi dibaca dari header PNG/JPEG (termasuk EXIF/ICC besar)/WebP (`VP8`/`VP8L`/`VP8X`)/GIF/BMP dan ditolak sebelum `createImageBitmap` maupun fallback `HTMLImageElement` — melindungi Image Converter/Compressor, Image to PDF, JunSR Image, dan Foto Dokumen sekaligus.
- **Verifikasi Integritas Model AI SHA-256 (`src/core/integrity.ts`)**: model `ESPCN 3×`, `Real-ESRGAN v3`, dan `DocAligner` kini dicocokkan dengan hash SHA-256 yang di-*pin* baik saat diunduh maupun saat dibaca dari Cache API. Cache yang korup/usang (mis. model diperbarui di URL yang sama) otomatis diunduh ulang, bukan membuat sesi ONNX gagal permanen.
- **Batas Format ZIP Aman (`zip-archive.worker.ts`)**: `fflate` menulis ZIP klasik tanpa Zip64, sehingga arsip > 4 GB atau > 65.535 file sebelumnya **korup diam-diam**. Kini ditolak di awal dengan pesan jelas untuk membagi arsip.
- **Batas Keras Ukuran Video Compressor**: input di atas `~2 GB` (desktop) / `512 MB` (mobile) kini ditolak dengan pesan jelas, bukan membuat FFmpeg.wasm kehabisan memori dan tab crash tanpa penjelasan.
- **Kamera Foto Dokumen Terputus Sistem**: jika izin kamera dicabut, kamera direbut aplikasi lain, atau perangkat dicabut, status kamera kini kembali *idle* dengan pesan jelas — sebelumnya UI tetap "aktif" dengan video beku dan loop deteksi terus memproses frame hitam.
- **Header HSTS (`vercel.json`)**: `Strict-Transport-Security: max-age=63072000; includeSubDomains` ditambahkan eksplisit ke seluruh rute.
- **Pembaruan Patch Dependensi**: `vite 8.4.4`, `react-router 8.5.5`, `fflate 0.8.4`, `@dnd-kit 0.5.4` (`npm audit --omit=dev`: 0 kerentanan runtime).

## `v2.6` — Foto Dokumen Hybrid AI ONNX + Ukuran Kertas Presisi & Auto-Timestamp di Seluruh Suite
- **Foto Dokumen Hybrid AI ONNX + CV Presisi (`/doc-scanner`)**:
  - **Model AI Deteksi Sudut Kertas (`DocAligner LCNet-100`, Apache-2.0)**: Dimuat *lazy on-demand* (~4,77 MB dari `/models/docaligner-lcnet100.onnx`, lengkap dengan `public/models/NOTICE.txt`, dicache di Cache API `juntools-doc-models-v1`, dieksekusi di GPU/CPU browser via `onnxruntime-web` WebGPU → WASM fallback) dengan *serialized queue* anti-tabrakan & tombol toggle/hapus cache AI.
  - **Multi-Strategy CV Upgrade**: Menambahkan *Border-Color Perceptual RGB Distance Segmentation* untuk membedakan kertas putih/berwarna pada latar meja terang/krem/kayu serta *Gradient-Guided 4-Line Hough Clustering* dan `snapAiQuadToEdges` sebagai pasangan AI maupun fallback offline.
  - **Auto-Snap Ukuran Kertas Standar & Dimensi PDF Fisik**: Mengenali dan mengunci proyeksi dalam toleransi `±8,5%` ke **A4 (`210×297 mm`)**, **F4 / Folio (`215×330 mm`)**, **Letter (`216×279 mm`)**, atau **Kartu ID / KTP (`85,6×54 mm`)** beserta pilihan preset manual (`Auto`, `A4`, `F4`, `Letter`, `KTP/ID`, `Bebas`), termasuk penerbitan dimensi PDF presisi di `export.ts`.
  - **Fine-Deskew Pasca-Warp (`±6°`)**: Pelurusan sisa kemiringan garis teks/ink secara otomatis berbasis proyeksi horizontal berlatar dinormalisasi tanpa memotong tepi halaman.
- **Auto-Timestamp Tanggal & Jam (`_YYYY-MM-DD_HH-mm` + `CompletedTimestampBadge`) di Seluruh 14 Utilitas**:
  - Menambahkan toggle persisten **`Auto Tanggal & Jam`** (`localStorage` `juntools.autoTimestamp`, default ON) langsung pada komponen `FilenameInput` (`src/core/filename.ts`), lengkap dengan logika anti-duplikasi & penjagaan batas aman **≤ 200 byte UTF-8**.
  - Menampilkan komponen ringkas `<CompletedTimestampBadge />` (`Selesai · <waktu lokal>` / `Completed · <local time>`) di seluruh 14 utilitas lintas `JunFiles`, `JunPicts / JunVids`, `JunSR`, dan `JunNet`.
- **Poles Kontras Light Mode**: Menambahkan warna status *disabled* bernada lembut pada tombol CTA utama di **Light Mode** (`src/index.css`) agar konsisten bebas silau.

## `v2.5` — Rename File Sebelum Unduh di Seluruh Suite, Upgrade Foto Dokumen Proyeksi/Anti-Duplikat & JunSR 3-Level Alami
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

## `v2.2` — Foto Dokumen AI & Shadow Removal, `JunSR` Seamless Tiled Detail & Kontras Tema Dark/Light
- **Upgrade Kualitas Scan Foto Dokumen (`/doc-scanner`)**: Menambahkan *contour smoothing* & *temporal anti-jitter* (`QuadStabilityTracker` dengan *outlier rejection*, *deadband*, & penyempurnaan tepi Sobel), penanganan *low-light* / latar rendah kontras dengan indikator viewfinder, *morphological illumination normalization / shadow removal*, preset **Magic Enhance** & **B&W Crisp** (Sauvola + *anti-speckle*), *perspective warp* 4×4 Catmull-Rom, dan optimasi kompresi export PDF/JPG/PNG/WebP/ZIP tetap tajam tanpa membengkakkan ukuran file.
- **Upgrade Detail `JunSR` (`/sr-image` & `/sr-video`)**: Menerapkan *seamless overlapping tiled inference* dengan *raised-cosine feathered blending* (bebas garis sambungan antar tile + hemat RAM mobile), *edge-aware micro-detail / Contrast-Adaptive Sharpen (CAS)* anti-halo, serta rantai filter video FFmpeg (`scale` Lanczos + `cas` + `unsharp` dengan *fallback* kompatibilitas) & bitrate H.264 adaptif — tetap 100% *lazy-loaded on-demand* di luar *main bundle* / *precache* PWA.
- **Kontras Kartu Dark/Light & Poles UI**: Pemisahan kontras kartu pada **Dark Mode** (`#151821` / `#14161D` di atas kanvas `#0A0A0C`) dan **Light Mode** kertas hangat (`#FCFBF8` di atas kanvas `#ECEAE3`), pintasan fokus pencarian `/` (`Escape` untuk bersih), `viewport-fit=cover`, pencegahan auto-zoom input `16px` di mobile (`< 640px`), serta pembersihan lint (`oxlint` 0 error / 0 warning).

## `v2.1` — AI Super Resolution (`ONNX`), Foto Dokumen (`/doc-scanner`), Tema Light/Dark & Dwibahasa `ID`/`EN`
- **Upgrade `JunSR` ke AI Super Resolution Nyata (`onnxruntime-web`)**: Menambahkan runtime AI client-side *on-demand* (`WebGPU` → `WASM SIMD/MT` fallback, model **`espcn-x3.onnx`** di L2 dan tiled **`realesr-general-x4v3.onnx`** + *deblur* di L3) untuk gambar (`/sr-image`) & video frame-by-frame (`/sr-video`), lengkap dengan persistent **Cache API**, guardrail durasi/ukuran video, & tombol kelola cache.
- **Tool Baru `JunFiles` #2 — Foto Dokumen (`/doc-scanner`)**: Pemindai dokumen kamera (`getUserMedia` + `Permissions-Policy: camera=(self)`), mode **Auto** (deteksi tepi real-time & *auto-capture* + *perspective warp/deskew*) & **Manual** (4 titik sudut *draggable*), multi-halaman tanpa batas, filter *Original / Magic / Grayscale / B&W*, **Web Share API**, & export **PDF / JPG / PNG / WebP / ZIP**.
- **UI/UX Global, Dwibahasa & Footer Komunitas**: Toggle tema **Dark / Light** minimalis di header (`localStorage`), toggle bahasa **`ID` / `EN`** untuk seluruh antarmuka, popover info **`CORS Terbatas`** di `/net-speedtest`, serta footer komunitas hangat dengan tautan GitHub, email, & Instagram.

## `v2.0` — JunSR 3-Level Super Resolution, Upgrade Speedtest & Migrasi ke Vercel
- **Reorganisasi `JunFiles`**: Memindahkan **Image to PDF** (`/jpg-to-pdf`) ke urutan **#1** di `JunFiles` (diikuti Merge PDF, Split PDF, PDF to Image, dan ZIP Compressor).
- **Sub-Suite Baru `JunSR` (Super Resolution 3-Level)**: Meluncurkan `/sr-image` dan `/sr-video` beserta pembanding interaktif Before/After Slider + Zoom 200%.
- **Upgrade `JunNet` Speedtest (`/net-speedtest`)**: Memperpanjang sampling uji (20 sampel ping, 14 detik/fase download & upload, irisan 250 ms) dan menampilkan **Average** sebagai angka hero utama bersama **Max** & **Min** di bawahnya.
- **Migrasi Vercel & Multi-Threaded FFmpeg**: Bermigrasi dari hosting statis GitHub Pages ke Vercel dengan `vercel.json` (`COOP: same-origin`, `COEP: require-corp`, HTTP-level CSP, SPA rewrites), mengaktifkan `@ffmpeg/core-mt` dengan fallback `@ffmpeg/core`, menyelaraskan Vite `base: '/'` & Workbox PWA, serta menghapus `public/404.html`.

## `v1.5` — Restrukturisasi Sub-Suite & Peluncuran Suite `JunNet`
- Mengelompokkan katalog ke **JunFiles**, **JunPicts / JunVids**, dan **JunNet** beserta generator skrip OS anti-command-injection dan CIDR/Privacy Inspector.

## `v1.2` — Universal ZIP Compressor & Optimasi macOS
- Menambahkan `/zip-compressor` (streaming `fflate`, proteksi anti-Zip-Slip, normalisasi NFD → NFC) dan adaptasi `⌘V` vs `Ctrl+V`.

## `v1.1` — Perbaikan Dekode iOS Safari & Reliabilitas Daily-Use
- 3-layer Safari-safe decoder (`heic-to/csp` → `safeCreateImageBitmap` → `<canvas>`), In-App Browser Guard, Screen Wake Lock, Error Boundary, & PWA.

## `v1.0` — Rilis Baseline 7 Tool Aktif & Hardening Keamanan
- Rilis awal dengan tema gelap *functional minimalism*, CSP ketat, validasi *magic bytes*, & sanitasi nama file.
