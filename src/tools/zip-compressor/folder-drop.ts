import { isSystemJunkFile } from '../../core/platform'
import { ZIP_MAX_ENTRIES } from '../../workers/zip-archive.types'

export interface DroppedFileEntry {
  /** Null stands for an empty folder. */
  file: File | null
  relativePath: string
}

export interface DropScanResult {
  entries: DroppedFileEntry[]
  /** Paths the browser could not read, or that were nested too deeply to follow. */
  unreadable: string[]
}

/** Deeper than any real folder, but it ends a loop of folders linked into each other. */
const MAX_FOLDER_DEPTH = 128

interface WebKitFileSystemEntry {
  readonly isFile: boolean
  readonly isDirectory: boolean
  readonly name: string
}

interface WebKitFileSystemFileEntry extends WebKitFileSystemEntry {
  readonly isFile: true
  readonly isDirectory: false
  file(success: (file: File) => void, error?: (err: DOMException) => void): void
}

interface WebKitFileSystemDirectoryReader {
  readEntries(
    success: (entries: WebKitFileSystemEntry[]) => void,
    error?: (err: DOMException) => void,
  ): void
}

interface WebKitFileSystemDirectoryEntry extends WebKitFileSystemEntry {
  readonly isFile: false
  readonly isDirectory: true
  createReader(): WebKitFileSystemDirectoryReader
}

async function readAllDirectoryEntries(
  reader: WebKitFileSystemDirectoryReader,
): Promise<WebKitFileSystemEntry[]> {
  let collected: WebKitFileSystemEntry[] = []
  for (;;) {
    const batch = await new Promise<WebKitFileSystemEntry[]>((resolve, reject) => {
      reader.readEntries(resolve, reject)
    })
    if (batch.length === 0) {
      return collected
    }
    // Chromium returns at most 100 entries per call; keep polling until empty
    collected = collected.concat(batch)
  }
}

function readFileEntry(entry: WebKitFileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => {
    entry.file(resolve, reject)
  })
}

async function traverseEntry(
  entry: WebKitFileSystemEntry,
  parentPath: string,
  depth: number,
  out: DropScanResult,
  signal: AbortSignal,
): Promise<void> {
  // One entry past the limit is enough for the ZIP job to explain why it is too much
  if (signal.aborted || out.entries.length > ZIP_MAX_ENTRIES) return

  const currentPath = parentPath ? `${parentPath}/${entry.name}` : entry.name

  try {
    if (entry.isFile) {
      const file = await readFileEntry(entry as WebKitFileSystemFileEntry)
      out.entries.push({ file, relativePath: currentPath })
      return
    }

    if (depth >= MAX_FOLDER_DEPTH) {
      out.unreadable.push(currentPath)
      return
    }
    const reader = (entry as WebKitFileSystemDirectoryEntry).createReader()
    const children = await readAllDirectoryEntries(reader)
    // Finder leaves a .DS_Store behind in folders that look empty
    if (children.every((child) => isSystemJunkFile(child.name))) {
      out.entries.push({ file: null, relativePath: currentPath })
    }
    for (const child of children) {
      await traverseEntry(child, currentPath, depth + 1, out, signal)
    }
  } catch {
    out.unreadable.push(currentPath)
  }
}

/**
 * Normalizes files coming from `<input type="file">` or `<input webkitdirectory>`
 * while preserving nested folder paths (`webkitRelativePath`).
 */
export function extractEntriesFromFileList(files: FileList | readonly File[]): DroppedFileEntry[] {
  return Array.from(files, (file) => ({
    file,
    relativePath: file.webkitRelativePath || file.name || 'file',
  }))
}

/**
 * Extracts all files and recursively traverses dropped folders from a `DragEvent.dataTransfer`.
 * Everything is taken from `dataTransfer` before the first `await`, after which browsers clear it.
 */
export async function extractEntriesFromDataTransfer(
  dataTransfer: DataTransfer,
  signal: AbortSignal,
): Promise<DropScanResult> {
  const out: DropScanResult = { entries: [], unreadable: [] }
  const looseFiles = Array.from(dataTransfer.files)
  const roots: { entry: WebKitFileSystemEntry | null; file: File | null }[] = []
  for (const item of Array.from(dataTransfer.items ?? [])) {
    if (item.kind !== 'file') continue
    const entry =
      typeof item.webkitGetAsEntry === 'function'
        ? (item.webkitGetAsEntry() as unknown as WebKitFileSystemEntry | null)
        : null
    roots.push({ entry, file: entry ? null : item.getAsFile() })
  }

  if (roots.length === 0) {
    out.entries = extractEntriesFromFileList(looseFiles)
    return out
  }

  for (const { entry, file } of roots) {
    if (entry) {
      await traverseEntry(entry, '', 0, out, signal)
    } else if (file) {
      // Attachments dragged out of a mail app have no place on disk, so there is no entry to walk
      out.entries.push(...extractEntriesFromFileList([file]))
    }
  }
  return out
}
