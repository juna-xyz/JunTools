/**
 * Platform detection & cross-OS ergonomics helpers (macOS Finder, shortcuts, system junk filters).
 */

const SYSTEM_JUNK_NAMES = new Set([
  '__macosx',
  '.ds_store',
  '.appledouble',
  '.apdisk',
  '.documentrevisions-v100',
  '.fseventsd',
  '.spotlight-v100',
  '.temporaryitems',
  '.trashes',
  '.volumeicon.icns',
  'icon\r', // Finder's custom folder icon really ends in a carriage return
  'thumbs.db',
  'ehthumbs.db',
  'ehthumbs_vista.db',
  'desktop.ini',
  '$recycle.bin',
  'system volume information',
])

/**
 * Detects desktop macOS (Safari, Chrome, Arc, Firefox on Mac) while excluding iPhone/iPad/iPod
 * so keyboard shortcut labels show `⌘V` on macOS and `Ctrl+V` on Windows/Linux.
 */
export function isMacOs(userAgent?: string, platform?: string): boolean {
  const ua =
    userAgent !== undefined
      ? userAgent
      : typeof navigator !== 'undefined'
        ? navigator.userAgent || ''
        : ''
  const plat =
    platform !== undefined
      ? platform
      : typeof navigator !== 'undefined'
        ? navigator.platform || ''
        : ''

  // Exclude iOS devices (iPhone/iPad/iPod) and iPadOS touch devices reporting Macintosh
  if (/iPhone|iPad|iPod/i.test(ua)) return false
  if (
    userAgent === undefined &&
    platform === undefined &&
    typeof navigator !== 'undefined' &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1 &&
    /Macintosh/i.test(ua)
  ) {
    return false
  }

  return /Mac|Macintosh|MacIntel|MacPPC|Mac68K/i.test(plat || ua)
}

/**
 * Returns the platform-native paste shortcut label (`⌘V` on macOS, `Ctrl+V` elsewhere).
 */
export function getPasteShortcutLabel(): '⌘V' | 'Ctrl+V' {
  return isMacOs() ? '⌘V' : 'Ctrl+V'
}

/**
 * Returns true if the given filename or relative path represents a hidden OS metadata/junk file
 * commonly dragged from macOS Finder or Windows Explorer (`.DS_Store`, `._*`, `Thumbs.db`, `__MACOSX`).
 */
export function isSystemJunkFile(pathOrName: string): boolean {
  return pathOrName
    .split(/[/\\]/)
    .some((segment) => segment.startsWith('._') || SYSTEM_JUNK_NAMES.has(segment.toLowerCase()))
}

/**
 * Filters out OS metadata junk (`.DS_Store`, `._*`, `Thumbs.db`, `__MACOSX`) when dropped
 * alongside real user files (common on macOS Finder drags). If only junk files were selected,
 * returns the original array so the tool's validator displays clear feedback instead of failing silently.
 */
export function filterMixedSystemJunk(files: readonly File[]): File[] {
  const nonJunk = files.filter((file) => !isSystemJunkFile(file.name))
  return nonJunk.length > 0 ? nonJunk : Array.from(files)
}

/** Phones and tablets without a mouse or trackpad. */
export function isTouchOnly(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(hover: none) and (pointer: coarse)').matches
}

/** "Drop images here, or paste with Ctrl+V" becomes "Drop images here". */
export function withoutPasteHint(text: string): string {
  return text.replace(/,? (?:atau tempel|or paste)(?: dengan| with)? (?:Ctrl\+V|⌘V)/, '')
}
