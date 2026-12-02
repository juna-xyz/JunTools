export interface ZipEntryInput {
  name: string
  data: Uint8Array
}

function deduplicateEntryName(rawName: string, used: Set<string>): string {
  const clean = rawName.replace(/^[/\\]+/, '').trim() || 'file'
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
