import type { LocaleCode } from './preferences'
import type { ToolRegistryEntry, ToolSuiteId, ToolSuiteMeta } from './registry'

interface SuiteTranslation {
  name: string
  tagline: string
  description: string
  privacyNote: string
}

interface ToolTranslation {
  name: string
  shortName: string
  category: string
  tagline: string
  description: string
  highlights: readonly string[]
  keywords: readonly string[]
}

const SUITE_TRANSLATIONS_ID: Record<ToolSuiteId, SuiteTranslation> = {
  junfiles: {
    name: 'JunFiles',
    tagline: 'Dokumen & Arsip',
    description:
      'Susun gambar ke PDF, scan dokumen proyeksi & deteksi duplikat, gabungkan, pisahkan, ekspor halaman PDF, & kemas ZIP dengan ubah nama file sebelum unduh 100% lokal.',
    privacyNote: '100% Lokal — nol unggah file',
  },
  junpicts: {
    name: 'JunPicts / JunVids',
    tagline: 'Gambar & Video',
    description:
      'Konversi HEIC/WebP/AVIF serta kompres gambar dan video via FFmpeg WASM lengkap dengan rename nama file output kustom langsung di browser.',
    privacyNote: '100% Lokal — WASM & Canvas di perangkat',
  },
  junsr: {
    name: 'JunSR',
    tagline: 'Super Resolution',
    description:
      'Perbesar & perjelas gambar maupun video lewat 3 level nyata: L1 Fast DSP (Catmull-Rom + CAS, 0 KB), L2 Balanced AI (ESPCN), & L3 Real-ESRGAN v3 detail alami anti-halo + rename output.',
    privacyNote: '100% Lokal — DSP, ONNX AI & FFmpeg WASM',
  },
  junnet: {
    name: 'JunNet',
    tagline: 'Jaringan, DNS & Privasi',
    description:
      'Speedtest & benchmark DoH nyata, generator skrip optimasi OS (.ps1/.sh/.mobileconfig) anti-injeksi dengan nama file kustom, kalkulator CIDR, serta inspektor privasi.',
    privacyNote: 'Zero Telemetry — endpoint uji publik opt-in',
  },
}

const SUITE_TRANSLATIONS_EN: Record<ToolSuiteId, SuiteTranslation> = {
  junfiles: {
    name: 'JunFiles',
    tagline: 'Documents & Archives',
    description:
      'Combine images to PDF, scan paper with projective deskew & duplicate alert, merge, split, export PDF pages, and bundle ZIP with custom filenames before download 100% locally.',
    privacyNote: '100% Local — zero file uploads',
  },
  junpicts: {
    name: 'JunPicts / JunVids',
    tagline: 'Images & Video',
    description:
      'Convert HEIC/WebP/AVIF and compress images or videos via FFmpeg WASM with custom output filename renaming directly in your browser.',
    privacyNote: '100% Local — in-device WASM & Canvas',
  },
  junsr: {
    name: 'JunSR',
    tagline: 'Super Resolution',
    description:
      'Upscale and clarify images & videos with 3 real local engines: L1 Fast DSP (Catmull-Rom + CAS, 0 KB), L2 Balanced AI (ESPCN), and L3 halo-free Real-ESRGAN v3 + custom filenames.',
    privacyNote: '100% Local — DSP, ONNX AI & FFmpeg WASM',
  },
  junnet: {
    name: 'JunNet',
    tagline: 'Network, DNS & Privacy',
    description:
      'Real speedtest & DoH latency benchmark, injection-safe OS optimizer scripts (.ps1/.sh/.mobileconfig) with custom filenames, CIDR calculator, and browser privacy inspector.',
    privacyNote: 'Zero Telemetry — opt-in public test endpoints',
  },
}

