import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

export type ToolStatus = 'active' | 'coming-soon'
export type ToolCategory = 'PDF' | 'Gambar'
export type ToolPhase = 'Fase 1' | 'Fase 2'
export type ToolIconId =
  | 'file-image'
  | 'files'
  | 'scissors'
  | 'minimize'
  | 'images'
  | 'refresh-cw'

export interface ToolRegistryEntry {
  id: string
  name: string
  shortName: string
  route: string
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
 * Central Tool Registry for JunTools (`tools.junspace.dev`).
 *
 * All 5 active utilities are route-level code-split with `React.lazy`, while
 * heavy libraries (`pdf-lib`, `heic-to`, `fflate`) stay isolated in async chunks.
 */
export const TOOL_REGISTRY: readonly ToolRegistryEntry[] = [
  {
    id: 'jpg-to-pdf',
    name: 'Image to PDF',
    shortName: 'Image to PDF',
    route: '/jpg-to-pdf',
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
    id: 'image-converter',
    name: 'Image Converter',
    shortName: 'Image Converter',
    route: '/image-converter',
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
    id: 'merge-pdf',
    name: 'Merge PDF',
    shortName: 'Merge PDF',
    route: '/merge-pdf',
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
    id: 'image-compressor',
    name: 'Image Compressor',
    shortName: 'Image Compressor',
    route: '/image-compressor',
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
    id: 'pdf-to-images',
    name: 'PDF to Images',
    shortName: 'PDF to Images',
    route: '/pdf-to-images',
    category: 'PDF',
    status: 'coming-soon',
    phase: 'Fase 2',
    icon: 'images',
    tagline: 'Ekspor halaman PDF menjadi gambar JPG atau PNG resolusi tinggi.',
    description:
      'Render halaman presentasi atau catatan kuliah ke gambar siap pakai langsung dari browser.',
    highlights: ['DPI fleksibel', 'PNG / JPG', 'Unduh ZIP'],
    keywords: ['pdf', 'image', 'jpg', 'png', 'render'],
  },
] as const

export function getActiveTools(): readonly ToolRegistryEntry[] {
  return TOOL_REGISTRY.filter((tool) => tool.status === 'active' && Boolean(tool.component))
}

export function getToolByRoute(route: string): ToolRegistryEntry | undefined {
  return TOOL_REGISTRY.find((tool) => tool.route === route)
}
