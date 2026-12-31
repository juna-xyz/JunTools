import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

export type ToolStatus = 'active' | 'coming-soon'
export type ToolCategory = 'PDF' | 'Dokumen' | 'Gambar' | 'Video' | 'Super Resolution' | 'Arsip' | 'Jaringan' | 'Audio' | 'Unduhan'
export type ToolSuiteId = 'junfiles' | 'junpicts' | 'junsr' | 'junnet' | 'junsave'
export type ToolPhase = 'Fase 1' | 'Fase 2' | 'Fase 3' | 'Fase 4' | 'Fase 5' | 'Fase 6'
export type ToolIconId =
  | 'file-image'
  | 'scan-line'
  | 'files'
  | 'scissors'
  | 'minimize'
  | 'images'
  | 'refresh-cw'
  | 'video'
  | 'archive'
  | 'maximize-2'
  | 'film'
  | 'activity'
  | 'sliders'
  | 'network'
  | 'file-down'
  | 'signature'
  | 'stamp'
  | 'id-card'
  | 'music'
  | 'monitor-down'
  | 'layout-grid'

export interface ToolSuiteMeta {
  id: ToolSuiteId
  name: string
  tagline: string
  description: string
  privacyNote: string
}

export const TOOL_SUITES: readonly ToolSuiteMeta[] = [
  {
    id: 'junfiles',
    name: 'JunFiles',
    tagline: 'Dokumen & Arsip',
    description:
      'Susun gambar ke PDF, scan dokumen, kompres & tanda tangani PDF, watermark KTP, cetak pas foto, gabung/pisah/atur halaman PDF, dan ZIP — 100% lokal.',
    privacyNote: '100% Lokal — nol unggah file',
  },
  {
    id: 'junpicts',
    name: 'JunPicts / JunVids',
    tagline: 'Gambar & Video',
    description: 'Konversi HEIC/WebP/AVIF serta kompres gambar dan video langsung di browser.',
    privacyNote: '100% Lokal — WASM & Canvas di perangkat',
  },
  {
    id: 'junsr',
    name: 'JunSR',
    tagline: 'Super Resolution',
    description:
      'Perbesar & perjelas gambar maupun video blur lewat 3 level nyata: Fast DSP (0 KB) serta model ONNX AI on-demand (ESPCN & Real-ESRGAN Deblur).',
    privacyNote: '100% Lokal — DSP, ONNX AI & FFmpeg WASM',
  },
  {
    id: 'junnet',
    name: 'JunNet',
    tagline: 'Jaringan, DNS & Privasi',
    description:
      'Speedtest & benchmark DoH nyata, generator skrip optimasi OS anti-injeksi, kalkulator CIDR, serta inspektor privasi.',
    privacyNote: 'Zero Telemetry — endpoint uji publik opt-in',
  },
  {
    id: 'junsave',
    name: 'JunSave',
    tagline: 'Ekstrak Audio & Helper Unduh Media',
    description:
      'Ambil suara dari video atau voice note jadi MP3, dan buat perintah yt-dlp siap tempel untuk menyimpan video YouTube, Instagram, TikTok, dan Facebook lewat komputermu.',
    privacyNote: '100% Lokal — link & file tidak dikirim ke mana pun',
  },
] as const

export function getSuiteById(id: ToolSuiteId): ToolSuiteMeta {
  return TOOL_SUITES.find((suite) => suite.id === id) ?? TOOL_SUITES[0]
}

export interface ToolRegistryEntry {
  id: string
  name: string
  shortName: string
  route: string
  suite: ToolSuiteId
  category: ToolCategory
  status: ToolStatus
  phase: ToolPhase
  icon: ToolIconId
  tagline: string
  description: string
  highlights: readonly string[]
  keywords: readonly string[]
  component?: LazyExoticComponent<ComponentType>
}