const TOOL_TRANSLATIONS_ID: Record<string, ToolTranslation> = {
  'jpg-to-pdf': {
    name: 'Image to PDF',
    shortName: 'Image to PDF',
    category: 'PDF',
    tagline: 'Gabungkan JPG, PNG, WebP, & HEIC (iPhone) jadi satu PDF dengan nama file kustom.',
    description:
      'Atur urutan halaman drag-and-drop, putar 90°, margin & ukuran kertas (A4, Letter, Fit), preset LMS, serta ubah nama PDF sebelum unduh.',
    highlights: ['JPG/PNG/WebP/HEIC', 'EXIF Auto-Fix', 'Rename + LMS-Ready'],
    keywords: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'pdf', 'converter', 'rename', 'nama file'],
  },
  'doc-scanner': {
    name: 'Foto Dokumen',
    shortName: 'Foto Dokumen',
    category: 'Dokumen',
    tagline: 'Scan dokumen AI Hybrid ONNX, auto-fit A4/F4/Letter/KTP, deskew halus, & anti-duplikat.',
    description:
      'Deteksi tepi AI DocAligner ONNX + CV presisi, snap otomatis ke rasio A4/F4/Letter/KTP, pelurusan garis teks ±6°, jeda ganti kertas 3,8 detik, peringatan duplikat >2×, hapus bayangan, serta ekspor PDF/Gambar/ZIP ber-timestamp.',
    highlights: ['AI ONNX + CV', 'Auto A4 / F4 / KTP', 'PDF / Gambar / ZIP'],
    keywords: [
      'scan',
      'scanner',
      'foto dokumen',
      'dokumen',
      'kamera',
      'camera',
      'deskew',
      'perspektif',
      'a4',
      'f4',
      'ktp',
      'onnx',
      'camscanner',
      'pdf',
      'duplikat',
      'rename',
      'nama file',
    ],
  },
  'merge-pdf': {
    name: 'Merge PDF',
    shortName: 'Merge PDF',
    category: 'PDF',
    tagline: 'Satukan beberapa PDF via drag-and-drop, info jumlah halaman, & nama output kustom.',
    description:
      'Susun ulang dokumen makalah, lampiran, atau slide kuliah, atur nama PDF terkunci sebelum unduh, lalu gabungkan langsung di browser.',
    highlights: ['Drag & Drop', 'Info Halaman', 'Rename Output'],
    keywords: ['merge', 'gabung', 'pdf', 'combine', 'rename', 'nama file'],
  },
  'split-pdf': {
    name: 'Split & Extract PDF',
    shortName: 'Split PDF',
    category: 'PDF',
    tagline: 'Ekstrak rentang halaman (1-3, 5) atau pecah semua halaman ke ZIP bernomor otomatis.',
    description:
      'Validasi rentang halaman real-time untuk menghasilkan PDF baru atau memisahkan tiap halaman ke satu arsip ZIP dengan nama file kustom.',
    highlights: ['Rentang Kustom', 'Split All (.zip)', 'Rename Terkunci'],
    keywords: ['split', 'pisah', 'extract', 'pdf', 'zip', 'rename', 'nama file'],
  },
  'pdf-to-image': {
    name: 'PDF to Image',
    shortName: 'PDF to Image',
    category: 'PDF',
    tagline: 'Render halaman PDF ke gambar JPG atau PNG hingga 3x dengan nama batch kustom + ZIP.',
    description:
      'Pilih semua halaman atau rentang tertentu, atur skala 1x/2x/3x, tentukan nama dasar output, lalu unduh satuan atau sekaligus dalam ZIP.',
    highlights: ['1x / 2x / 3x', 'JPG & PNG', 'Rename + .zip'],
    keywords: ['pdf', 'image', 'jpg', 'png', 'render', 'ekspor', 'rename', 'nama file'],
  },
  'zip-compressor': {
    name: 'ZIP Compressor',
    shortName: 'ZIP Compressor',
    category: 'Arsip',
    tagline: 'Kemas & kompres segala file atau folder bersarang ke arsip ZIP bernama kustom 100% lokal.',
    description:
      'Mendukung upload multi-file & folder bersarang, preset Smart DEFLATE, filter file sistem (.DS_Store, ._*), serta rename arsip sebelum unduh.',
    highlights: ['Semua Format & Folder', 'Smart DEFLATE', 'Anti Zip-Slip'],
    keywords: ['zip', 'arsip', 'archive', 'compress', 'kompres', 'folder', 'bundle', 'rename', 'nama file'],
  },
  'image-converter': {
    name: 'Image Converter',
    shortName: 'Image Converter',
    category: 'Gambar',
    tagline: 'Konversi HEIC, WebP, AVIF, BMP, GIF, PNG, & JPG dengan rename otomatis sebelum unduh.',
    description:
      'Dukungan foto iPhone (HEIC/HEIF), kontrol kualitas 50–100%, resize otomatis, rename file/batch kustom, dan unduh satuan atau ZIP.',
    highlights: ['HEIC/WebP/AVIF', 'Rename + Batch ZIP', 'Quality & Resize'],
    keywords: ['heic', 'heif', 'webp', 'avif', 'bmp', 'gif', 'png', 'jpg', 'convert', 'rename', 'nama file'],
  },
  'image-compressor': {
    name: 'Image Compressor',
    shortName: 'Image Compressor',
    category: 'Gambar',
    tagline: 'Kompresi batch JPG, PNG, WebP, & HEIC preset LMS-Ready dengan rename sebelum unduh.',
    description:
      'Pantau persentase penghematan ukuran per file maupun total batch, atur nama output satuan/ZIP kustom, dan ekspor langsung di browser.',
    highlights: ['Batch Worker', 'LMS-Ready', 'Rename + .zip'],
    keywords: ['compress', 'kompres', 'jpg', 'png', 'webp', 'heic', 'rename', 'nama file'],
  },
  'video-compressor': {
    name: 'Video Compressor',
    shortName: 'Video Compressor',
    category: 'Video',
    tagline: 'Kompres MP4, MOV, WebM, & MKV ke MP4 ringan via FFmpeg WASM + ubah nama file output.',
    description:
      'Preset Ringan (720p WA/LMS), Seimbang (1080p), & Ekstra Kecil (480p), opsi mute audio, serta rename MP4 terkunci sebelum unduh atau bagikan.',
    highlights: ['FFmpeg WASM', '720p / 480p / 1080p', 'Rename MP4'],
    keywords: ['video', 'compress', 'kompres', 'mp4', 'mov', 'webm', 'mkv', 'ffmpeg', 'rename', 'nama file'],
  },
  'sr-image': {
    name: 'Image Upscaler',
    shortName: 'Image Upscaler',
    category: 'Super Resolution',
    tagline: 'Upscale gambar hingga 4x: L1 Fast Catmull, L2 ESPCN AI, & L3 Real-ESRGAN v3 anti-halo.',
    description:
      '3 level berbeda: L1 Fast DSP (Catmull-Rom + CAS 0 KB), L2 Balanced AI (bilateral pre-denoise + ESPCN 3×), & L3 High-Detail AI (Real-ESRGAN v3 + detail frekuensi alami tanpa efek plastik/halo) + rename output.',
    highlights: ['3 Level Nyata', 'Detail Alami Anti-Halo', 'Rename + Slider'],
    keywords: ['upscale', 'super resolution', 'ai', 'onnx', 'deblur', 'esrgan', 'espcn', 'catmull', 'junsr', '4k', 'rename'],
  },
  'sr-video': {
    name: 'Video Upscaler',
    shortName: 'Video Upscaler',
    category: 'Super Resolution',
    tagline: 'Upscale video hingga 1440p/4K via FFmpeg DSP (L1) atau AI per-frame L2/L3 + rename MP4.',
    description:
      'Multi-threaded FFmpeg WASM + ONNX Runtime Web: L1 Fast DSP (Bicubic + CAS ultrafast), L2 Balanced AI (ESPCN 3×), & L3 Real-ESRGAN v3 (detail alami + shimmer smoothing) beserta rename MP4 sebelum unduh.',
    highlights: ['3 Level Nyata', 'AI + Temporal Smooth', 'Rename + Slider'],
    keywords: ['video', 'upscale', 'super resolution', 'ai', 'onnx', 'deblur', 'ffmpeg', '4k', 'junsr', 'rename'],
  },
  'net-speedtest': {
    name: 'Real Speedtest & DoH',
    shortName: 'Speedtest & DoH',
    category: 'Jaringan',
    tagline: 'Uji nyata ping, jitter, unduh/unggah (Avg/Max/Min) via Cloudflare Speed & benchmark 5 DoH.',
    description:
      'Pengukuran langsung tanpa angka palsu dengan jendela sampling lebih panjang, statistik Average/Max/Min, grafik throughput, serta benchmark DoH.',
    highlights: ['Avg / Max / Min', 'Cloudflare Speed', 'DoH Benchmark'],
    keywords: ['speedtest', 'ping', 'jitter', 'download', 'upload', 'doh', 'dns', 'latency', 'junnet'],
  },
  'net-optimizer': {
    name: 'Network Optimizer',
    shortName: 'Network Optimizer',
    category: 'Jaringan',
    tagline: 'Preset DNS, kanal Wi-Fi, & MTU + generator skrip OS (.ps1/.sh/.mobileconfig) bernama kustom.',
    description:
      'Gabungkan profil perangkat, lingkungan, regulasi region, & hasil DoH untuk menyusun skrip Windows, macOS, Linux, Android, dan iOS dengan nama file CLI-safe.',
    highlights: ['Preset Optimal', 'Rename CLI-Safe', 'Skrip OS Tervalidasi'],
    keywords: ['optimizer', 'dns', 'wifi', 'channel', 'mtu', 'powershell', 'nmcli', 'mobileconfig', 'junnet', 'rename'],
  },
  'net-inspector': {
    name: 'CIDR & Privacy Inspector',
    shortName: 'CIDR & Privacy',
    category: 'Jaringan',
    tagline: 'Kalkulator subnet/CIDR IPv4 real-time + inspeksi metadata koneksi, TLS, & WebRTC.',
    description:
      'Hitung network, broadcast, rentang host, wildcard, dan bit biner 32-bit serta audit jejak privasi yang diekspos browser Anda.',
    highlights: ['IPv4 CIDR + Biner', 'WebRTC mDNS Check', 'TLS & Client Info'],
    keywords: ['cidr', 'subnet', 'ipv4', 'netmask', 'wildcard', 'webrtc', 'privacy', 'tls', 'junnet'],
  },
}

