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

const SUITE_TRANSLATIONS_EN: Record<ToolSuiteId, SuiteTranslation> = {
  junfiles: {
    name: 'JunFiles',
    tagline: 'Documents & Archives',
    description:
      'Combine images to PDF, scan paper documents, merge, split, export PDF pages, and package files/folders into ZIP 100% locally.',
    privacyNote: '100% Local — zero file uploads',
  },
  junpicts: {
    name: 'JunPicts / JunVids',
    tagline: 'Images & Video',
    description: 'Convert HEIC/WebP/AVIF and compress images or videos directly in your browser.',
    privacyNote: '100% Local — in-device WASM & Canvas',
  },
  junsr: {
    name: 'JunSR',
    tagline: 'Super Resolution',
    description:
      'Upscale and clarify blurry images & videos with 3 real local engines: Fast DSP (0 KB) and on-demand ONNX AI models (ESPCN & Real-ESRGAN Deblur).',
    privacyNote: '100% Local — DSP, ONNX AI & FFmpeg WASM',
  },
  junnet: {
    name: 'JunNet',
    tagline: 'Network, DNS & Privacy',
    description:
      'Real speedtest & DoH latency benchmark, injection-safe OS optimizer script generator, CIDR calculator, and browser privacy inspector.',
    privacyNote: 'Zero Telemetry — opt-in public test endpoints',
  },
}

