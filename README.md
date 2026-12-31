<p align="center">
  <a href="https://juntools.vercel.app/"><img src="docs/assets/logo.svg" width="80" height="80" alt="Logo JunTools"></a>
</p>

<h1 align="center">JunTools</h1>

<p align="center">
  <strong>Urus PDF, foto, dan video, perbesar gambar dengan AI, atau cek koneksi internet.</strong><br>
  Gratis di browser HP dan laptop, tanpa login atau unggah file.
</p>

<p align="center">
  <strong><a href="https://juntools.vercel.app/">Buka JunTools ↗</a></strong> ·
  <a href="#daftar-tool">Daftar Tool</a> ·
  <a href="#privasi-dan-keamanan">Privasi &amp; Keamanan</a> ·
  <a href="#jalankan-lokal">Jalankan Lokal</a>
</p>

<p align="center">
  <a href="#yang-baru"><strong>v3.4.1</strong></a> · 20 tool · 5 kategori · File diproses 100% di perangkatmu
</p>

## Pratinjau

<table>
  <tr>
    <th width="63%">Desktop · Beranda dan Kompres PDF</th>
    <th width="37%">HP · Beranda</th>
  </tr>
  <tr>
    <td align="center">
      <a href="docs/assets/beranda-gelap.webp"><img src="docs/assets/beranda-gelap.webp" width="100%" alt="Beranda mode gelap dengan kolom pencarian, pintasan, dan enam alat populer"></a><br>
      <a href="docs/assets/kompres-pdf-terang.webp"><img src="docs/assets/kompres-pdf-terang.webp" width="100%" alt="Kompres PDF mode terang dengan target di bawah 300 KB dan hasil 278 KB dari file contoh 474 KB"></a>
    </td>
    <td align="center">
      <a href="docs/assets/beranda-hp.webp"><img src="docs/assets/beranda-hp.webp" width="100%" alt="Beranda mode gelap di HP dengan pintasan Lamaran Kerja, Kirim WA, Cetak KTP, dan Perjelas Foto"></a>
    </td>
  </tr>
</table>

