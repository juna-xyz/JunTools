import { formatDateTimeStamp } from './format'

const WINDOWS_RESERVED_BASENAMES =
  /^(?:con|prn|aux|nul|com[\d\u00b9\u00b2\u00b3]|lpt[\d\u00b9\u00b2\u00b3]|conin\$|conout\$)$/i
const DEFAULT_FALLBACK_BASE = 'file'
const DEFAULT_MAX_CHARS = 80
const HARD_MAX_CHARS = 100
const HARD_MAX_BYTES = 200
const MAX_EXTENSION_LENGTH = 16

const utf8Encoder = new TextEncoder()

export interface SanitizeFilenameBaseOptions {
  fallbackBase?: string
  maxLength?: number
  maxBytes?: number
  cliSafe?: boolean
}

export interface SanitizeFilenameOptions {
  fallbackBase?: string
  maxLength?: number
  cliSafe?: boolean
  includeTimestamp?: boolean
  timestampDate?: Date
}

export interface FormatBatchFilenameOptions {
  fallbackBase?: string
  suffixLabel?: string
  cliSafe?: boolean
  includeTimestamp?: boolean
  timestampDate?: Date
}

/**
 * Control characters, unpaired surrogates, the blank U+2800 and every invisible or text-reordering
 * code point (bidi, zero-width, fillers, tags): they can disguise an extension or make two different
 * names look identical. Emoji variation selectors (U+FE00-FE0F) stay.
 */
const UNSAFE_UNICODE =
  /[\p{Cc}\p{Cs}\p{Noncharacter_Code_Point}\u2028\u2029\u2800\uFFF9-\uFFFB]|(?![\uFE00-\uFE0F])\p{Default_Ignorable_Code_Point}/gu

function stripDangerousUnicode(input: string): string {
  return input.replace(UNSAFE_UNICODE, (char, offset: number) => {
    // ZWNJ/ZWJ shape emoji sequences and Persian or Indic words; next to ASCII they only hide
    const isJoiner = char === '\u200c' || char === '\u200d'
    return isJoiner && input.charCodeAt(offset - 1) > 0x7f && input.charCodeAt(offset + 1) > 0x7f
      ? char
      : ''
  })
}

function normalizeAndCleanInput(raw: string): string {
  const str = typeof raw === 'string' ? raw : String(raw ?? '')
  // NFC comes last: an invisible character between a letter and its accent would block composition
  return stripDangerousUnicode(str).normalize('NFC')
}

