import { sanitizeFileStem } from './download'

export interface ZipEntryInput {
  name: string
  data: Uint8Array
}

/**
 * Prevents Zip-Slip / path traversal and illegal OS characters inside ZIP archive entry names.
 */
function sanitizeZipEntryName(rawName: string): string {
  const baseOnly = rawName.trim().split(/[/\\]+/).pop() ?? ''
  const dotIdx = baseOnly.lastIndexOf('.')
  if (dotIdx > 0 && dotIdx < baseOnly.length - 1) {
    const rawStem = baseOnly.slice(0, dotIdx)
    const rawExt = baseOnly.slice(dotIdx + 1).replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 8)
    const safeStem = sanitizeFileStem(rawStem, 'file')
    return rawExt ? `${safeStem}.${rawExt}` : safeStem
  }
  return sanitizeFileStem(baseOnly, 'file')
}

function deduplicateEntryName(rawName: string, used: Set<string>): string {
  const clean = sanitizeZipEntryName(rawName)
  if (!used.has(clean.toLowerCase())) {
    used.add(clean.toLowerCase())
    return clean
  }

  const dotIdx = clean.lastIndexOf('.')
  const stem = dotIdx > 0 ? clean.slice(0, dotIdx) : clean
  const ext = dotIdx > 0 ? clean.slice(dotIdx) : ''

  let counter = 2
  while (counter < 10_000) {
    const candidate = `${stem} (${counter})${ext}`
    if (!used.has(candidate.toLowerCase())) {
      used.add(candidate.toLowerCase())
      return candidate
    }
    counter += 1
  }
  return `${stem}-${Date.now()}${ext}`
}

/**
 * Lazily imports `fflate` and asynchronously packs multiple files into a single `.zip` Blob.
 * Uses store mode (`level: 0`) by default for already-compressed media/PDFs so zipping is instant.
 */
export async function createZipBlob(
  entries: readonly ZipEntryInput[],
  compressionLevel: 0 | 1 | 6 = 0,
): Promise<Blob> {
  const { zip } = await import('fflate')

  const usedNames = new Set<string>()
  const zippable: Record<string, Uint8Array> = {}
  for (const entry of entries) {
    const uniqueName = deduplicateEntryName(entry.name, usedNames)
    zippable[uniqueName] = entry.data
  }

  const zippedBytes = await new Promise<Uint8Array>((resolve, reject) => {
    zip(zippable, { level: compressionLevel }, (err, data) => {
      if (err) {
        reject(err)
        return
      }
      resolve(data)
    })
  })

  const buffer = zippedBytes.buffer.slice(
    zippedBytes.byteOffset,
    zippedBytes.byteOffset + zippedBytes.byteLength,
  ) as ArrayBuffer

  return new Blob([buffer], { type: 'application/zip' })
}