**Mau kirim lamaran?** Gabungkan foto berkas di [Image to PDF](https://juntools.vercel.app/jpg-to-pdf), lalu pilih batas ukuran di [Kompres PDF](https://juntools.vercel.app/compress-pdf). Simpan juga file asli karena mode Target Ukuran bisa mengubah teks menjadi gambar.

## Kenapa JunTools?

- **File tetap di perangkatmu.** Olah KTP, tanda tangan, atau foto pribadi tanpa mengirimnya ke server.
- **Langsung pakai.** Tanpa akun, iklan, atau watermark tambahan pada hasil unduhan.
- **Bisa dipasang seperti aplikasi.** Setelah kunjungan pertama, fitur yang sudah tersimpan bisa dipakai offline. Unduh dulu mesin video atau model AI jika diperlukan.
- **Menyesuaikan kemampuan perangkat.** JunTools bisa memakai beberapa inti prosesor lewat WebAssembly dan mempercepat AI lewat WebGPU.
- **Nyaman di HP dan laptop.** Pilih tema gelap atau terang, bahasa Indonesia atau Inggris.

## Daftar Tool

### JunFiles · Dokumen dan arsip

| Tool | Kapan dipakai? |
| --- | --- |
| [Image to PDF](https://juntools.vercel.app/jpg-to-pdf) | Susun foto JPG, PNG, WebP, atau HEIC menjadi satu PDF. |
| [Foto Dokumen](https://juntools.vercel.app/doc-scanner) | Pindai kertas dengan kamera dan luruskan foto yang miring secara otomatis. |
| [Kompres PDF](https://juntools.vercel.app/compress-pdf) | Kecilkan PDF sesuai batas portal, misalnya 300 KB atau 1 MB. |
| [Tanda Tangan PDF](https://juntools.vercel.app/sign-pdf) | Tanda tangani formulir dengan jari, foto tanda tangan, atau ketikan. |
| [Watermark KTP & Dokumen](https://juntools.vercel.app/watermark-doc) | Tambahkan tujuan penggunaan, misalnya “Hanya untuk verifikasi beasiswa”. |
| [Pas Foto & Cetak KTP](https://juntools.vercel.app/id-photo-sheet) | Ganti latar pas foto dan susun foto 2×3, 3×4, 4×6 atau KTP di kertas A4/F4. |
| [Merge PDF](https://juntools.vercel.app/merge-pdf) | Satukan CV dan sertifikat yang sudah berbentuk PDF. |
| [Split & Extract PDF](https://juntools.vercel.app/split-pdf) | Ambil halaman tertentu atau pisahkan tiap halaman menjadi PDF sendiri. |
| [PDF to Image](https://juntools.vercel.app/pdf-to-image) | Ubah halaman PDF menjadi JPG atau PNG untuk dikirim lewat chat. |
| [ZIP Compressor](https://juntools.vercel.app/zip-compressor) | Kemas beberapa file dan folder menjadi satu arsip ZIP. |

### JunPicts / JunVids · Gambar dan video

| Tool | Kapan dipakai? |
| --- | --- |
| [Image Converter](https://juntools.vercel.app/image-converter) | Ubah foto HEIC dari iPhone atau gambar WebP dan AVIF ke JPG, PNG, atau WebP. |
| [Image Compressor](https://juntools.vercel.app/image-compressor) | Kecilkan banyak foto sekaligus untuk WhatsApp atau portal CPNS. |
| [Video Compressor](https://juntools.vercel.app/video-compressor) | Kecilkan video untuk dikirim lewat WhatsApp dengan target di bawah 16 MB. |

### JunSR · Perbesar foto dan video

| Tool | Kapan dipakai? |
| --- | --- |
| [Image Upscaler](https://juntools.vercel.app/sr-image) | Perbesar foto, ilustrasi, atau tangkapan layar hingga 4×. |
| [Video Upscaler](https://juntools.vercel.app/sr-video) | Tingkatkan resolusi video pendek yang terlihat buram. |

### JunNet · Jaringan dan privasi

Pengujian yang menghubungi server luar hanya berjalan **setelah kamu setuju**.

| Tool | Kapan dipakai? |
| --- | --- |
| [Real Speedtest & DoH](https://juntools.vercel.app/net-speedtest) | Ukur kecepatan unduh dan unggah, lalu bandingkan waktu respons penyedia DNS. |
| [Network Optimizer](https://juntools.vercel.app/net-optimizer) | Dapatkan saran Wi-Fi dan DNS beserta skrip untuk menerapkan atau membatalkan pengaturan. |
| [CIDR & Privacy Inspector](https://juntools.vercel.app/net-inspector) | Hitung rentang alamat IP dan cek informasi yang terlihat oleh situs dari browsermu. |

### JunSave · Audio dan unduhan

| Tool | Kapan dipakai? |
| --- | --- |
| [Video ke MP3](https://juntools.vercel.app/video-to-mp3) | Ambil suara dari video, voice note WhatsApp, atau rekaman iPhone, dan potong bagian yang kamu perlukan. |
| [Unduh YT / IG / TT / FB](https://juntools.vercel.app/media-downloader) | Buat perintah `yt-dlp` siap tempel untuk menyimpan video lewat laptop atau Termux di Android. |

Unduh YT / IG / TT / FB hanya menyusun perintah. Videonya diunduh oleh komputermu sendiri lewat [yt-dlp](https://github.com/yt-dlp/yt-dlp), program gratis yang perlu dipasang sekali. Pakai untuk arsip pribadi atau konten yang kamu punya izinnya.

## Privasi dan keamanan

JunTools memproses dokumen, gambar, dan video di browser. Saat mengompres video, JunTools juga membuang metadata seperti lokasi GPS dan model kamera. File besar tetap membutuhkan cukup RAM di perangkatmu.

Font dan model AI berasal dari situs JunTools sendiri. Tidak ada pelacak. Khusus pengukuran **JunNet**, browser perlu koneksi internet untuk menghubungi Cloudflare atau penyedia DNS yang diuji.

<details>
<summary><strong>Cara kerja isolasi browser, model AI, dan mesin video</strong></summary>

- **Isolasi browser.** [Konfigurasi Vercel](vercel.json) menetapkan COOP `same-origin` dan COEP `require-corp` agar `crossOriginIsolated` aktif dan worker bisa memakai `SharedArrayBuffer`. CSP membatasi sumber skrip, font, dan koneksi. `Permissions-Policy` membatasi akses kamera dan lokasi ke situs sendiri.
- **Font lokal.** Inter, JetBrains Mono, dan font tanda tangan disajikan dari [src/assets/fonts](src/assets/fonts) dengan [lisensi SIL OFL 1.1](src/assets/fonts/OFL.txt).
- **AI lokal.** Foto Dokumen memakai DocAligner untuk menemukan sudut kertas. JunSR punya tiga level, mulai dari pemrosesan tanpa model hingga ESPCN dan Real-ESRGAN. Browser memeriksa SHA-256 [model ONNX](public/models/NOTICE.txt) sebelum dipakai. ONNX Runtime Web beralih ke WASM jika WebGPU tidak tersedia.
- **Video.** [FFmpeg.wasm](src/core/ffmpeg-engine.ts) membaca file per bagian melalui `WORKERFS`. Mesin memakai beberapa thread jika didukung dan bisa beralih ke satu thread. Saat kamu pindah alat, JunTools melepas memori mesin video.
- **PWA.** Model AI dan mesin berat dimuat saat diperlukan, di luar cache instalasi awal. Pembaruan aplikasi menunggu persetujuan agar pekerjaan di tab aktif tetap aman.

Lihat [arsitektur dan keamanan](docs/ARSITEKTUR.md) untuk detail validasi file, pengelolaan memori, serta dukungan Safari dan Android.

</details>

## Yang baru

### v3.4.1 · Hasil unduhan selalu MP4 dan pesan yang lebih jelas

- **Hasil unduhan video selalu MP4.** Sebagian situs hanya menyediakan WebM, dan siaran TikTok LIVE tersimpan sebagai FLV. File seperti itu tidak selalu bisa diputar di HP, jadi sekarang diubah ke MP4 setelah diunduh dan prosesnya lebih lama. Video yang sudah MP4 tidak diproses ulang.
- **Pesan yang lebih jelas di Video ke MP3.** JunTools kini membedakan file yang rusak, file yang sudah dipindah atau dihapus, dan format yang tidak didukung.
- **Perbaikan kecil di Unduh YT / IG / TT / FB.** Petunjuk waktu ditulis MM:SS, menempel beberapa baris teks tidak lagi menghapus link yang sudah ada, dan tanda "Tersalin" selalu tampil dua detik penuh.
- Pembaca layar tidak lagi diarahkan ke Opsi Lanjutan yang masih tertutup.

<details>
<summary>Hasil uji kompresi dan riwayat rilis</summary>

- **v3.2.0** — Dibandingkan FFmpeg 5.1, preset *Jernih 1080p* selesai sekitar 1,7× lebih cepat pada 16 inti dan 1,2× pada 4 inti. Dengan preset WhatsApp di 4 inti, klip 90 detik selesai dalam 142 detik, sebelumnya 172 detik. Pengujian memakai klip 1080p di Chromium pada PC. Hasil di HP asli belum diukur.
- **v3.1.2** — Halaman PDF lebih ringan dan perangkat tanpa WebGPU mengunduh mesin AI yang lebih kecil.
- **v3.0.2** — Semua font di-host sendiri. Saat Safari tidak bisa membuat WebP, Foto Dokumen menyimpan hasil sebagai JPEG dengan ekstensi `.jpg` yang sesuai. Pengujian WebKit mencakup 19 rute di desktop dan HP dalam dua tema.
- **v3.0.1** — Pada FFmpeg 5.1, `withThreadBudget()` membatasi jumlah thread agar proses video tidak tersangkut di 0% pada perangkat dengan banyak inti.

[Riwayat rilis lengkap](CHANGELOG.md)

</details>

## Jalankan lokal

Gunakan **Node.js 24** dan npm.

```bash
git clone --branch dev https://github.com/juna-xyz/JunTools.git
cd JunTools
npm install
npm run dev
```

Buka alamat lokal yang ditampilkan Vite di terminal.

<details>
<summary><strong>Teknologi, struktur proyek, dan kontribusi</strong></summary>

Antarmuka memakai React 19, TypeScript, Vite 8, dan Tailwind CSS 4. Pemrosesan file memakai pdf-lib, PDF.js, FFmpeg.wasm, dan ONNX Runtime Web.

| Lokasi | Isi |
| --- | --- |
| [src/tools/](src/tools) | Halaman dan pengaturan tiap alat |
| [src/core/](src/core) | Logika bersama dan [daftar alat beserta rutenya](src/core/registry.ts) |
| [src/components/](src/components) | Komponen antarmuka bersama |
| [src/workers/](src/workers) | Pemrosesan berat di luar thread utama |
| [public/models/](public/models) | Model ONNX dan keterangan lisensi |
| [tests/](tests) | Tes logika, tes browser, dan [pemeriksaan manual](tests/manual/README.md) |

Kerjakan perubahan dan uji di `dev`. Perbarui [Yang baru](#yang-baru) saat mengubah kode. Sebelum commit, jalankan pemeriksaan berikut.

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

`npm run test:e2e` membuka hasil build di Chromium dan WebKit (mesin Safari). Unduh browsernya sekali saja dengan `npx playwright install chromium webkit`.

Untuk mencoba hasil build di `dist/`, jalankan `npm run preview`. Buka PR dari `dev` ke `main` setelah semua pemeriksaan lokal lulus. Tunggu CI hijau dan tangani temuan Claude Code Review sebelum merge. Pertahankan branch `dev`, lalu verifikasi deployment produksi di Vercel sesuai [panduan kontribusi](AGENTS.md).

</details>

## Komunitas dan lisensi

Ada kendala atau ide alat baru? Hubungi pengembang lewat [GitHub](https://github.com/juna-xyz/JunTools) · [Email](mailto:achmadarjunanursyahid@gmail.com) · [Instagram @overvoid_2](https://instagram.com/overvoid_2).

© 2026 **Achmad Arjuna Nur Syahid** ([@juna-xyz](https://github.com/juna-xyz)) · [GNU GPL v3.0 atau lebih baru](LICENSE).

Kamu boleh memakai, mempelajari, dan mengubah JunTools. Saat membagikan ulang, pertahankan lisensi yang sama, sediakan kode sumber, dan cantumkan pembuat di kode serta footer aplikasi sesuai [NOTICE.md](NOTICE.md). [Komponen pihak ketiga](public/licenses/THIRD-PARTY-NOTICES.txt) memiliki lisensi masing-masing.