/** True when Windows opens a device instead of a file of this name (`con`, `con .txt`, `COM¹.log`). */
export function isWindowsReservedName(name: string): boolean {
  return WINDOWS_RESERVED_BASENAMES.test((name.split('.')[0] ?? '').trimEnd())
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Separators become `-` so the words stay apart (`12/2026` → `12-2026`); the rest is dropped. */
function stripIllegalAndShellChars(input: string): string {
  return input.replace(/[/\\:|]+/g, '-').replace(/[<>"?*`$;&']+/g, '')
}

function stripRepeatedTrailingExt(input: string, cleanExts: readonly string[]): string {
  if (cleanExts.length === 0) return input
  const trimmedTail = input.replace(/[\s.]+$/g, '')
  const extPattern = new RegExp(`(?:\\.(?:${cleanExts.map(escapeRegExp).join('|')}))+$`, 'i')
  return trimmedTail.replace(extPattern, '').replace(/[\s.]+$/g, '')
}

let graphemeSegmenter: Intl.Segmenter | null = null

/** Characters as people see them; Firefox before 125 lacks Segmenter and gets code points. */
function* visibleCharacters(input: string): Generator<string> {
  if (typeof Intl.Segmenter !== 'function') {
    yield* input
    return
  }
  graphemeSegmenter ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  for (const { segment } of graphemeSegmenter.segment(input)) {
    yield segment
  }
}

function takeWithin(units: Iterable<string>, maxChars: number, maxBytes: number): string {
  let result = ''
  let charCount = 0
  let byteCount = 0

  for (const unit of units) {
    charCount += unit.length
    byteCount += utf8Encoder.encode(unit).byteLength
    if (charCount > maxChars || byteCount > maxBytes) {
      break
    }
    result += unit
  }

  return result
}

/** Cuts between visible characters, so an emoji or an accented letter is never split. */
export function truncateToCharsAndUtf8Bytes(
  input: string,
  maxChars: number,
  maxBytes: number,
): string {
  if (input.length <= maxChars && utf8Encoder.encode(input).byteLength <= maxBytes) {
    return input
  }
  // A single character can carry more marks than fit; then the cut falls back to code points
  return (
    takeWithin(visibleCharacters(input), maxChars, maxBytes) ||
    takeWithin(input, maxChars, maxBytes)
  )
}

function resolveMaxChars(maxLength?: number): number {
  if (typeof maxLength !== 'number' || !Number.isFinite(maxLength)) {
    return DEFAULT_MAX_CHARS
  }
  return Math.min(HARD_MAX_CHARS, Math.max(1, Math.floor(maxLength)))
}

function resolveMaxBytes(maxBytes?: number): number {
  if (typeof maxBytes !== 'number' || !Number.isFinite(maxBytes)) {
    return HARD_MAX_BYTES
  }
  return Math.min(HARD_MAX_BYTES, Math.max(1, Math.floor(maxBytes)))
}

/**
 * Normalizes a file extension to clean lowercase ASCII alphanumeric characters (max 16 chars, fallback `bin`).
 */
export function normalizeFilenameExtension(extension: string): string {
  const str = typeof extension === 'string' ? extension : String(extension ?? '')
  const cleaned = stripDangerousUnicode(str.normalize('NFC'))
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase()
    .slice(0, MAX_EXTENSION_LENGTH)
  return cleaned || 'bin'
}

/**
 * Splits a raw path into traversal-safe segments after NFC normalization, stripping
 * invisible/control/bidi characters, Windows drive prefixes, and `.` / `..` segments.
 */
export function splitSafePathSegments(rawPath: string): string[] {
  const cleaned = normalizeAndCleanInput(rawPath).trim().replace(/^[A-Za-z]:(?=[/\\])/, '')
  const parts = cleaned.split(/[/\\]+/)
  const segments: string[] = []

  for (const part of parts) {
    const trimmed = part.trim()
    if (!trimmed || trimmed === '.' || trimmed === '..') {
      continue
    }
    segments.push(trimmed)
  }

  return segments
}

// `C:\docs\a.pdf`, `/etc/passwd`, `../a.pdf`
const PATH_PREFIX_PATTERN = /^(?:[A-Za-z]:|~|\.{1,2})?[/\\]/

/**
 * Reduces a pasted path to its last segment, while a title that merely contains slashes
 * (`Surat 001/SK/XII/2026`) keeps all of its parts.
 */
function toNameText(raw: string): string {
  const segments = splitSafePathSegments(raw)
  return PATH_PREFIX_PATTERN.test(normalizeAndCleanInput(raw).trim())
    ? (segments[segments.length - 1] ?? '')
    : segments.join('/')
}

/**
 * Stamps JunTools added earlier, at the end or before the suffix or duplicate counter that followed.
 * Any other digits (student numbers, invoices, statement dates) belong to the user and stay.
 */
const AUTO_TIMESTAMP_PATTERN =
  /(?:_\d{4}-\d{2}-\d{2}_\d{2}-\d{2})+(?=$| ?\(\d+\)$|-(?:kompres|compressed|ttd|signed|watermark|scan|pages|ekstrak|extracted|upscale|sr-l\d|(?:halaman|page)-\d))/gi

function stripAutoTimestamps(stem: string): string {
  return stem.replace(AUTO_TIMESTAMP_PATTERN, '').replace(/[._\s-]+$/g, '')
}

interface StemRules {
  maxChars: number
  maxBytes: number
  cliSafe: boolean
  /** Extensions the output locks, removed from the end of a typed name. */
  stripExts: readonly string[]
  /** Set when a fresh stamp follows, so earlier ones do not pile up. */
  stripStamps: boolean
}

function sanitizeStemCore(
  rawSegment: string,
  maxChars: number,
  maxBytes: number,
  cliSafe: boolean,
): string {
  let cleaned = stripIllegalAndShellChars(rawSegment).replace(/\.{2,}/g, '-')

  if (cliSafe) {
    cleaned = cleaned
      .replace(/[\s.]+/g, '-')
      .replace(/[^A-Za-z0-9_-]+/g, '')
      .replace(/-{2,}/g, '-')
  } else {
    cleaned = cleaned
      .replace(/\s+/g, ' ')
      .replace(/-{2,}/g, '-')
  }

  cleaned = cleaned.replace(/^[.\s-]+|[.\s-]+$/g, '')
  if (!cleaned) {
    return ''
  }

  if (isWindowsReservedName(cleaned)) {
    cleaned = `file-${cleaned}`
  }

  cleaned = truncateToCharsAndUtf8Bytes(cleaned, maxChars, maxBytes)
  cleaned = cleaned.replace(/^[.\s-]+|[.\s-]+$/g, '')
  if (!cleaned) {
    return ''
  }

  if (isWindowsReservedName(cleaned)) {
    cleaned = truncateToCharsAndUtf8Bytes(`file-${cleaned}`, maxChars, maxBytes)
      .replace(/^[.\s-]+|[.\s-]+$/g, '')
  }

  return cleaned
}

function sanitizeStemInternal(
  rawBase: string,
  fallbackBase: string,
  rules: StemRules,
  depth: number = 0,
): string {
  const { maxChars, maxBytes, cliSafe, stripExts, stripStamps } = rules
  let candidate = toNameText(rawBase)

  if (candidate) {
    candidate = stripRepeatedTrailingExt(stripIllegalAndShellChars(candidate), stripExts)
    if (stripStamps) {
      candidate = stripAutoTimestamps(candidate)
    }
    candidate = sanitizeStemCore(candidate, maxChars, maxBytes, cliSafe)
    if (candidate && !cliSafe) {
      const strippedAgain = stripRepeatedTrailingExt(candidate, stripExts)
      if (strippedAgain !== candidate) {
        candidate = strippedAgain
          ? sanitizeStemCore(strippedAgain, maxChars, maxBytes, cliSafe)
          : ''
      }
    }
  }

  if (candidate) {
    return candidate
  }

  if (depth === 0 && fallbackBase) {
    return sanitizeStemInternal(fallbackBase, DEFAULT_FALLBACK_BASE, rules, 1)
  }

  if (depth <= 1) {
    return sanitizeStemInternal(DEFAULT_FALLBACK_BASE, 'file', rules, 2)
  }

  return truncateToCharsAndUtf8Bytes('file', maxChars, maxBytes) || 'f'
}

/**
 * Sanitizes a user-supplied filename stem (without extension), enforcing NFC normalization,
 * invisible/control/bidi stripping, path traversal defense, OS/shell character stripping,
 * optional strict CLI-safe mode, Windows reserved device name prefixing, and char/UTF-8 byte caps.
 */
export function sanitizeFilenameBase(
  rawBase: string,
  options?: SanitizeFilenameBaseOptions,
): string {
  return sanitizeStemInternal(rawBase, options?.fallbackBase ?? DEFAULT_FALLBACK_BASE, {
    maxChars: resolveMaxChars(options?.maxLength),
    maxBytes: resolveMaxBytes(options?.maxBytes),
    cliSafe: Boolean(options?.cliSafe),
    stripExts: [],
    stripStamps: false,
  })
}

/**
 * Appends a local `YYYY-MM-DD_HH-mm` timestamp suffix onto a filename stem while
 * stripping earlier automatic timestamps and enforcing char / 200-byte UTF-8 caps.
 */
export function appendTimestampToBase(
  rawBase: string,
  date: Date = new Date(),
  cliSafe: boolean = false,
  options?: Pick<SanitizeFilenameBaseOptions, 'fallbackBase' | 'maxLength' | 'maxBytes'>,
): string {
  const maxChars = resolveMaxChars(options?.maxLength)
  const maxBytes = resolveMaxBytes(options?.maxBytes)
  const fallbackBase = options?.fallbackBase ?? DEFAULT_FALLBACK_BASE
  const stampSuffix = `_${formatDateTimeStamp(date)}`

  if (maxChars <= stampSuffix.length + 1 || maxBytes <= stampSuffix.length + 1) {
    return truncateToCharsAndUtf8Bytes(stampSuffix.replace(/^_+/, ''), maxChars, maxBytes) || 'f'
  }

  const stem = sanitizeStemInternal(rawBase, fallbackBase, {
    maxChars: maxChars - stampSuffix.length,
    maxBytes: maxBytes - stampSuffix.length,
    cliSafe,
    stripExts: [],
    stripStamps: true,
  })
  return `${stem}${stampSuffix}`
}

/**
 * Sanitizes a filename base and locks a clean normalized extension (`${stem}.${cleanExt}`),
 * stripping any repeated trailing `.${cleanExt}` from user input, optionally appending
 * a local `YYYY-MM-DD_HH-mm` timestamp, and guaranteeing total byte length never exceeds 200 UTF-8 bytes.
 */
export function sanitizeFilename(
  rawBase: string,
  extension: string,
  options?: SanitizeFilenameOptions,
): string {
  const cleanExt = normalizeFilenameExtension(extension)
  const maxChars = resolveMaxChars(options?.maxLength)
  const maxStemBytes = Math.max(1, HARD_MAX_BYTES - (1 + cleanExt.length))

  let stampSuffix = options?.includeTimestamp
    ? `_${formatDateTimeStamp(options.timestampDate)}`
    : ''
  if (maxChars <= stampSuffix.length + 1) {
    stampSuffix = ''
  }

  const stem = sanitizeStemInternal(rawBase, options?.fallbackBase ?? DEFAULT_FALLBACK_BASE, {
    maxChars: maxChars - stampSuffix.length,
    maxBytes: maxStemBytes - stampSuffix.length,
    cliSafe: Boolean(options?.cliSafe),
    stripExts: [cleanExt],
    stripStamps: stampSuffix !== '',
  })
  return `${stem}${stampSuffix}.${cleanExt}`
}

/**
 * Formats a zero-padded batch output filename (`stem-01.jpg` or `stem-${suffixLabel}-01.pdf`)
 * with full filename sanitization, optional local timestamp, and UTF-8 byte-length bounds.
 */
export function formatBatchFilename(
  rawBase: string,
  index1Based: number,
  totalCount: number,
  extension: string,
  options?: FormatBatchFilenameOptions,
): string {
  const cleanExt = normalizeFilenameExtension(extension)
  const safeIndex = Number.isFinite(index1Based) ? Math.max(1, Math.floor(index1Based)) : 1
  const safeTotal = Number.isFinite(totalCount)
    ? Math.max(safeIndex, Math.floor(totalCount))
    : safeIndex
  const padWidth = Math.max(2, String(safeTotal).length)
  const padded = String(safeIndex).padStart(padWidth, '0')

  const rawLabel = options?.suffixLabel?.trim() ?? ''
  const cleanLabel = rawLabel
    ? sanitizeStemCore(
        stripIllegalAndShellChars(normalizeAndCleanInput(rawLabel)),
        24,
        24,
        true,
      )
    : ''

  const batchSuffix = cleanLabel ? `-${cleanLabel}-${padded}` : `-${padded}`
  const stampPrefix = options?.includeTimestamp
    ? `_${formatDateTimeStamp(options.timestampDate)}`
    : ''
  const fullSuffix = `${stampPrefix}${batchSuffix}`
  const suffixAndExtBytes = utf8Encoder.encode(`${fullSuffix}.${cleanExt}`).byteLength

  const stem = sanitizeStemInternal(rawBase, options?.fallbackBase ?? DEFAULT_FALLBACK_BASE, {
    maxChars: Math.max(12, DEFAULT_MAX_CHARS - fullSuffix.length),
    maxBytes: Math.max(1, HARD_MAX_BYTES - suffixAndExtBytes),
    cliSafe: Boolean(options?.cliSafe),
    // The same text names the .zip that holds the batch, so people type that extension here
    stripExts: [cleanExt, 'zip'],
    stripStamps: stampPrefix !== '',
  })
  return `${stem}${fullSuffix}.${cleanExt}`
}

/**
 * Extracts a safe editable basename from a filename or path, removing path traversal,
 * dangerous invisible/control characters, OS/shell metacharacters, and either the specified
 * trailing extension (case-insensitive) or the final `.ext` suffix. Returns `''` if nothing safe remains.
 */
export function extractBaseName(fileName: string, extension?: string): string {
  let candidate = stripIllegalAndShellChars(toNameText(fileName))
  if (!candidate) {
    return ''
  }

  if (typeof extension === 'string' && extension.trim().length > 0) {
    const rawCleanExt = stripDangerousUnicode(extension.normalize('NFC'))
      .replace(/[^a-z0-9]/gi, '')
      .toLowerCase()
      .slice(0, MAX_EXTENSION_LENGTH)
    if (rawCleanExt) {
      candidate = stripRepeatedTrailingExt(candidate, [rawCleanExt])
    }
  } else {
    candidate = candidate.replace(/\.[^.]+$/, '')
  }

  if (!candidate) {
    return ''
  }

  const preTrimmed = candidate
    .replace(/\.{2,}/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/-{2,}/g, '-')
    .replace(/^[.\s-]+|[.\s-]+$/g, '')

  return truncateToCharsAndUtf8Bytes(preTrimmed, DEFAULT_MAX_CHARS, HARD_MAX_BYTES)
    .replace(/^[.\s-]+|[.\s-]+$/g, '')
}

/** Room for the suffix, the timestamp and the extension within the limits of `sanitizeFilename`. */
const SUGGESTED_MAX_CHARS = 62
const SUGGESTED_MAX_BYTES = 170

/**
 * Suggested output name: `lamaran` + `kompres` → `lamaran-kompres`. The suffix survives in long names
 * and is not repeated when the input is itself such a result.
 */
export function withNameSuffix(base: string, suffix: string): string {
  const tail = `-${suffix}`
  // An earlier result carries our timestamp, and the browser may have numbered it: `lamaran-kompres (1)`
  const name = stripAutoTimestamps(base) || base
  if (name.toLowerCase().replace(/ ?\(\d+\)$/, '').endsWith(tail)) return name
  const head = truncateToCharsAndUtf8Bytes(
    name,
    SUGGESTED_MAX_CHARS - tail.length,
    SUGGESTED_MAX_BYTES - tail.length,
  )
  return `${head.replace(/[.\s-]+$/, '')}${tail}`
}