const TOOL_TRANSLATIONS_EN: Record<string, ToolTranslation> = {
  'jpg-to-pdf': {
    name: 'Image to PDF',
    shortName: 'Image to PDF',
    category: 'PDF',
    tagline: 'Combine JPG, PNG, WebP & HEIC (iPhone) photos into a clean PDF document.',
    description:
      'Drag-and-drop page ordering, 90° rotation, EXIF orientation auto-fix, A4/Letter/Fit sizing, and LMS-ready compression.',
    highlights: ['JPG/PNG/WebP/HEIC', 'EXIF Auto-Fix', 'LMS-Ready Presets'],
    keywords: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'pdf', 'converter', 'image'],
  },
  'doc-scanner': {
    name: 'Document Scanner',
    shortName: 'Doc Scanner',
    category: 'Document',
    tagline: 'Camera document scan or photo upload with Auto/Manual deskew and multi-page export.',
    description:
      'Real-time paper edge detection, auto-capture, draggable 4-corner perspective warp, filters (Magic/Grayscale/B&W), and export to PDF, JPG, PNG, WebP, or ZIP.',
    highlights: ['Auto / Manual Crop', 'Unlimited Pages', 'PDF / JPG / PNG / WebP / ZIP'],
    keywords: ['scan', 'scanner', 'document', 'camera', 'deskew', 'perspective', 'pdf', 'camscanner', 'photo'],
  },
  'merge-pdf': {
    name: 'Merge PDF',
    shortName: 'Merge PDF',
    category: 'PDF',
    tagline: 'Merge multiple PDF documents with drag-and-drop ordering and page counts.',
    description:
      'Reorder essays, attachments, or lecture slides and merge them into a single PDF directly inside your browser.',
    highlights: ['Drag & Drop', 'Page Counts', '100% Local'],
    keywords: ['merge', 'combine', 'pdf', 'join'],
  },
  'split-pdf': {
    name: 'Split & Extract PDF',
    shortName: 'Split PDF',
    category: 'PDF',
    tagline: 'Extract custom page ranges (1-3, 5, 8-10) or split every page into a ZIP archive.',
    description:
      'Real-time range validation to generate a new PDF or split every single page automatically into one ZIP download.',
    highlights: ['Custom Ranges', 'Split All (.zip)', 'Zero Upload'],
    keywords: ['split', 'extract', 'pdf', 'zip', 'pages'],
  },
  'pdf-to-image': {
    name: 'PDF to Image',
    shortName: 'PDF to Image',
    category: 'PDF',
    tagline: 'Render PDF pages to high-resolution JPG or PNG images up to 3x + ZIP.',
    description:
      'Choose all pages or specific ranges, adjust 1x/2x/3x scale, and download individually or all together in a ZIP archive.',
    highlights: ['1x / 2x / 3x', 'JPG & PNG', 'Download .zip'],
    keywords: ['pdf', 'image', 'jpg', 'png', 'render', 'export'],
  },
  'zip-compressor': {
    name: 'ZIP Compressor',
    shortName: 'ZIP Compressor',
    category: 'Archive',
    tagline: 'Package and compress any files or nested folders into a local ZIP archive.',
    description:
      'Supports multi-file and nested folder uploads, Smart DEFLATE presets, and automatic system file filtering (.DS_Store, ._*, Thumbs.db).',
    highlights: ['All Formats & Folders', 'Smart DEFLATE', 'Anti Zip-Slip'],
    keywords: ['zip', 'archive', 'compress', 'folder', 'documents', 'bundle'],
  },
  'image-converter': {
    name: 'Image Converter',
    shortName: 'Image Converter',
    category: 'Images',
    tagline: 'Convert HEIC, WebP, AVIF, BMP, GIF, PNG & JPG to JPG, PNG or WebP + ZIP.',
    description:
      'Includes iPhone HEIC/HEIF photo support, 50–100% quality control, auto resize, and batch download in one ZIP.',
    highlights: ['HEIC/WebP/AVIF', 'Quality & Resize', 'Download .zip'],
    keywords: ['heic', 'heif', 'webp', 'avif', 'bmp', 'gif', 'png', 'jpg', 'convert'],
  },
  'image-compressor': {
    name: 'Image Compressor',
    shortName: 'Image Compressor',
    category: 'Images',
    tagline: 'Batch compress JPG, PNG, WebP & HEIC with Balanced, LMS-Ready & Custom presets.',
    description:
      'Track per-file and total size savings metrics and export all compressed images in a single ZIP archive.',
    highlights: ['Batch Worker', 'LMS-Ready', 'Download .zip'],
    keywords: ['compress', 'jpg', 'png', 'webp', 'heic', 'shrink'],
  },
  'video-compressor': {
    name: 'Video Compressor',
    shortName: 'Video Compressor',
    category: 'Video',
    tagline: 'Compress MP4, MOV, WebM & MKV videos to lightweight MP4 via local FFmpeg WASM.',
    description:
      'Practical presets for Light (720p WA/LMS), Balanced (1080p), & Extra Small (480p) plus audio mute 100% locally.',
    highlights: ['FFmpeg WASM', '720p / 480p / 1080p', '100% Local'],
    keywords: ['video', 'compress', 'mp4', 'mov', 'webm', 'mkv', 'ffmpeg'],
  },
  'sr-image': {
    name: 'Image Upscaler',
    shortName: 'Image Upscaler',
    category: 'Super Resolution',
    tagline: 'Upscale & deblur images up to 4x via Fast DSP (L1) or on-demand ONNX AI (L2 & L3).',
    description:
      '3 local levels: L1 Fast DSP (0 KB), L2 Balanced AI (ESPCN 3x Neural SR), and L3 High-Detail AI + Deblur (tiled Real-ESRGAN Compact v3) with Cache API & Before/After slider.',
    highlights: ['L1 DSP / L2 & L3 AI', 'On-Demand ONNX', 'Before / After'],
    keywords: ['upscale', 'super resolution', 'ai', 'onnx', 'deblur', 'esrgan', 'espcn', 'junsr', '4k', 'image'],
  },
  'sr-video': {
    name: 'Video Upscaler',
    shortName: 'Video Upscaler',
    category: 'Super Resolution',
    tagline: 'Upscale videos up to 4K via FFmpeg DSP (L1) or frame-by-frame ONNX AI + Deblur (L2/L3).',
    description:
      'Multi-threaded FFmpeg WASM with 3 real local tiers: L1 Fast DSP, L2 Balanced AI (ESPCN 3x), and L3 High-Detail AI + Deblur (Real-ESRGAN v3) plus size/duration guardrails.',
    highlights: ['3 Real Levels', 'On-Demand AI + FFmpeg', 'Before / After'],
    keywords: ['video', 'upscale', 'super resolution', 'ai', 'onnx', 'ffmpeg', 'deblur', '4k', 'hd', 'junsr'],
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
    tagline: 'Optimal DNS, Wi-Fi channel & MTU presets + injection-safe OS script generator (.ps1/.sh).',
    description:
      'Combine device profile, environment, regional regulations, and DoH results to generate safe scripts for Windows, macOS, Linux, Android, and iOS.',
    highlights: ['Optimal Preset', 'Power User Tuner', 'Validated OS Scripts'],
    keywords: ['optimizer', 'dns', 'wifi', 'channel', 'mtu', 'powershell', 'nmcli', 'networksetup', 'junnet'],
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
  if (locale === 'id') return suite
  const en = SUITE_TRANSLATIONS_EN[suite.id]
  return en ? { ...suite, ...en } : suite
}

export function getLocalizedTool(
  tool: ToolRegistryEntry,
  locale: LocaleCode,
): ToolRegistryEntry & { categoryLabel: string } {
  if (locale === 'id') {
    return { ...tool, categoryLabel: tool.category }
  }
  const en = TOOL_TRANSLATIONS_EN[tool.id]
  if (!en) {
    return { ...tool, categoryLabel: tool.category }
  }
  return {
    ...tool,
    name: en.name,
    shortName: en.shortName,
    categoryLabel: en.category,
    tagline: en.tagline,
    description: en.description,
    highlights: en.highlights,
    keywords: [...new Set([...tool.keywords, ...en.keywords])],
  }
}
