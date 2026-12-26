# JunTools

**18 alat gratis untuk PDF, foto, KTP, video, dan jaringan. Semuanya jalan di browser, di HP maupun laptop.**
File kamu tidak pernah di-upload, tidak perlu daftar, dan hasilnya tanpa watermark.

### 👉 [Buka JunTools](https://juntools.vercel.app/)

Bisa dipasang seperti aplikasi, dipakai offline, dan tersedia dalam bahasa Indonesia dan Inggris, mode gelap dan terang.

## Alat yang tersedia

### 📄 Dokumen (JunFiles)

| Alat | Kegunaan |
| :--- | :--- |
| [Image to PDF](https://juntools.vercel.app/jpg-to-pdf) | Gabungkan foto (JPG, PNG, WebP, HEIC) jadi satu PDF |
| [Foto Dokumen](https://juntools.vercel.app/doc-scanner) | Scan dokumen pakai kamera, diluruskan otomatis oleh AI |
| [Kompres PDF](https://juntools.vercel.app/compress-pdf) | Kecilkan PDF sampai ukuran tertentu, misalnya di bawah 300 KB |
| [Tanda Tangan PDF](https://juntools.vercel.app/sign-pdf) | Tanda tangan dengan jari, foto, atau ketik nama |
| [Watermark KTP & Dokumen](https://juntools.vercel.app/watermark-doc) | Beri tulisan "HANYA UNTUK VERIFIKASI" supaya tidak disalahgunakan |
| [Pas Foto & Cetak KTP](https://juntools.vercel.app/id-photo-sheet) | Susun pas foto 2×3, 3×4, 4×6 atau KTP di kertas A4/F4, ganti warna latar |
| [Merge PDF](https://juntools.vercel.app/merge-pdf) | Satukan beberapa PDF |
| [Split & Extract PDF](https://juntools.vercel.app/split-pdf) | Ambil halaman tertentu atau pecah semua halaman |
| [PDF to Image](https://juntools.vercel.app/pdf-to-image) | Ubah halaman PDF jadi JPG atau PNG |
| [ZIP Compressor](https://juntools.vercel.app/zip-compressor) | Kemas file dan folder jadi satu ZIP |

### 🖼️ Gambar & video (JunPicts / JunVids)

| Alat | Kegunaan |
| :--- | :--- |
| [Image Converter](https://juntools.vercel.app/image-converter) | Ubah HEIC, WebP, AVIF, BMP, GIF, PNG, dan JPG ke JPG, PNG, atau WebP |
| [Image Compressor](https://juntools.vercel.app/image-compressor) | Kecilkan banyak foto sekaligus, ada preset WhatsApp dan portal CPNS |
| [Video Compressor](https://juntools.vercel.app/video-compressor) | Kecilkan video, ada preset WhatsApp di bawah 16 MB |

### ✨ Perjelas foto & video (JunSR)

| Alat | Kegunaan |
| :--- | :--- |
| [Image Upscaler](https://juntools.vercel.app/sr-image) | Perbesar dan perjelas foto sampai 4× dengan AI |
| [Video Upscaler](https://juntools.vercel.app/sr-video) | Perbesar dan perjelas video pendek |

### 🌐 Jaringan (JunNet)

| Alat | Kegunaan |
| :--- | :--- |
| [Real Speedtest & DoH](https://juntools.vercel.app/net-speedtest) | Ukur kecepatan internet dan DNS |
| [Network Optimizer](https://juntools.vercel.app/net-optimizer) | Saran DNS dan Wi-Fi, plus skrip pengaturan yang bisa dikembalikan |
| [CIDR & Privacy Inspector](https://juntools.vercel.app/net-inspector) | Hitung subnet dan lihat data yang dibocorkan browser |

## Privasi

- PDF, foto, dan video diproses di perangkatmu sendiri. JunTools tidak punya server penyimpan file.
- Tidak ada iklan, pelacak, atau layanan pihak ketiga. Font dan model AI diambil dari situs JunTools sendiri.
- Hanya alat **jaringan** yang menghubungi server luar (Cloudflare dan penyedia DNS), dan baru jalan setelah kamu setuju.
- GPS dan data kamera ikut dibuang saat video dikompres.

Batasnya cuma kemampuan perangkatmu: file yang sangat besar butuh RAM lebih banyak. Mesin berat seperti AI dan
video diunduh saat pertama dipakai, lalu disimpan.

## Yang baru

### v3.1.2: lebih ringan dibuka

- **Halaman PDF sekitar 80–90% lebih ringan saat dibuka.** Kompres PDF turun dari 338 KB ke 33 KB, Tanda Tangan dari
  344 KB ke 41 KB. Mesin PDF baru diunduh saat kamu memilih file.
- **Alat AI mengunduh separuhnya di perangkat tanpa WebGPU**: mesinnya 14,8 MB, dulu 29,5 MB. Hasilnya sama.
- **Kunjungan pertama 18% lebih hemat kuota**: 1,09 MB, dulu 1,33 MB.
- **Lebih aman dan terbaru**: TypeScript 7.1, Node.js 24 untuk build, semua paket diperbarui ke rilis yang sudah
  berumur minimal 7 hari, dan satu paket yang tidak perlu (`@ffmpeg/util`) dihapus.
- README disederhanakan. Rilis sebelumnya pindah ke [CHANGELOG.md](CHANGELOG.md).

<sub>Ukuran halaman dan kunjungan pertama dihitung setelah kompresi Brotli. Ukuran halaman tidak termasuk kerangka
aplikasi (103 KB) yang dipakai bersama.</sub>

## Untuk pengembang

Butuh **Node.js 24**.

```bash
git clone https://github.com/juna-xyz/JunTools.git
cd JunTools
npm install
npm run dev
```

| Perintah | Fungsi |
| :--- | :--- |
| `npm run dev` | Server pengembangan |
| `npm run typecheck` | Periksa tipe TypeScript |
| `npm run lint` | Periksa gaya kode |
| `npm run build` | Build produksi ke `dist/` |
| `npm run preview` | Coba hasil build |

**Dibuat dengan** React 19, TypeScript, Vite 8, Tailwind CSS 4, FFmpeg.wasm, ONNX Runtime Web, pdf-lib, dan pdf.js.

| Folder | Isi |
| :--- | :--- |
| `src/tools/` | Satu folder per alat |
| `src/core/` | Logika bersama; daftar semua alat ada di `registry.ts` |
| `src/components/` | Komponen tampilan |
| `src/workers/` | Proses berat di luar thread utama |
| `public/models/` | Model AI |

Perubahan dikerjakan di branch `dev`, lalu masuk ke `main` lewat pull request dan terbit otomatis di Vercel.
Aturan lengkapnya di [AGENTS.md](AGENTS.md), detail teknisnya di [docs/ARSITEKTUR.md](docs/ARSITEKTUR.md).

## Lisensi

© 2026 **Achmad Arjuna Nur Syahid** ([@juna-xyz](https://github.com/juna-xyz)), [GNU GPL v3.0 atau lebih baru](LICENSE).

Kode ini boleh dipakai, dipelajari, dan diubah. Versi yang dibagikan ulang wajib tetap terbuka dengan lisensi yang sama dan
**wajib mencantumkan pembuatnya** di kode sumber dan di footer aplikasi, sesuai [NOTICE.md](NOTICE.md). Komponen pihak
ketiga memakai lisensinya masing-masing (`public/licenses/`).
