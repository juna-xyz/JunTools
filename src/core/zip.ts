import {
  isWindowsReservedName,
  splitSafePathSegments,
  truncateToCharsAndUtf8Bytes,
} from './filename'

export interface ZipEntryInput {
  name: string
  data: Uint8Array
}

/** The longest name NTFS, APFS and ext4 can all store. */
const MAX_SEGMENT_BYTES = 255
const MAX_KEPT_EXTENSION_LENGTH = 24

// ZIP keeps local DOS time, and fflate gives up on the whole archive for a date outside 1980-2099
const MIN_ZIP_TIME = new Date(1980, 0, 1).getTime()
const MAX_ZIP_TIME = new Date(2099, 11, 31, 23, 59, 58).getTime()

/** Moves a file date ZIP cannot store (1970 is common after a sync or restore) to the nearest one it can. */
export function clampZipTime(epochMs: number): number {
  return Math.min(MAX_ZIP_TIME, Math.max(MIN_ZIP_TIME, epochMs))
}

function splitExtension(name: string): [stem: string, ext: string] {
  const dotIdx = name.lastIndexOf('.')
  return dotIdx > 0 && name.length - dotIdx <= MAX_KEPT_EXTENSION_LENGTH
    ? [name.slice(0, dotIdx), name.slice(dotIdx)]
    : [name, '']
}

/** Joins the parts, shortening only the stem so the extension and counter always survive. */
function fitSegment(stem: string, tail: string): string {
  const tailBytes = new TextEncoder().encode(tail).byteLength
  const kept = truncateToCharsAndUtf8Bytes(stem, MAX_SEGMENT_BYTES, MAX_SEGMENT_BYTES - tailBytes)
  return `${kept === stem ? stem : kept.trimEnd()}${tail}`
}

/**
 * Archived files must come back as they were (`.env`, `README.MD`, `Tom & Jerry's.docx`), so this
 * only replaces what Windows refuses to create. Runs of spaces collapse because they are used to
 * push a real extension out of sight.
 */
function sanitizeZipSegment(segment: string, fallback: 'file' | 'folder'): string {
  const clean = segment
    .replace(/[<>:"|?*]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/, '')
  if (!clean) {
    return fallback
  }
  return fitSegment(...splitExtension(isWindowsReservedName(clean) ? `${fallback}-${clean}` : clean))
}

/**
 * Prevents Zip-Slip / path traversal and illegal OS characters inside flat ZIP entry names,
 * normalizing macOS Finder Unicode (NFD → NFC).
 */
export function sanitizeZipEntryName(rawName: string): string {
  return sanitizeZipSegment(splitSafePathSegments(rawName).pop() ?? '', 'file')
}

/**
 * Sanitizes a relative archive path while preserving clean nested subfolder structure
 * (`folder/sub/file.txt`). Defends strictly against Zip-Slip (`../`, leading `/`, `\`,
 * drive prefixes like `C:\`), normalizes macOS NFD → NFC Unicode, and neutralizes
 * illegal filesystem characters & Windows reserved device names on every path segment.
 */
export function sanitizeZipRelativePath(rawPath: string): string {
  const segments = splitSafePathSegments(rawPath)
  const fileSegment = segments.pop() ?? ''
  return [
    ...segments.map((dir) => sanitizeZipSegment(dir, 'folder')),
    sanitizeZipSegment(fileSegment, 'file'),
  ].join('/')
}

/** Names that Windows and macOS treat as the same file share one key (`Foto.JPG`, `foto.jpg`). */
function toCollisionKey(path: string): string {
  return path.toUpperCase().toLowerCase()
}

function firstFreeSegment(name: string, isTaken: (candidate: string) => boolean): string {
  if (!isTaken(name)) {
    return name
  }
  const [stem, ext] = splitExtension(name)
  const numbered = (counter: number) => fitSegment(stem, ` (${counter})${ext}`)

  // Doubling, then halving, reaches the next number quickly even among thousands of equal names
  let taken = 0
  let free = 1
  while (isTaken(numbered(free))) {
    taken = free
    free *= 2
  }
  while (free - taken > 1) {
    const middle = Math.floor((taken + free) / 2)
    if (isTaken(numbered(middle))) {
      taken = middle
    } else {
      free = middle
    }
  }
  return numbered(free)
}

/** Reserves every folder of a path in `used`, renaming one whose name a file already took. */
function reserveFolders(dirs: readonly string[], used: Set<string>): string {
  let prefix = ''
  for (const dir of dirs) {
    prefix += `${firstFreeSegment(dir, (name) => used.has(toCollisionKey(prefix + name)))}/`
    used.add(toCollisionKey(prefix))
  }
  return prefix
}

/** The entry path of an empty folder (`docs/new/`), or `''` when nothing usable is left of its name. */
export function reserveZipFolderPath(rawPath: string, used: Set<string>): string {
  return reserveFolders(
    splitSafePathSegments(rawPath).map((dir) => sanitizeZipSegment(dir, 'folder')),
    used,
  )
}

/**
 * Resolves duplicate entry paths inside a ZIP archive cleanly:
 * `report.pdf` → `report (1).pdf` → `report (2).pdf` (preserving subfolder prefix).
 * `used` holds files as `dir/name` and folders as `dir/`, because a file and a folder of the same
 * name cannot be extracted next to each other either.
 */
export function deduplicateZipPath(
  rawPath: string,
  used: Set<string>,
  preserveSubfolders: boolean = true,
): string {
  const segments = (
    preserveSubfolders ? sanitizeZipRelativePath(rawPath) : sanitizeZipEntryName(rawPath)
  ).split('/')
  const fileSegment = segments.pop() ?? 'file'
  const prefix = reserveFolders(segments, used)
  const path =
    prefix +
    firstFreeSegment(fileSegment, (name) => {
      const key = toCollisionKey(prefix + name)
      return used.has(key) || used.has(`${key}/`)
    })
  used.add(toCollisionKey(path))
  return path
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
  const zippable: Record<string, Uint8Array> = Object.create(null)
  for (const entry of entries) {
    zippable[deduplicateZipPath(entry.name, usedNames, false)] = entry.data
  }

  const zippedBytes = await new Promise<Uint8Array>((resolve, reject) => {
    zip(zippable, { level: compressionLevel, mtime: clampZipTime(Date.now()) }, (err, data) => {
      if (err) {
        reject(err)
        return
      }
      resolve(data)
    })
  })

  return new Blob([zippedBytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
}