const TOOL_TRANSLATIONS_EN: Record<string, ToolTranslation> = {
  'jpg-to-pdf': {
    name: 'Image to PDF',
    shortName: 'Image to PDF',
    category: 'PDF',
    tagline: 'Combine JPG, PNG, WebP & HEIC (iPhone) photos into a custom-named PDF document.',
    description:
      'Drag-and-drop page ordering, 90° rotation, EXIF orientation auto-fix, A4/Letter/Fit sizing, LMS-ready compression, and custom PDF filename before download.',
    highlights: ['JPG/PNG/WebP/HEIC', 'EXIF Auto-Fix', 'Rename + LMS-Ready'],
    keywords: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'pdf', 'converter', 'image', 'rename', 'filename'],
  },
  'doc-scanner': {
    name: 'Document Scanner',
    shortName: 'Doc Scanner',
    category: 'Document',
    tagline: 'Hybrid ONNX AI doc scan, auto A4/F4/Letter/ID fit, fine-deskew & duplicate guard.',
    description:
      'DocAligner ONNX AI + precision CV edge detection, auto-snap to A4/F4/Letter/ID Card aspect ratios, ±6° text-line fine deskew, 3.8s cooldown, >2× duplicate warning, shadow removal, and timestamped PDF/Image/ZIP export.',
    highlights: ['ONNX AI + CV', 'Auto A4 / F4 / ID', 'PDF / Image / ZIP'],
    keywords: [
      'scan',
      'scanner',
      'document',
      'camera',
      'deskew',
      'perspective',
      'a4',
      'f4',
      'id-card',
      'onnx',
      'pdf',
      'camscanner',
      'photo',
      'duplicate',
      'rename',
      'filename',
    ],
  },
  'merge-pdf': {
    name: 'Merge PDF',
    shortName: 'Merge PDF',
    category: 'PDF',
    tagline: 'Merge multiple PDFs with drag-and-drop order, page counts & custom output filename.',
    description:
      'Reorder essays, attachments, or lecture slides, set a locked-extension PDF filename before download, and merge them directly in your browser.',
    highlights: ['Drag & Drop', 'Page Counts', 'Custom Filename'],
    keywords: ['merge', 'combine', 'pdf', 'join', 'rename', 'filename'],
  },
  'split-pdf': {
    name: 'Split & Extract PDF',
    shortName: 'Split PDF',
    category: 'PDF',
    tagline: 'Extract page ranges (1-3, 5) or split every page into an auto-numbered ZIP archive.',
    description:
      'Real-time range validation to generate a custom-named PDF or split every page automatically into one auto-numbered ZIP download.',
    highlights: ['Custom Ranges', 'Split All (.zip)', 'Custom Filename'],
    keywords: ['split', 'extract', 'pdf', 'zip', 'pages', 'rename', 'filename'],
  },
  'pdf-to-image': {
    name: 'PDF to Image',
    shortName: 'PDF to Image',
    category: 'PDF',
    tagline: 'Render PDF pages to JPG or PNG up to 3x with custom batch naming + ZIP.',
    description:
      'Choose all pages or specific ranges, adjust 1x/2x/3x scale, customize the output basename, and download individually or together in one ZIP archive.',
    highlights: ['1x / 2x / 3x', 'JPG & PNG', 'Rename + .zip'],
    keywords: ['pdf', 'image', 'jpg', 'png', 'render', 'export', 'rename', 'filename'],
  },
  'zip-compressor': {
    name: 'ZIP Compressor',
    shortName: 'ZIP Compressor',
    category: 'Archive',
    tagline: 'Package & compress any files or nested folders into a custom-named local ZIP archive.',
    description:
      'Supports multi-file and nested folder uploads, Smart DEFLATE presets, system file filtering (.DS_Store, ._*, Thumbs.db), and custom archive renaming.',
    highlights: ['All Formats & Folders', 'Smart DEFLATE', 'Anti Zip-Slip'],
    keywords: ['zip', 'archive', 'compress', 'folder', 'documents', 'bundle', 'rename', 'filename'],
  },
  'image-converter': {
    name: 'Image Converter',
    shortName: 'Image Converter',
    category: 'Images',
    tagline: 'Convert HEIC, WebP, AVIF, BMP, GIF, PNG & JPG with custom output naming + ZIP.',
    description:
      'Includes iPhone HEIC/HEIF photo support, 50–100% quality control, auto resize, custom single or batch filenames, and ZIP download.',
    highlights: ['HEIC/WebP/AVIF', 'Rename + Batch ZIP', 'Quality & Resize'],
    keywords: ['heic', 'heif', 'webp', 'avif', 'bmp', 'gif', 'png', 'jpg', 'convert', 'rename', 'filename'],
  },
  'image-compressor': {
    name: 'Image Compressor',
    shortName: 'Image Compressor',
    category: 'Images',
    tagline: 'Batch compress JPG, PNG, WebP & HEIC with LMS presets + custom naming & ZIP.',
    description:
      'Track per-file and total size savings metrics, customize single or batch ZIP filenames, and export all compressed images directly in browser.',
    highlights: ['Batch Worker', 'LMS-Ready', 'Rename + .zip'],
    keywords: ['compress', 'jpg', 'png', 'webp', 'heic', 'shrink', 'rename', 'filename'],
  },
  'video-compressor': {
    name: 'Video Compressor',
    shortName: 'Video Compressor',
    category: 'Video',
    tagline: 'Compress MP4, MOV, WebM & MKV via local FFmpeg WASM with custom MP4 filename.',
    description:
      'Practical presets for Light (720p Chat/LMS), Balanced (1080p), & Extra Small (480p), audio mute, plus custom MP4 renaming before download or share.',
    highlights: ['FFmpeg WASM', '720p / 480p / 1080p', 'Custom Filename'],
    keywords: ['video', 'compress', 'mp4', 'mov', 'webm', 'mkv', 'ffmpeg', 'rename', 'filename'],
  },
  'sr-image': {
    name: 'Image Upscaler',
    shortName: 'Image Upscaler',
    category: 'Super Resolution',
    tagline: 'Upscale images up to 4x: L1 Fast Catmull, L2 ESPCN AI & L3 halo-free Real-ESRGAN v3.',
    description:
      '3 distinct local levels: L1 Fast DSP (Catmull-Rom + CAS, 0 KB), L2 Balanced AI (bilateral pre-denoise + ESPCN 3x), and L3 High-Detail AI (Real-ESRGAN v3 + natural frequency-separated detail with zero plastic/halo) + custom filename.',
    highlights: ['3 Real Levels', 'Halo-Free Detail', 'Rename + Slider'],
    keywords: ['upscale', 'super resolution', 'ai', 'onnx', 'deblur', 'esrgan', 'espcn', 'catmull', 'junsr', '4k', 'rename'],
  },
  'sr-video': {
    name: 'Video Upscaler',
    shortName: 'Video Upscaler',
    category: 'Super Resolution',
    tagline: 'Upscale videos up to 1440p/4K via FFmpeg DSP (L1) or AI per-frame (L2/L3) + rename MP4.',
    description:
      'Multi-threaded FFmpeg WASM + ONNX Runtime Web: L1 Fast DSP (Bicubic + CAS ultrafast), L2 Balanced AI (ESPCN 3x), and L3 Real-ESRGAN v3 (natural detail + temporal shimmer smoothing) with custom MP4 naming.',
    highlights: ['3 Real Levels', 'AI + Temporal Smooth', 'Rename + Slider'],
    keywords: ['video', 'upscale', 'super resolution', 'ai', 'onnx', 'ffmpeg', 'deblur', '4k', 'hd', 'junsr', 'rename'],
  },
  'net-speedtest': {
    name: 'Real Speedtest & DoH',
    shortName: 'Speedtest & DoH',
    category: 'Network',
    tagline: 'Measure real ping, jitter, download/upload (Avg/Max/Min) via Cloudflare Speed & DoH latency.',
    description:
      'Honest client-side measurements with extended sampling windows, Average/Max/Min stats, real-time throughput chart, and DoH latency benchmark.',
    highlights: ['Avg / Max / Min', 'Cloudflare Speed', 'DoH Benchmark'],
    keywords: ['speedtest', 'ping', 'jitter', 'download', 'upload', 'doh', 'dns', 'latency', 'junnet'],
  },
  'net-optimizer': {
    name: 'Network Optimizer',
    shortName: 'Network Optimizer',
    category: 'Network',
    tagline: 'Optimal DNS, Wi-Fi & MTU presets + injection-safe OS scripts with custom filenames.',
    description:
      'Combine device profile, environment, regional regulations, and DoH results to generate safe scripts (.ps1/.sh/.mobileconfig) with CLI-safe custom filenames.',
    highlights: ['Optimal Preset', 'CLI-Safe Naming', 'Validated OS Scripts'],
    keywords: ['optimizer', 'dns', 'wifi', 'channel', 'mtu', 'powershell', 'nmcli', 'networksetup', 'mobileconfig', 'junnet', 'rename'],
  },
  'net-inspector': {
    name: 'CIDR & Privacy Inspector',
    shortName: 'CIDR & Privacy',
    category: 'Network',
    tagline: 'Real-time IPv4 subnet/CIDR calculator + browser connection, TLS & WebRTC privacy check.',
    description:
      'Compute network, broadcast, host ranges, wildcard masks, and 32-bit binary layout while auditing browser-exposed network metadata.',
    highlights: ['IPv4 CIDR + Binary', 'WebRTC mDNS Check', 'TLS & Client Info'],
    keywords: ['cidr', 'subnet', 'ipv4', 'netmask', 'wildcard', 'webrtc', 'privacy', 'tls', 'junnet'],
  },
}

export function getLocalizedSuite(suite: ToolSuiteMeta, locale: LocaleCode): ToolSuiteMeta {
  const translation = locale === 'en' ? SUITE_TRANSLATIONS_EN[suite.id] : SUITE_TRANSLATIONS_ID[suite.id]
  return translation ? { ...suite, ...translation } : suite
}

export function getLocalizedTool(
  tool: ToolRegistryEntry,
  locale: LocaleCode,
): ToolRegistryEntry & { categoryLabel: string } {
  const translation = locale === 'en' ? TOOL_TRANSLATIONS_EN[tool.id] : TOOL_TRANSLATIONS_ID[tool.id]
  if (!translation) {
    return { ...tool, categoryLabel: tool.category }
  }
  return {
    ...tool,
    name: translation.name,
    shortName: translation.shortName,
    categoryLabel: translation.category,
    tagline: translation.tagline,
    description: translation.description,
    highlights: translation.highlights,
    keywords: [...new Set([...tool.keywords, ...translation.keywords])],
  }
}
