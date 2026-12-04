import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

export type ToolStatus = 'active' | 'coming-soon'
export type ToolCategory = 'PDF' | 'Gambar' | 'Video' | 'Super Resolution' | 'Arsip' | 'Jaringan'
export type ToolSuiteId = 'junfiles' | 'junpicts' | 'junsr' | 'junnet'
export type ToolPhase = 'Fase 1' | 'Fase 2' | 'Fase 3' | 'Fase 4' | 'Fase 5'
export type ToolIconId =
  | 'file-image'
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
      'Susun gambar ke PDF, gabungkan, pisahkan, ekspor halaman PDF, dan kemas file/folder ke ZIP 100% lokal.',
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
      'Perbesar resolusi gambar & video dengan 3 level pemrosesan piksel/WASM nyata (Lanczos-3, CAS, & multi-pass) di perangkat Anda.',
    privacyNote: '100% Lokal — DSP Worker & FFmpeg WASM',
  },
  {
    id: 'junnet',
    name: 'JunNet',
    tagline: 'Jaringan, DNS & Privasi',
    description:
      'Speedtest & benchmark DoH nyata, generator skrip optimasi OS anti-injeksi, kalkulator CIDR, serta inspektor privasi.',
    privacyNote: 'Zero Telemetry — koneksi langsung ke endpoint uji publik saat diizinkan',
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
 * All 13 active utilities across 4 sub-suites (`JunFiles`, `JunPicts / JunVids`, `JunSR`,
 * `JunNet`) are route-level code-split with `React.lazy`, keeping heavy runtimes (`pdf-lib`,
 * `pdfjs-dist`, `heic-to`, `fflate`, `@ffmpeg/ffmpeg`, JunSR DSP worker) and JunNet
 * diagnostics strictly isolated in async chunks.
 */
export const TOOL_REGISTRY: readonly ToolRegistryEntry[] = [
  // ── JunFiles — Dokumen & Arsip (Image to PDF = #1) ────────────────────────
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
    keywords: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'pdf', 'converter'],
    component: lazy(() => import('../tools/jpg-to-pdf/JpgToPdfPage')),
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
    keywords: ['merge', 'gabung', 'pdf', 'combine'],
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
    keywords: ['split', 'pisah', 'extract', 'pdf', 'zip'],
    component: lazy(() => import('../tools/split-pdf/SplitPdfPage')),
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
    keywords: ['pdf', 'image', 'jpg', 'png', 'render', 'ekspor'],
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
    keywords: ['heic', 'heif', 'webp', 'avif', 'bmp', 'gif', 'png', 'jpg', 'convert'],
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
    keywords: ['compress', 'kompres', 'jpg', 'png', 'webp', 'heic'],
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
    keywords: ['video', 'compress', 'kompres', 'mp4', 'mov', 'webm', 'mkv', 'ffmpeg'],
    component: lazy(() => import('../tools/video-compressor/VideoCompressorPage')),
  },

  // ── JunSR — Super Resolution (3 Level Pemrosesan Nyata) ───────────────────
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
    tagline: 'Tingkatkan resolusi gambar hingga 4x via Lanczos-3, Anti-Ringing, Bilateral Denoise, & CAS.',
    description:
      'Tiga level pemrosesan piksel nyata di Web Worker (Fast Crisp, Balanced Detail, High-Detail Ultra) lengkap dengan batas aman memori & slider Before/After.',
    highlights: ['3 Level Nyata', 'Lanczos-3 & CAS', 'Before / After'],
    keywords: ['upscale', 'super resolution', 'sr', 'junsr', 'lanczos', 'sharpen', 'hd', '4k', 'gambar'],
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
    tagline: 'Upscale video MP4/MOV/WebM/MKV hingga 4K dengan 3 level FFmpeg WASM (hqdn3d, Lanczos, CAS).',
    description:
      'Multi-threaded FFmpeg WebAssembly lokal dengan 3 level peningkatan detail progresif, batas aman RAM perangkat, tombol batal, dan komparasi Before/After.',
    highlights: ['3 Level FFmpeg', 'Lanczos + Detail', 'Multi-Thread WASM'],
    keywords: ['video', 'upscale', 'super resolution', 'sr', 'junsr', 'ffmpeg', '4k', 'hd', 'cas'],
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
] as const

export function getActiveTools(): readonly ToolRegistryEntry[] {
  return TOOL_REGISTRY.filter((tool) => tool.status === 'active' && Boolean(tool.component))
}

export function getToolsBySuite(suite: ToolSuiteId): readonly ToolRegistryEntry[] {
  return TOOL_REGISTRY.filter((tool) => tool.suite === suite)
}

export function getToolByRoute(route: string): ToolRegistryEntry | undefined {
  return TOOL_REGISTRY.find((tool) => tool.route === route)
}
