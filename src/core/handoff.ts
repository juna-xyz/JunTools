/**
 * Hands files from one tool to the next, or from the Share menu to a tool, without a download in between.
 * They stay in the memory of this page: nothing is stored or sent.
 */
export type FileKind = 'pdf' | 'image' | 'video' | 'audio'

/** Tools that take each kind of file, most useful next step first. `many`: takes several files at once. */
const RECEIVERS: Record<FileKind, readonly { id: string; many?: true }[]> = {
  pdf: [
    { id: 'compress-pdf' },
    { id: 'sign-pdf' },
    { id: 'merge-pdf', many: true },
    { id: 'watermark-doc' },
    { id: 'organize-pdf' },
    { id: 'split-pdf' },
    { id: 'pdf-to-image' },
  ],
  image: [
    { id: 'image-compressor', many: true },
    { id: 'jpg-to-pdf', many: true },
    { id: 'watermark-doc' },
    { id: 'image-converter', many: true },
    { id: 'doc-scanner', many: true },
    { id: 'id-photo-sheet' },
    { id: 'sr-image' },
  ],
  video: [{ id: 'video-compressor' }, { id: 'video-to-mp3' }, { id: 'sr-video' }],
  audio: [{ id: 'video-to-mp3' }],
}

/** Phones often leave the type empty for formats they do not know themselves. */
const KIND_BY_EXTENSION: readonly (readonly [FileKind, RegExp])[] = [
  ['pdf', /\.pdf$/i],
  ['image', /\.(?:jpe?g|png|webp|hei[cf]|avif|gif|bmp)$/i],
  ['video', /\.(?:mp4|m4v|mov|webm|mkv)$/i],
  ['audio', /\.(?:mp3|m4a|aac|og[ga]|opus|wav)$/i],
]

export function fileKind(file: File): FileKind | null {
  if (file.type === 'application/pdf') return 'pdf'
  const family = file.type.split('/')[0]
  if (family === 'image' || family === 'video' || family === 'audio') return family
  return KIND_BY_EXTENSION.find(([, extension]) => extension.test(file.name))?.[0] ?? null
}

export function toFile(blob: Blob, name: string): File {
  return new File([blob], name, { type: blob.type })
}

/** Ids of the tools that can go on with `count` files of this kind, without the one that made them. */
export function receiversOf(kind: FileKind, { count = 1, from }: { count?: number; from?: string } = {}): string[] {
  return RECEIVERS[kind].filter((tool) => tool.id !== from && (count === 1 || tool.many)).map((tool) => tool.id)
}

/** Ids of the tools for files that came from the Share menu. Whatever fits nowhere can still be zipped. */
export function sharedReceivers(files: readonly File[]): string[] {
  if (files.length === 0) return []
  const kinds = new Set(files.map(fileKind))
  const [kind] = kinds
  const tools = kinds.size === 1 && kind ? receiversOf(kind, { count: files.length }) : []
  return files.length > 1 || tools.length === 0 ? [...tools, 'zip-compressor'] : tools
}

interface Parcel {
  files: File[]
  /** Id of the tool that made the files, or null for the Share menu of the phone. */
  from: string | null
}

let waiting: (Parcel & { ticket: string }) | null = null
let ticketCount = 0

/**
 * Keeps the files for the next page and returns the navigation state that belongs to them. Only the ticket
 * goes into the browser history, so Back, Forward and a reload cannot bring old files back.
 */
export function packFiles(files: File[], from: string | null): { handoff: string } {
  ticketCount += 1
  const ticket = `${Date.now()}-${ticketCount}`
  waiting = { files, from, ticket }
  return { handoff: ticket }
}

/** The files sent along with this navigation, once. Files meant for another page are dropped. */
export function unpackFiles(state: unknown): Parcel | null {
  const parcel = waiting
  waiting = null
  const ticket = (state as { handoff?: unknown } | null)?.handoff
  return parcel && parcel.ticket === ticket ? { files: parcel.files, from: parcel.from } : null
}