/**
 * Central Tool Registry for JunTools v2 (`juna-xyz/JunTools`).
 *
 * All active utilities of the sub-suites (`JunFiles`, `JunPicts / JunVids`, `JunSR`, `JunNet`,
 * `JunSave`) are route-level code-split with `React.lazy`, keeping heavy runtimes (`pdf-lib`,
 * `pdfjs-dist`, `heic-to`, `fflate`, `@ffmpeg/ffmpeg`, `onnxruntime-web`, JunSR DSP worker)
 * and JunNet diagnostics strictly isolated in async chunks.
 */
export const TOOL_REGISTRY: readonly ToolRegistryEntry[] = [
  // ── JunFiles — Dokumen & Arsip (Image to PDF = #1, Doc Scanner = #2) ──────
  {
    id: 'jpg-to-pdf',
    name: 'Image to PDF',
    shortName: 'Image to PDF',
    route: '/jpg-to-pdf',
    suite: 'junfiles',
    category: 'PDF',
    status: 'active',
    phase: 'Fase 1',
    icon: 'file-image',
    tagline: 'Gabungkan gambar JPG, PNG, WebP, & HEIC (iPhone) menjadi satu PDF siap kirim.',
    description:
      'Atur urutan halaman dengan drag-and-drop, putar gambar, atur margin & ukuran kertas (A4, Letter, Fit), serta kompres untuk LMS.',
    highlights: ['JPG/PNG/WebP/HEIC', 'EXIF Auto-Fix', 'Preset LMS-Ready'],
    keywords: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'pdf', 'converter', 'foto', 'gambar', 'photo', 'image', 'foto ke pdf', 'gambar ke pdf', 'jpg ke pdf', 'images to pdf', 'lamaran', 'tugas'],
    component: lazy(() => import('../tools/jpg-to-pdf/JpgToPdfPage')),
  },
  {
    id: 'doc-scanner',
    name: 'Foto Dokumen',
    shortName: 'Foto Dokumen',
    route: '/doc-scanner',
    suite: 'junfiles',
    category: 'Dokumen',
    status: 'active',
    phase: 'Fase 5',
    icon: 'scan-line',
    tagline: 'Scan dokumen via kamera atau upload foto dengan mode Auto/Manual deskew & multi-halaman.',
    description:
      'Deteksi tepi kertas real-time, auto-capture, koreksi perspektif 4 sudut draggable, filter (Magic/Grayscale/B&W), serta ekspor ke PDF, JPG, PNG, WebP, dan ZIP.',
    highlights: ['Auto / Manual Crop', 'Unlimited Halaman', 'PDF / JPG / PNG / WebP / ZIP'],
    keywords: ['scan', 'scanner', 'foto dokumen', 'dokumen', 'kamera', 'camera', 'deskew', 'perspektif', 'camscanner', 'pdf', 'ktp', 'kartu', 'a4', 'f4', 'scan ktp'],
    component: lazy(() => import('../tools/doc-scanner/DocScannerPage')),
  },
  {
    id: 'compress-pdf',
    name: 'Kompres PDF',
    shortName: 'Kompres PDF',
    route: '/compress-pdf',
    suite: 'junfiles',
    category: 'PDF',
    status: 'active',
    phase: 'Fase 5',
    icon: 'file-down',
    tagline: 'Kecilkan PDF sampai pas batas upload (300 KB, 500 KB, 1 MB) atau rapikan tanpa mengubah teks.',
    description:
      'Dua mode: Teks Tetap Tajam (kompres foto di dalam PDF, teks tetap bisa dicari) dan Target Ukuran Ketat (pas di bawah batas upload), lengkap dengan tombol Batal & perbandingan sebelum/sesudah.',
    highlights: ['< 300 KB / 500 KB / 1 MB', 'Teks Tetap Tajam', '100% Lokal'],
    keywords: ['kompres', 'compress', 'pdf', 'perkecil', 'kecilkan', 'ukuran', 'kb', 'mb', 'upload', 'cpns', 'lamaran', 'shrink', 'reduce', 'ukuran file', 'file size', 'perkecil pdf', 'kecilkan pdf', 'pdf kecil'],
    component: lazy(() => import('../tools/compress-pdf/CompressPdfPage')),
  },
  {
    id: 'sign-pdf',
    name: 'Tanda Tangan PDF',
    shortName: 'Tanda Tangan PDF',
    route: '/sign-pdf',
    suite: 'junfiles',
    category: 'PDF',
    status: 'active',
    phase: 'Fase 5',
    icon: 'signature',
    tagline: 'Tanda tangani PDF langsung di HP: gambar, foto tanda tangan, atau ketik nama — tanpa upload.',
    description:
      'Gambar dengan jari/mouse, foto tanda tangan di kertas (latar dihapus otomatis), atau ketik nama. Geser & atur ukurannya di halaman, tambah tanggal, lalu simpan PDF.',
    highlights: ['Gambar / Foto / Ketik', 'Geser & Ubah Ukuran', 'Cap Tanggal'],
    keywords: ['tanda tangan', 'ttd', 'sign', 'signature', 'paraf', 'pdf', 'esign', 'tandatangan', 'teken'],
    component: lazy(() => import('../tools/sign-pdf/SignPdfPage')),
  },
  {
    id: 'watermark-doc',
    name: 'Watermark KTP & Dokumen',
    shortName: 'Watermark KTP',
    route: '/watermark-doc',
    suite: 'junfiles',
    category: 'Dokumen',
    status: 'active',
    phase: 'Fase 5',
    icon: 'stamp',
    tagline: 'Beri tulisan "HANYA UNTUK VERIFIKASI" di foto KTP atau PDF supaya tidak disalahgunakan.',
    description:
      'Preset sekali klik (Verifikasi, Lamaran Kerja, Salinan), pola diagonal atau tengah, atur transparansi, ukuran, warna & sudut dengan pratinjau instan — bisa dikunci permanen.',
    highlights: ['Foto & PDF', 'Preset Sekali Klik', 'Kunci Permanen'],
    keywords: ['watermark', 'ktp', 'kk', 'tanda air', 'verifikasi', 'salinan', 'lamaran', 'privasi', 'identitas', 'stamp'],
    component: lazy(() => import('../tools/watermark-doc/WatermarkDocPage')),
  },
  {
    id: 'id-photo-sheet',
    name: 'Pas Foto & Cetak KTP',
    shortName: 'Pas Foto & KTP',
    route: '/id-photo-sheet',
    suite: 'junfiles',
    category: 'Dokumen',
    status: 'active',
    phase: 'Fase 5',
    icon: 'id-card',
    tagline: 'Susun pas foto 2×3, 3×4, 4×6 atau KTP bolak-balik di A4/F4 siap cetak dengan ukuran asli.',
    description:
      'Crop rasio terkunci, ganti latar polos merah/biru/putih, isi kertas A4, F4, atau 4R otomatis dengan garis potong, plus KTP depan-belakang skala 1:1 300 DPI.',
    highlights: ['2×3 / 3×4 / 4×6', 'Latar Merah / Biru', 'KTP 1:1 A4/F4'],
    keywords: ['pas foto', 'pasfoto', 'foto', 'ktp', 'cetak', 'print', 'a4', 'f4', '4r', '3x4', '2x3', '4x6', 'latar merah', 'latar biru', 'background', 'id photo'],
    component: lazy(() => import('../tools/id-photo-sheet/IdPhotoSheetPage')),
  },
  {
    id: 'merge-pdf',
    name: 'Merge PDF',
    shortName: 'Merge PDF',
    route: '/merge-pdf',
    suite: 'junfiles',
    category: 'PDF',
    status: 'active',
    phase: 'Fase 1',
    icon: 'files',
    tagline: 'Satukan beberapa dokumen PDF dengan urutan drag-and-drop dan info jumlah halaman.',
    description:
      'Susun ulang dokumen makalah, lampiran, atau slide kuliah lalu gabungkan menjadi satu file PDF langsung di browser.',
    highlights: ['Drag & Drop', 'Info Halaman', '100% Lokal'],
    keywords: ['merge', 'gabung', 'pdf', 'combine', 'gabungkan', 'satukan', 'gabung pdf'],
    component: lazy(() => import('../tools/merge-pdf/MergePdfPage')),
  },
  {
    id: 'split-pdf',
    name: 'Split & Extract PDF',
    shortName: 'Split PDF',
    route: '/split-pdf',
    suite: 'junfiles',
    category: 'PDF',
    status: 'active',
    phase: 'Fase 1',
    icon: 'scissors',
    tagline: 'Ekstrak rentang halaman (1-3, 5, 8-10) atau pecah seluruh halaman ke arsip ZIP.',
    description:
      'Validasi rentang halaman real-time untuk menghasilkan PDF baru atau memisahkan tiap halaman otomatis dalam satu ZIP.',
    highlights: ['Rentang Kustom', 'Split All (.zip)', 'Zero Upload'],
    keywords: ['split', 'pisah', 'extract', 'pdf', 'zip', 'potong', 'pisahkan', 'ambil halaman'],
    component: lazy(() => import('../tools/split-pdf/SplitPdfPage')),
  },
  {
    id: 'organize-pdf',
    name: 'Atur Halaman PDF',
    shortName: 'Atur Halaman',
    route: '/organize-pdf',
    suite: 'junfiles',
    category: 'PDF',
    status: 'active',
    phase: 'Fase 6',
    icon: 'layout-grid',
    tagline: 'Urutkan, putar, dan hapus halaman PDF sambil melihat isinya, langsung di HP atau laptop.',
    description:
      'Geser gambar kecil tiap halaman untuk mengubah urutan, putar hasil scan yang miring, buang halaman yang tidak perlu, dan urungkan kalau salah. Halaman yang dihapus benar-benar hilang dari file hasil.',
    highlights: ['Geser untuk Urutkan', 'Putar & Hapus', 'Bisa Diurungkan'],
    keywords: ['atur', 'halaman', 'pdf', 'urutkan', 'urutan', 'putar', 'rotate', 'hapus halaman', 'susun ulang', 'reorder', 'organize', 'delete pages', 'pdf miring', 'pdf terbalik'],
    component: lazy(() => import('../tools/organize-pdf/OrganizePdfPage')),
  },
  {
    id: 'pdf-to-image',
    name: 'PDF to Image',
    shortName: 'PDF to Image',
    route: '/pdf-to-image',
    suite: 'junfiles',
    category: 'PDF',
    status: 'active',
    phase: 'Fase 2',
    icon: 'images',
    tagline: 'Render halaman PDF menjadi gambar JPG atau PNG resolusi tinggi hingga 3x + ZIP.',
    description:
      'Pilih semua halaman atau rentang tertentu, atur skala 1x/2x/3x, lalu unduh satuan atau sekaligus dalam satu arsip ZIP.',
    highlights: ['1x / 2x / 3x', 'JPG & PNG', 'Download .zip'],
    keywords: ['pdf', 'image', 'jpg', 'png', 'render', 'ekspor', 'pdf ke jpg', 'pdf ke gambar', 'gambar', 'foto'],
    component: lazy(() => import('../tools/pdf-to-image/PdfToImagePage')),
  },
  {
    id: 'zip-compressor',
    name: 'ZIP Compressor',
    shortName: 'ZIP Compressor',
    route: '/zip-compressor',
    suite: 'junfiles',
    category: 'Arsip',
    status: 'active',
    phase: 'Fase 3',
    icon: 'archive',
    tagline: 'Kemas & kompres segala jenis file maupun folder menjadi satu arsip ZIP lokal.',
    description:
      'Mendukung upload multi-file & folder bersarang, preset Smart DEFLATE, dan filter otomatis file sistem (.DS_Store, ._*, Thumbs.db).',
    highlights: ['Semua Format & Folder', 'Smart DEFLATE', 'Anti Zip-Slip'],
    keywords: ['zip', 'arsip', 'archive', 'compress', 'kompres', 'folder', 'dokumen', 'bundle'],
    component: lazy(() => import('../tools/zip-compressor/ZipCompressorPage')),
  },

  // ── JunPicts / JunVids — Gambar & Video ───────────────────────────────────
  {
    id: 'image-converter',
    name: 'Image Converter',
    shortName: 'Image Converter',
    route: '/image-converter',
    suite: 'junpicts',
    category: 'Gambar',
    status: 'active',
    phase: 'Fase 2',
    icon: 'refresh-cw',
    tagline: 'Konversi HEIC, WebP, AVIF, BMP, GIF, PNG, & JPG ke JPG, PNG, atau WebP + ZIP.',
    description:
      'Dukungan foto iPhone (HEIC/HEIF), kontrol kualitas 50–100%, resize otomatis, dan unduh batch dalam satu arsip ZIP.',
    highlights: ['HEIC/WebP/AVIF', 'Quality & Resize', 'Download .zip'],
    keywords: ['heic', 'heif', 'webp', 'avif', 'bmp', 'gif', 'png', 'jpg', 'convert', 'foto', 'gambar', 'photo', 'image', 'ubah format', 'resize', 'resize image', 'ubah ukuran', 'iphone', 'wa', 'whatsapp'],
    component: lazy(() => import('../tools/image-converter/ImageConverterPage')),
  },
  {
    id: 'image-compressor',
    name: 'Image Compressor',
    shortName: 'Image Compressor',
    route: '/image-compressor',
    suite: 'junpicts',
    category: 'Gambar',
    status: 'active',
    phase: 'Fase 2',
    icon: 'minimize',
    tagline: 'Kompresi batch JPG, PNG, WebP, & HEIC dengan preset Balanced, LMS-Ready, & Custom.',
    description:
      'Pantau persentase penghematan ukuran per file maupun total batch lalu unduh sekaligus sebagai arsip ZIP.',
    highlights: ['Batch Worker', 'LMS-Ready', 'Download .zip'],
    keywords: ['compress', 'kompres', 'jpg', 'png', 'webp', 'heic', 'foto', 'gambar', 'photo', 'image', 'kompres foto', 'perkecil foto', 'kecilkan foto', 'compress photo', 'ukuran file', 'file size', 'resize', 'kb', 'wa', 'whatsapp', 'kirim wa', 'cpns', 'hrd', 'lamaran', 'shrink'],
    component: lazy(() => import('../tools/image-compressor/ImageCompressorPage')),
  },
  {
    id: 'video-compressor',
    name: 'Video Compressor',
    shortName: 'Video Compressor',
    route: '/video-compressor',
    suite: 'junpicts',
    category: 'Video',
    status: 'active',
    phase: 'Fase 3',
    icon: 'video',
    tagline: 'Kompres video MP4, MOV, WebM, & MKV ke MP4 ringan via FFmpeg WebAssembly lokal.',
    description:
      'Preset praktis Ringan (720p WA/LMS), Seimbang (1080p), & Ekstra Kecil (480p) plus opsi mute audio 100% di browser.',
    highlights: ['FFmpeg WASM', '720p / 480p / 1080p', '100% Lokal'],
    keywords: ['video', 'compress', 'kompres', 'mp4', 'mov', 'webm', 'mkv', 'ffmpeg', 'wa', 'whatsapp', 'status wa', 'kirim wa', 'perkecil video', 'kecilkan video', 'ukuran file', 'file size', 'jernih', '720p', '1080p'],
    component: lazy(() => import('../tools/video-compressor/VideoCompressorPage')),
  },

  // ── JunSR — Super Resolution (3 Level DSP + ONNX AI On-Demand) ────────────
  {
    id: 'sr-image',
    name: 'Image Upscaler',
    shortName: 'Image Upscaler',
    route: '/sr-image',
    suite: 'junsr',
    category: 'Super Resolution',
    status: 'active',
    phase: 'Fase 5',
    icon: 'maximize-2',
    tagline: 'Perjelas gambar hingga 4x lewat Fast DSP (L1) atau model AI ONNX (L2 & L3 + Deblur).',
    description:
      '3 level lokal: L1 Fast DSP (0 KB), L2 Balanced AI (ESPCN 3x Neural SR), dan L3 High-Detail AI + Deblur (tiled Real-ESRGAN Compact v3) dengan Cache API & slider Before/After.',
    highlights: ['L1 DSP / L2 & L3 AI', 'On-Demand ONNX', 'Before / After'],
    keywords: ['upscale', 'super resolution', 'ai', 'onnx', 'deblur', 'esrgan', 'espcn', 'sr', 'junsr', '4k', 'gambar', 'foto', 'photo', 'image', 'jernih', 'perjelas', 'perbesar', 'hd', 'blur', 'buram', 'pecah', 'sharpen', 'enhance'],
    component: lazy(() => import('../tools/sr-image/ImageUpscalerPage')),
  },
  {
    id: 'sr-video',
    name: 'Video Upscaler',
    shortName: 'Video Upscaler',
    route: '/sr-video',
    suite: 'junsr',
    category: 'Super Resolution',
    status: 'active',
    phase: 'Fase 5',
    icon: 'film',
    tagline: 'Upscale video hingga 1440p lewat FFmpeg DSP (L1) atau AI frame-by-frame (L2 & L3 + Deblur).',
    description:
      'Multi-threaded FFmpeg WASM berpadu ONNX Runtime Web (WebGPU/WASM): L1 Fast DSP, L2 Balanced AI (ESPCN 3x), dan L3 High-Detail AI + Deblur (Real-ESRGAN v3) plus guardrail ukuran/durasi.',
    highlights: ['3 Level Nyata', 'On-Demand AI + FFmpeg', 'Before / After'],
    keywords: ['video', 'upscale', 'super resolution', 'ai', 'onnx', 'deblur', 'ffmpeg', '4k', 'hd', 'junsr', 'jernih', 'perjelas', 'buram', 'blur', 'enhance', 'sharpen'],
    component: lazy(() => import('../tools/sr-video/VideoUpscalerPage')),
  },

  // ── JunNet — Jaringan, DNS & Privasi ──────────────────────────────────────
  {
    id: 'net-speedtest',
    name: 'Real Speedtest & DoH',
    shortName: 'Speedtest & DoH',
    route: '/net-speedtest',
    suite: 'junnet',
    category: 'Jaringan',
    status: 'active',
    phase: 'Fase 4',
    icon: 'activity',
    tagline: 'Uji nyata ping, jitter, unduh/unggah (Avg/Max/Min) via Cloudflare Speed & benchmark 5 DoH.',
    description:
      'Pengukuran langsung tanpa angka palsu dengan jendela sampling lebih panjang, statistik Average/Max/Min, grafik throughput, serta benchmark DoH.',
    highlights: ['Avg / Max / Min', 'Cloudflare Speed', 'DoH Benchmark'],
    keywords: ['speedtest', 'ping', 'jitter', 'download', 'upload', 'doh', 'dns', 'latency', 'junnet'],
    component: lazy(() => import('../tools/net-speedtest/NetSpeedtestPage')),
  },
  {
    id: 'net-optimizer',
    name: 'Network Optimizer',
    shortName: 'Network Optimizer',
    route: '/net-optimizer',
    suite: 'junnet',
    category: 'Jaringan',
    status: 'active',
    phase: 'Fase 4',
    icon: 'sliders',
    tagline: 'Preset DNS, kanal Wi-Fi, & MTU optimal + generator skrip OS (.ps1/.sh) anti-injeksi.',
    description:
      'Gabungkan profil perangkat, lingkungan, regulasi region, & hasil DoH untuk menyusun skrip Windows, macOS, Linux, Android, dan iOS yang aman.',
    highlights: ['Preset Optimal', 'Power User Tuner', 'Skrip OS Tervalidasi'],
    keywords: ['optimizer', 'dns', 'wifi', 'channel', 'mtu', 'powershell', 'nmcli', 'networksetup', 'junnet'],
    component: lazy(() => import('../tools/net-optimizer/NetOptimizerPage')),
  },
  {
    id: 'net-inspector',
    name: 'CIDR & Privacy Inspector',
    shortName: 'CIDR & Privacy',
    route: '/net-inspector',
    suite: 'junnet',
    category: 'Jaringan',
    status: 'active',
    phase: 'Fase 4',
    icon: 'network',
    tagline: 'Kalkulator subnet/CIDR IPv4 real-time + inspeksi metadata koneksi, TLS, & WebRTC.',
    description:
      'Hitung network, broadcast, rentang host, wildcard, dan bit biner 32-bit serta audit jejak privasi yang diekspos browser Anda.',
    highlights: ['IPv4 CIDR + Biner', 'WebRTC mDNS Check', 'TLS & Client Info'],
    keywords: ['cidr', 'subnet', 'ipv4', 'netmask', 'wildcard', 'webrtc', 'privacy', 'tls', 'junnet'],
    component: lazy(() => import('../tools/net-inspector/NetInspectorPage')),
  },

  // ── JunSave — Ekstrak Audio & Helper Unduh Media ──────────────────────────
  {
    id: 'video-to-mp3',
    name: 'Video ke MP3',
    shortName: 'Video ke MP3',
    route: '/video-to-mp3',
    suite: 'junsave',
    category: 'Audio',
    status: 'active',
    phase: 'Fase 6',
    icon: 'music',
    tagline: 'Ambil suara dari video, voice note WA, atau rekaman iPhone jadi MP3 — tanpa upload.',
    description:
      'Pilih file, pilih kualitas, selesai. Bisa potong bagian tertentu untuk ringtone, atau simpan sebagai M4A, WAV, dan audio asli tanpa konversi ulang.',
    highlights: ['MP3 128 / 192 / 320', 'Potong Durasi', 'Voice Note WA'],
    keywords: ['mp3', 'mp4', 'm4a', 'ogg', 'opus', 'wav', 'aac', 'audio', 'suara', 'musik', 'lagu', 'video ke mp3', 'mp4 ke mp3', 'video to mp3', 'ekstrak audio', 'extract audio', 'convert', 'ubah format', 'voice note', 'vn', 'vn wa', 'wa', 'whatsapp', 'rekaman suara', 'voice memo', 'potong audio', 'potong lagu', 'trim', 'ringtone', 'nada dering', 'ffmpeg'],
    component: lazy(() => import('../tools/video-to-mp3/VideoToMp3Page')),
  },
  {
    id: 'media-downloader',
    name: 'Unduh YT / IG / TT / FB',
    shortName: 'Unduh YT / IG / TT / FB',
    route: '/media-downloader',
    suite: 'junsave',
    category: 'Unduhan',
    status: 'active',
    phase: 'Fase 6',
    icon: 'monitor-down',
    tagline: 'Tempel link, salin satu perintah, lalu video YouTube, IG, TikTok, atau FB tersimpan di komputermu.',
    description:
      'Membuat perintah yt-dlp satu baris untuk Windows, macOS, Linux, dan Termux: MP4 ramah WhatsApp & iPhone atau MP3, potong waktu, dan subtitle. Link diproses di browser dan dicek ketat.',
    highlights: ['MP4 / MP3', 'Sekali Salin', 'Windows / Mac / Termux'],
    keywords: ['download', 'downloader', 'unduh', 'unduh video', 'simpan video', 'save', 'youtube', 'yt', 'shorts', 'instagram', 'ig', 'reels', 'reel', 'story', 'tiktok', 'tt', 'facebook', 'fb', 'yt-dlp', 'ytdlp', 'mp4', 'mp3', 'video', 'musik', 'subtitle', 'termux', 'terminal', 'powershell'],
    component: lazy(() => import('../tools/media-downloader/MediaDownloaderPage')),
  },
] as const

export function getActiveTools(): readonly ToolRegistryEntry[] {
  return TOOL_REGISTRY.filter((tool) => tool.status === 'active' && Boolean(tool.component))
}

export function getToolsBySuite(suite: ToolSuiteId): readonly ToolRegistryEntry[] {
  return TOOL_REGISTRY.filter((tool) => tool.suite === suite)
}

export function getToolByRoute(route: string): ToolRegistryEntry | undefined {
  const path = route.length > 1 ? route.replace(/\/+$/, '') : route
  return TOOL_REGISTRY.find((tool) => tool.route === path)
}
