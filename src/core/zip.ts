import { sanitizeFileStem } from './download'

export interface ZipEntryInput {
  name: string
  data: Uint8Array
}

/**
 * Prevents Zip-Slip / path traversal and illegal OS characters inside flat ZIP entry names,
 * normalizing macOS Finder Unicode (NFD → NFC).
 */
export function sanitizeZipEntryName(rawName: string): string {
  const baseOnly = rawName.normalize('NFC').trim().split(/[/\\]+/).pop() ?? ''
  const dotIdx = baseOnly.lastIndexOf('.')
  if (dotIdx > 0 && dotIdx < baseOnly.length - 1) {
    const rawStem = baseOnly.slice(0, dotIdx)
    const rawExt = baseOnly
      .slice(dotIdx + 1)
      .replace(/[^a-z0-9]/gi, '')
      .toLowerCase()
      .slice(0, 12)
    const safeStem = sanitizeFileStem(rawStem, 'file')
    return rawExt ? `${safeStem}.${rawExt}` : safeStem
  }
  return sanitizeFileStem(baseOnly, 'file')
}

/**
 * Sanitizes a relative archive path while preserving clean nested subfolder structure
 * (`folder/sub/file.txt`). Defends strictly against Zip-Slip (`../`, leading `/`, `\`,
 * drive prefixes like `C:`), normalizes macOS NFD → NFC Unicode, and neutralizes
 * illegal filesystem characters & Windows reserved device names on every path segment.
 */
export function sanitizeZipRelativePath(rawPath: string): string {
  const nfc = rawPath.normalize('NFC').replace(/\\/g, '/').trim()
  // Strip Windows drive letter prefix (e.g., "C:/...") and leading slashes
  const withoutDrive = nfc.replace(/^[a-zA-Z]:/, '').replace(/^\/+/, '')
  const rawSegments = withoutDrive.split('/').filter(Boolean)

  const safeDirs: string[] = []
  let fileSegment = ''

  for (let i = 0; i < rawSegments.length; i += 1) {
    const seg = rawSegments[i].trim()
    if (!seg || seg === '.' || seg === '..') continue

    const isLast = i === rawSegments.length - 1
    if (isLast) {
      fileSegment = sanitizeZipEntryName(seg)
    } else {
      const safeDir = sanitizeFileStem(seg, 'folder')
      if (safeDir) {
        safeDirs.push(safeDir)
      }
    }
  }

  if (!fileSegment) {
    fileSegment = 'file'
  }

  // Cap directory depth reasonably to prevent absurdly deep synthetic paths
  const boundedDirs = safeDirs.slice(0, 16)
  return boundedDirs.length > 0 ? `${boundedDirs.join('/')}/${fileSegment}` : fileSegment
}

/**
 * Resolves duplicate entry paths inside a ZIP archive cleanly:
 * `report.pdf` → `report (1).pdf` → `report (2).pdf` (preserving subfolder prefix).
 */
export function deduplicateZipPath(
  rawPath: string,
  used: Set<string>,
  preserveSubfolders: boolean = true,
): string {
  const clean = preserveSubfolders
    ? sanitizeZipRelativePath(rawPath)
    : sanitizeZipEntryName(rawPath)

  if (!used.has(clean.toLowerCase())) {
    used.add(clean.toLowerCase())
    return clean
  }

  const slashIdx = clean.lastIndexOf('/')
  const dirPrefix = slashIdx >= 0 ? clean.slice(0, slashIdx + 1) : ''
  const fileName = slashIdx >= 0 ? clean.slice(slashIdx + 1) : clean

  const dotIdx = fileName.lastIndexOf('.')
  const stem = dotIdx > 0 ? fileName.slice(0, dotIdx) : fileName
  const ext = dotIdx > 0 ? fileName.slice(dotIdx) : ''

  let counter = 1
  while (counter < 10_000) {
    const candidate = `${dirPrefix}${stem} (${counter})${ext}`
    if (!used.has(candidate.toLowerCase())) {
      used.add(candidate.toLowerCase())
      return candidate
    }
    counter += 1
  }
  return `${dirPrefix}${stem}-${Date.now()}${ext}`
}

function deduplicateEntryName(rawName: string, used: Set<string>): string {
  return deduplicateZipPath(rawName, used, false)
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
