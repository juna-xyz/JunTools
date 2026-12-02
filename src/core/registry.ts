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
 * Adding a Phase 2–3 tool requires only registering a new entry here with
 * `status: 'active'` and a `React.lazy` component — routing and the landing
 * catalog update automatically without refactoring App or LandingPage.
 */
export const TOOL_REGISTRY: readonly ToolRegistryEntry[] = [
  {
    id: 'jpg-to-pdf',
    name: 'JPG/PNG to PDF Converter',
    shortName: 'JPG/PNG to PDF',
    route: '/jpg-to-pdf',
    category: 'PDF',
    status: 'active',
    phase: 'Fase 1',
    icon: 'file-image',
    tagline: 'Gabungkan banyak gambar JPG & PNG menjadi satu dokumen PDF siap kirim.',
    description:
      'Atur urutan halaman dengan drag-and-drop, putar gambar, atur margin & ukuran kertas (A4, Letter, Fit), serta kompres agar ringan untuk LMS kampus.',
    highlights: ['Multi-file & Ctrl+V', 'EXIF Auto-Fix', 'Preset LMS-Ready'],
    keywords: ['jpg', 'jpeg', 'png', 'pdf', 'converter', 'gambar', 'tugas', 'lms'],
    component: lazy(() => import('../tools/jpg-to-pdf/JpgToPdfPage')),
  },
  {
    id: 'merge-pdf',
    name: 'Merge PDF',
    shortName: 'Merge PDF',
    route: '/merge-pdf',
    category: 'PDF',
    status: 'coming-soon',
    phase: 'Fase 1',
    icon: 'files',
    tagline: 'Satukan beberapa file PDF menjadi satu dokumen utuh tanpa batas halaman.',
    description:
      'Susun ulang urutan dokumen dan gabungkan makalah, lampiran, atau slide kuliah secara instan di browser.',
    highlights: ['Tanpa batas file', 'Susun urutan', '100% lokal'],
    keywords: ['merge', 'gabung', 'pdf', 'combine'],
  },
  {
    id: 'split-pdf',
    name: 'Split & Extract PDF',
    shortName: 'Split PDF',
    route: '/split-pdf',
    category: 'PDF',
    status: 'coming-soon',
    phase: 'Fase 1',
    icon: 'scissors',
    tagline: 'Pisahkan halaman PDF atau ekstrak rentang halaman tertentu secara presisi.',
    description:
      'Pilih halaman individual atau rentang seperti 1-3, 5, 8-10 tanpa mengunggah dokumen sensitif ke server.',
    highlights: ['Rentang kustom', 'Preview halaman', 'Zero upload'],
    keywords: ['split', 'pisah', 'extract', 'pdf'],
  },
  {
    id: 'image-compressor',
    name: 'Image Compressor',
    shortName: 'Image Compressor',
    route: '/image-compressor',
    category: 'Gambar',
    status: 'coming-soon',
    phase: 'Fase 2',
    icon: 'minimize',
    tagline: 'Perkecil ukuran gambar JPG, PNG, & WebP secara batch sambil menjaga ketajaman.',
    description:
      'Bandingkan sebelum-sesudah secara langsung dan unduh sekaligus dengan kompresi Web Worker.',
    highlights: ['Batch processing', 'Perbandingan ukuran', 'OffscreenCanvas'],
    keywords: ['compress', 'kompres', 'jpg', 'png', 'webp'],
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
  {
    id: 'format-converter',
    name: 'Image Format Converter',
    shortName: 'Format Converter',
    route: '/format-converter',
    category: 'Gambar',
    status: 'coming-soon',
    phase: 'Fase 2',
    icon: 'refresh-cw',
    tagline: 'Konversi cepat antar format WebP, PNG, dan JPG tanpa watermark.',
    description:
      'Ubah format gambar modern ke format kompatibel secara lokal tanpa kualitas yang terbuang.',
    highlights: ['WebP ↔ PNG ↔ JPG', 'Batch convert', 'Tanpa iklan'],
    keywords: ['webp', 'png', 'jpg', 'convert', 'format'],
  },
] as const

export function getActiveTools(): readonly ToolRegistryEntry[] {
  return TOOL_REGISTRY.filter((tool) => tool.status === 'active' && Boolean(tool.component))
}

export function getToolByRoute(route: string): ToolRegistryEntry | undefined {
  return TOOL_REGISTRY.find((tool) => tool.route === route)
}
