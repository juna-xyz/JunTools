import { formatDateTimeStamp } from './format'

const WINDOWS_RESERVED_BASENAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i
const DEFAULT_FALLBACK_BASE = 'juntools-file'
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
 * Strips null bytes, C0/DEL/C1 control characters, Unicode Bidi overrides/isolates,
 * zero-width characters, and unpaired UTF-16 surrogates.
 */
function stripDangerousUnicode(input: string): string {
  let out = ''
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i)

    // Keep valid UTF-16 surrogate pairs intact; drop unpaired lone surrogates.
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < input.length ? input.charCodeAt(i + 1) : 0
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += input[i] + input[i + 1]
        i += 1
      }
      continue
    }
    if (code >= 0xdc00 && code <= 0xdfff) {
      continue
    }

    if (
      code <= 0x001f ||
      (code >= 0x007f && code <= 0x009f) ||
      code === 0x061c ||
      (code >= 0x200b && code <= 0x200f) ||
      (code >= 0x202a && code <= 0x202e) ||
      (code >= 0x2066 && code <= 0x2069) ||
      code === 0xfeff
    ) {
      continue
    }

    out += input[i]
  }
  return out
}

function normalizeAndCleanInput(raw: string): string {
  const str = typeof raw === 'string' ? raw : String(raw ?? '')
  return stripDangerousUnicode(str.normalize('NFC'))
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function stripIllegalAndShellChars(input: string): string {
  return input.replace(/[<>:"/\\|?*`$;&']+/g, '')
}

function stripRepeatedTrailingExt(input: string, cleanExt: string): string {
  if (!cleanExt) return input
  const trimmedTail = input.replace(/[\s.]+$/g, '')
  const extPattern = new RegExp(`(?:\\.${escapeRegExp(cleanExt)})+$`, 'i')
  return trimmedTail.replace(extPattern, '').replace(/[\s.]+$/g, '')
}

function truncateToCharsAndUtf8Bytes(
  input: string,
  maxChars: number,
  maxBytes: number,
): string {
  let result = ''
  let charCount = 0
  let byteCount = 0

  for (const cp of input) {
    const cpLen = cp.length
    if (charCount + cpLen > maxChars) {
      break
    }
    const cpBytes = utf8Encoder.encode(cp).byteLength
    if (byteCount + cpBytes > maxBytes) {
      break
    }
    result += cp
    charCount += cpLen
    byteCount += cpBytes
  }

  return result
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
  const cleaned = normalizeAndCleanInput(rawPath).trim().replace(/^[A-Za-z]:/, '')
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

  const firstDotToken = cleaned.split('.')[0] ?? ''
  if (WINDOWS_RESERVED_BASENAMES.test(firstDotToken)) {
    cleaned = `juntools-${cleaned}`
  }

  cleaned = truncateToCharsAndUtf8Bytes(cleaned, maxChars, maxBytes)
  cleaned = cleaned.replace(/^[.\s-]+|[.\s-]+$/g, '')
  if (!cleaned) {
    return ''
  }

  const postTruncToken = cleaned.split('.')[0] ?? ''
  if (WINDOWS_RESERVED_BASENAMES.test(postTruncToken)) {
    cleaned = truncateToCharsAndUtf8Bytes(`juntools-${cleaned}`, maxChars, maxBytes)
      .replace(/^[.\s-]+|[.\s-]+$/g, '')
  }

  return cleaned
}

function sanitizeStemInternal(
  rawBase: string,
  fallbackBase: string,
  maxChars: number,
  maxBytes: number,
  cliSafe: boolean,
  stripExt: string,
  depth: number,
): string {
  const segments = splitSafePathSegments(rawBase)
  let candidate = segments.length > 0 ? segments[segments.length - 1] : ''

  if (candidate) {
    candidate = stripIllegalAndShellChars(candidate)
    if (stripExt) {
      candidate = stripRepeatedTrailingExt(candidate, stripExt)
    }
    candidate = sanitizeStemCore(candidate, maxChars, maxBytes, cliSafe)
    if (candidate && stripExt && !cliSafe) {
      const strippedAgain = stripRepeatedTrailingExt(candidate, stripExt)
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
    return sanitizeStemInternal(
      fallbackBase,
      DEFAULT_FALLBACK_BASE,
      maxChars,
      maxBytes,
      cliSafe,
      stripExt,
      1,
    )
  }

  if (depth <= 1) {
    return sanitizeStemInternal(
      DEFAULT_FALLBACK_BASE,
      'file',
      maxChars,
      maxBytes,
      cliSafe,
      stripExt,
      2,
    )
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
  const maxChars = resolveMaxChars(options?.maxLength)
  const maxBytes = resolveMaxBytes(options?.maxBytes)
  const cliSafe = Boolean(options?.cliSafe)
  const fallbackBase = options?.fallbackBase ?? DEFAULT_FALLBACK_BASE

  return sanitizeStemInternal(rawBase, fallbackBase, maxChars, maxBytes, cliSafe, '', 0)
}

const TRAILING_TIMESTAMP_PATTERN = /(?:[_-]\d{4}-\d{2}-\d{2}_\d{2}-\d{2}|[_-](?:19|20)\d{6})+$/

function stripTrailingTimestamp(stem: string): string {
  let current = stem.replace(/[._\s-]+$/g, '')
  while (TRAILING_TIMESTAMP_PATTERN.test(current)) {
    current = current.replace(TRAILING_TIMESTAMP_PATTERN, '').replace(/[._\s-]+$/g, '')
  }
  return current
}

/**
 * Appends a local `YYYY-MM-DD_HH-mm` timestamp suffix onto a filename stem while
 * stripping any duplicate trailing timestamp and enforcing char / 200-byte UTF-8 caps.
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

  const budgetChars = maxChars - stampSuffix.length
  const budgetBytes = maxBytes - stampSuffix.length
  const cleanFallback = stripTrailingTimestamp(fallbackBase) || DEFAULT_FALLBACK_BASE

  const sanitized = sanitizeFilenameBase(rawBase, {
    fallbackBase: cleanFallback,
    maxLength: budgetChars,
    maxBytes: budgetBytes,
    cliSafe,
  })
  let stripped = stripTrailingTimestamp(sanitized)
  if (!stripped) {
    const safeFallback = sanitizeFilenameBase(cleanFallback, {
      fallbackBase: DEFAULT_FALLBACK_BASE,
      maxLength: budgetChars,
      maxBytes: budgetBytes,
      cliSafe,
    })
    stripped = stripTrailingTimestamp(safeFallback) || 'juntools'
  }

  return `${truncateToCharsAndUtf8Bytes(stripped, budgetChars, budgetBytes)}${stampSuffix}`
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
  const cliSafe = Boolean(options?.cliSafe)
  const fallbackBase = options?.fallbackBase ?? DEFAULT_FALLBACK_BASE

  if (options?.includeTimestamp) {
    const stampSuffix = `_${formatDateTimeStamp(options.timestampDate)}`
    if (maxChars > stampSuffix.length + 1 && maxStemBytes > stampSuffix.length + 1) {
      const budgetChars = maxChars - stampSuffix.length
      const budgetBytes = maxStemBytes - stampSuffix.length
      const cleanFallback = stripTrailingTimestamp(fallbackBase) || DEFAULT_FALLBACK_BASE
      const safeStem = sanitizeStemInternal(
        rawBase,
        cleanFallback,
        budgetChars,
        budgetBytes,
        cliSafe,
        cleanExt,
        0,
      )
      let stripped = stripTrailingTimestamp(safeStem)
      if (!stripped) {
        stripped =
          stripTrailingTimestamp(
            sanitizeStemInternal(
              cleanFallback,
              DEFAULT_FALLBACK_BASE,
              budgetChars,
              budgetBytes,
              cliSafe,
              cleanExt,
              1,
            ),
          ) || 'juntools'
      }
      const boundedStem = truncateToCharsAndUtf8Bytes(stripped, budgetChars, budgetBytes)
      return `${boundedStem}${stampSuffix}.${cleanExt}`
    }
  }

  const safeStem = sanitizeStemInternal(
    rawBase,
    fallbackBase,
    maxChars,
    maxStemBytes,
    cliSafe,
    cleanExt,
    0,
  )

  return `${safeStem}.${cleanExt}`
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
  const maxStemBytes = Math.max(1, HARD_MAX_BYTES - suffixAndExtBytes)
  const maxStemChars = Math.max(12, DEFAULT_MAX_CHARS - fullSuffix.length)
  const cliSafe = Boolean(options?.cliSafe)
  const fallbackBase = options?.fallbackBase ?? DEFAULT_FALLBACK_BASE
  const effectiveFallback = options?.includeTimestamp
    ? stripTrailingTimestamp(fallbackBase) || DEFAULT_FALLBACK_BASE
    : fallbackBase

  let safeStem = sanitizeStemInternal(
    rawBase,
    effectiveFallback,
    maxStemChars,
    maxStemBytes,
    cliSafe,
    cleanExt,
    0,
  )

  if (options?.includeTimestamp) {
    let stripped = stripTrailingTimestamp(safeStem)
    if (!stripped) {
      stripped =
        stripTrailingTimestamp(
          sanitizeStemInternal(
            effectiveFallback,
            DEFAULT_FALLBACK_BASE,
            maxStemChars,
            maxStemBytes,
            cliSafe,
            cleanExt,
            1,
          ),
        ) || 'juntools'
    }
    safeStem = truncateToCharsAndUtf8Bytes(stripped, maxStemChars, maxStemBytes)
  }

  return `${safeStem}${fullSuffix}.${cleanExt}`
}

/**
 * Extracts a safe editable basename from a filename or path, removing path traversal,
 * dangerous invisible/control characters, OS/shell metacharacters, and either the specified
 * trailing extension (case-insensitive) or the final `.ext` suffix. Returns `''` if nothing safe remains.
 */
export function extractBaseName(fileName: string, extension?: string): string {
  const segments = splitSafePathSegments(fileName)
  if (segments.length === 0) {
    return ''
  }

  let candidate = stripIllegalAndShellChars(segments[segments.length - 1])
  if (!candidate) {
    return ''
  }

  if (typeof extension === 'string' && extension.trim().length > 0) {
    const rawCleanExt = stripDangerousUnicode(extension.normalize('NFC'))
      .replace(/[^a-z0-9]/gi, '')
      .toLowerCase()
      .slice(0, MAX_EXTENSION_LENGTH)
    if (rawCleanExt) {
      candidate = stripRepeatedTrailingExt(candidate, rawCleanExt)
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
