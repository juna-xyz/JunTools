import { Loader2 } from 'lucide-react'
import type { UniversalImageMime } from '../../../core/file-validator'
import { useT } from '../../../core/preferences'
import { canEncodeWebp } from '../../../core/webp-support'
import type { BatchItem } from '../hooks/useImageBatch'
import { TargetMissNote } from './SizeLimitControl'

/** "Opening image 2 of 5": the only sign of life while a HEIC decoder loads and runs. */
export function ImportStatus({ progress }: { progress: { done: number; total: number } }) {
  const { pick } = useT()
  const current = Math.min(progress.done + 1, progress.total)
  return (
    <span
      role="status"
      data-testid="import-status"
      className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#A1A1AA]"
    >
      <Loader2 className="h-3 w-3 shrink-0 animate-spin" strokeWidth={1.5} aria-hidden="true" />
      <span>
        {pick(
          `Membuka gambar ${current} dari ${progress.total}…`,
          `Opening image ${current} of ${progress.total}…`,
        )}
      </span>
    </span>
  )
}

/** Says up front what Safari will write instead of WebP; renders nothing where WebP works. */
export function WebpFallbackNote() {
  const { pick } = useT()
  if (canEncodeWebp()) return null
  return (
    <p data-testid="webp-fallback-note" className="text-[11px] text-amber-300">
      {pick(
        'Browser ini tidak bisa menulis WebP. Hasilnya JPG, atau PNG untuk gambar yang punya bagian transparan.',
        'This browser cannot write WebP. Results are JPG, or PNG for images with transparent parts.',
      )}
    </p>
  )
}

interface ItemNotesProps {
  item: BatchItem
  /** Format this photo gets or got. */
  mime: UniversalImageMime
  targetBytes: number | null
  /** Growing is normal when converting, but not what a compressor is for. */
  explainGrowth?: boolean
}

/** Everything about one photo's result that the user would otherwise only discover later. */
export function ItemNotes({ item, mime, targetBytes, explainGrowth = false }: ItemNotesProps) {
  const { pick } = useT()
  const { output } = item

  if (output?.keptOriginal) {
    return (
      <p data-testid="item-kept-original" className="text-[11px] text-[#A1A1AA]">
        {pick(
          'Sudah optimal: file asli dipakai apa adanya, termasuk info fotonya (EXIF, lokasi).',
          'Already optimal: your original file is kept unchanged, including its photo info (EXIF, location).',
        )}
      </p>
    )
  }

  const notes: string[] = []
  if (item.cutOff) {
    notes.push(
      pick(
        'File ini tidak utuh (terpotong). Bagian yang hilang tampak abu-abu atau kosong di hasilnya.',
        'This file is incomplete (cut off). The missing part looks grey or empty in the result.',
      ),
    )
  }
  if (item.animated) {
    notes.push(
      pick(
        'Gambar bergerak: hasilnya hanya satu gambar diam.',
        'Animated image: the result is a single still picture.',
      ),
    )
  }
  if (item.hasTransparency && mime === 'image/jpeg') {
    notes.push(
      pick('Bagian transparan menjadi putih di JPG.', 'Transparent parts become white in JPG.'),
    )
  }
  if (output?.limitedByCanvas) {
    notes.push(
      pick(
        `Diperkecil ke ${output.width}×${output.height}, batas aman untuk memori browser di perangkat ini.`,
        `Reduced to ${output.width}×${output.height}, the safe limit for browser memory on this device.`,
      ),
    )
  }
  if (output?.loweredQuality !== undefined) {
    const percent = Math.round(output.loweredQuality * 100)
    notes.push(
      pick(
        `Kualitas diturunkan ke ${percent}% supaya tidak lebih besar dari aslinya.`,
        `Quality lowered to ${percent}% so the file is not larger than the original.`,
      ),
    )
  }
  if (explainGrowth && output && output.size > item.size) {
    notes.push(
      pick(
        'Lebih besar dari aslinya, karena file aslinya sudah sangat padat untuk format ini.',
        'Larger than the original, because the original is already very compact for this format.',
      ),
    )
  }

  return (
    <>
      {notes.map((note) => (
        <p key={note} data-testid="item-note" className="text-[11px] text-amber-300">
          {note}
        </p>
      ))}
      {output?.metTarget === false && targetBytes !== null && (
        <TargetMissNote limitBytes={targetBytes} />
      )}
    </>
  )
}
