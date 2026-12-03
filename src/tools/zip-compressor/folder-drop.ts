export interface DroppedFileEntry {
  file: File
  relativePath: string
}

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

function readAllDirectoryEntries(
  reader: WebKitFileSystemDirectoryReader,
): Promise<WebKitFileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    const collected: WebKitFileSystemEntry[] = []

    const readBatch = () => {
      reader.readEntries(
        (batch) => {
          if (batch.length === 0) {
            resolve(collected)
            return
          }
          collected.push(...batch)
          // Chromium returns at most 100 entries per call; keep polling until empty
          readBatch()
        },
        (err) => reject(err),
      )
    }

    readBatch()
  })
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
  out: DroppedFileEntry[],
): Promise<void> {
  // Guard against excessively deep synthetic directory trees
  if (depth > 16) return

  const cleanName = entry.name.normalize('NFC')
  const currentPath = parentPath ? `${parentPath}/${cleanName}` : cleanName

  if (entry.isFile) {
    try {
      const file = await readFileEntry(entry as WebKitFileSystemFileEntry)
      out.push({ file, relativePath: currentPath })
    } catch {
      // Skip unreadable file entry cleanly without aborting folder traversal
    }
    return
  }

  if (entry.isDirectory) {
    try {
      const reader = (entry as WebKitFileSystemDirectoryEntry).createReader()
      const children = await readAllDirectoryEntries(reader)
      for (const child of children) {
        await traverseEntry(child, currentPath, depth + 1, out)
      }
    } catch {
      // Skip unreadable directory without crashing the rest of the drop
    }
  }
}

/**
 * Normalizes files coming from `<input type="file">` or `<input webkitdirectory>`
 * while preserving nested folder paths (`webkitRelativePath`) and macOS NFC Unicode.
 */
export function extractEntriesFromFileList(files: FileList | readonly File[]): DroppedFileEntry[] {
  const list = Array.from(files)
  return list.map((file) => {
    const rawRel =
      typeof file.webkitRelativePath === 'string' && file.webkitRelativePath.trim().length > 0
        ? file.webkitRelativePath
        : file.name || 'file'
    return {
      file,
      relativePath: rawRel.normalize('NFC'),
    }
  })
}

/**
 * Extracts all files and recursively traverses dropped folders from a `DragEvent.dataTransfer`.
 * Captures `webkitGetAsEntry()` synchronously before any `await` so browsers do not clear items.
 */
export async function extractEntriesFromDataTransfer(
  dataTransfer: DataTransfer,
): Promise<DroppedFileEntry[]> {
  const items = Array.from(dataTransfer.items ?? [])
  const entries: WebKitFileSystemEntry[] = []

  for (const item of items) {
    if (item.kind !== 'file') continue
    if (typeof item.webkitGetAsEntry === 'function') {
      const entry = item.webkitGetAsEntry() as unknown as WebKitFileSystemEntry | null
      if (entry) {
        entries.push(entry)
      }
    }
  }

  if (entries.length > 0) {
    const collected: DroppedFileEntry[] = []
    for (const entry of entries) {
      await traverseEntry(entry, '', 0, collected)
    }
    if (collected.length > 0) {
      return collected
    }
  }

  return extractEntriesFromFileList(dataTransfer.files)
}
