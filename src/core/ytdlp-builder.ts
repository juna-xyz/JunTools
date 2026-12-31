import { formatClock, parseClockRange } from './clock'
import { sanitizeFilename } from './filename'
import { tr } from './locale'
import { isValidHostname } from './net/validators'

/**
 * Builds the one-line `yt-dlp` command of the media downloader. Nothing is fetched here: the user runs
 * the command in their own terminal.
 *
 * SECURITY INVARIANT (same as `net/script-generator.ts`): every value passes a strict allow-list first,
 * and if a single one fails there is no command at all. The allow-lists have no quote character, so
 * nothing can end the single-quoted strings, which PowerShell, Bash and Zsh all take literally.
 */

export type MediaPlatform = 'youtube' | 'instagram' | 'tiktok' | 'facebook' | 'other'
/** `unix` covers macOS and Linux. */
export type TerminalOs = 'windows' | 'unix' | 'android'

const PLATFORM_DOMAINS: ReadonlyArray<readonly [MediaPlatform, readonly string[]]> = [
  ['youtube', ['youtube.com', 'youtu.be']],
  ['instagram', ['instagram.com']],
  ['tiktok', ['tiktok.com']],
  ['facebook', ['facebook.com', 'fb.watch']],
]

const MAX_URL_LENGTH = 2048
/** What a pasted link may contain: URL characters without shell meaning, and letters of any script. */
const PASTED_LINK = /^[\p{L}\p{M}\p{N}._~:/?#@+,=%()*-]+$/u
/** The only characters that ever reach a command inside quotes. */
const COMMAND_TEXT = /^[A-Za-z0-9._~:/?#@+,=%()*-]+$/
/** Names that resolve inside the user's own network. */
const LOCAL_NAME = /\.(?:localhost|local|localdomain|internal|intranet|lan|home|corp|arpa)$/

export type MediaUrlResult =
  | { ok: true; url: string; platform: MediaPlatform }
  /** `suggestion`: the same link without its extra parameters, when only an `&` was in the way. */
  | { ok: false; error: string; suggestion?: string }

function detectPlatform(hostname: string): MediaPlatform {
  const match = PLATFORM_DOMAINS.find(([, domains]) =>
    domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`)),
  )
  return match ? match[0] : 'other'
}

/** Links copied from the address bar carry tracking after an `&`; the video itself comes before it or in `v`. */
function withoutExtraParameters(link: string): string | undefined {
  if (!PASTED_LINK.test(link.replaceAll('&', ''))) return undefined
  const [base, query = ''] = link.split('?', 2)
  const video = /(?:^|&)(v=[\w-]+)/.exec(query)?.[1]
  const shortened = validateMediaUrl(video ? `${base}?${video}` : link.slice(0, link.indexOf('&')))
  return shortened.ok && shortened.platform !== 'other' ? shortened.url : undefined
}

export function validateMediaUrl(raw: string): MediaUrlResult {
  const link = raw.trim()
  if (!/^https:\/\/[^/]/i.test(link)) {
    return {
      ok: false,
      error: tr(
        'Tempel link lengkap yang diawali https://, tanpa teks lain.',
        'Paste a full link that starts with https://, without other text.',
      ),
    }
  }
  if (!PASTED_LINK.test(link)) {
    return {
      ok: false,
      error: tr(
        'Link ini berisi karakter yang bisa disalahgunakan di terminal (spasi, tanda petik, ; & | $ dan sejenisnya), jadi perintahnya tidak dibuat. Salin ulang lewat tombol Bagikan di aplikasinya.',
        'This link contains characters that can be abused in a terminal (spaces, quotes, ; & | $ and similar), so no command is made. Copy it again with the Share button of the app.',
      ),
      suggestion: link.includes('&') ? withoutExtraParameters(link) : undefined,
    }
  }

  const url = URL.canParse(link) ? new URL(link) : null
  if (
    !url ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.href.length > MAX_URL_LENGTH ||
    !COMMAND_TEXT.test(url.href)
  ) {
    return {
      ok: false,
      error: tr('Link ini tidak valid. Salin ulang dari aplikasi atau situsnya.', 'This link is not valid. Copy it again from the app or site.'),
    }
  }
  // Refuses every IP address as well: the parser has already turned forms like 0x7f.1 into 127.0.0.1
  if (!isValidHostname(url.hostname) || LOCAL_NAME.test(url.hostname)) {
    return {
      ok: false,
      error: tr(
        'Alamat IP dan alamat jaringan lokal tidak didukung. Pakai link dari situs publik.',
        'IP addresses and local network addresses are not supported. Use a link from a public site.',
      ),
    }
  }
  return { ok: true, url: url.href, platform: detectPlatform(url.hostname) }
}

/**
 * Sort orders rather than `[height<=720]` filters: `res` is the shorter side, so upright videos keep
 * their quality, and a site without H.264 still gives a video instead of an error.
 */
const VIDEO_SORT = {
  wa: 'vcodec:h264,res:720,acodec:aac',
  fullhd: 'vcodec:h264,res:1080,acodec:aac',
  hemat: 'vcodec:h264,res:480,acodec:aac',
  best: null,
} as const

/**
 * YouTube, Instagram, TikTok and Facebook always have an MP4; another site may only have a WebM or MKV.
 * `--remux-video` would leave a broken MP4 behind for VP8, so the video is converted. H.264 refuses odd
 * sizes and phones only play 4:2:0 colour: `crop` without numbers rounds the size down to even.
 */
const CONVERT_TO_MP4 = ['--recode-video', 'mp4', '--ppa', "'VideoConvertor:-vf format=yuv420p,crop'"]

const MP3_BITRATE = { '128': '128K', '192': '192K', '320': '320K' } as const

export const SUBTITLE_LANGS = ['id', 'en', 'id,en'] as const
export const COOKIE_BROWSERS = ['chrome', 'edge', 'firefox', 'safari', 'brave', 'opera'] as const

/** Used when nothing of a typed name survives the clean-up. */
export const FALLBACK_NAME = { mp4: 'video', mp3: 'audio' } as const

export type VideoPreset = keyof typeof VIDEO_SORT
export type Mp3Quality = keyof typeof MP3_BITRATE

export interface DownloadRequest {
  url: string
  mode: 'mp4' | 'mp3'
  videoPreset: VideoPreset
  mp3Quality: Mp3Quality
  /** Part of the video as typed: `MM:SS`, `HH:MM:SS` or empty. */
  start: string
  end: string
  embedInfo: boolean
  subtitles: (typeof SUBTITLE_LANGS)[number] | null
  cookies: (typeof COOKIE_BROWSERS)[number] | null
  /** Empty: yt-dlp names the file after the title. */
  fileName: string
}

export const DEFAULT_REQUEST: DownloadRequest = {
  url: '',
  mode: 'mp4',
  videoPreset: 'wa',
  mp3Quality: '192',
  start: '',
  end: '',
  embedInfo: false,
  subtitles: null,
  cookies: null,
  fileName: '',
}

export type CommandResult =
  | { ok: true; command: string }
  | { ok: false; errors: { url?: string; time?: string; options?: string } }

function quote(value: string): string {
  if (!COMMAND_TEXT.test(value)) throw new Error('Unsafe command argument')
  return `'${value}'`
}

function hasValidOptions(request: DownloadRequest): boolean {
  return (
    (request.mode === 'mp4' || request.mode === 'mp3') &&
    Object.hasOwn(VIDEO_SORT, request.videoPreset) &&
    Object.hasOwn(MP3_BITRATE, request.mp3Quality) &&
    (request.subtitles === null || SUBTITLE_LANGS.includes(request.subtitles)) &&
    (request.cookies === null || COOKIE_BROWSERS.includes(request.cookies))
  )
}

export function buildYtDlpCommand(request: DownloadRequest, os: TerminalOs): CommandResult {
  const link = validateMediaUrl(request.url)
  const range = parseClockRange(request.start, request.end)
  const validOptions = hasValidOptions(request)
  if (!link.ok || !range.ok || !validOptions) {
    return {
      ok: false,
      errors: {
        ...(!link.ok && { url: link.error }),
        ...(!range.ok && { time: range.error }),
        ...(!validOptions && { options: tr('Pilihan tidak dikenal.', 'Unknown option.') }),
      },
    }
  }

  // yt-dlp itself resolves `~`, so the folder is the same in every shell
  const args = ['yt-dlp', '--no-playlist', '-P', quote(os === 'android' ? '/sdcard/Download' : '~/Downloads')]

  if (request.mode === 'mp3') {
    args.push('-x', '--audio-format', 'mp3', '--audio-quality', MP3_BITRATE[request.mp3Quality])
  } else {
    const sort = VIDEO_SORT[request.videoPreset]
    if (sort) args.push('-S', quote(sort))
    args.push('--merge-output-format', 'mp4')
    if (link.platform === 'other') args.push(...CONVERT_TO_MP4)
    if (request.subtitles) {
      args.push('--write-subs', '--write-auto-subs', '--sub-langs', quote(request.subtitles))
    }
  }
  if (range.start > 0 || range.end !== null) {
    args.push('--download-sections', quote(`*${formatClock(range.start)}-${range.end === null ? 'inf' : formatClock(range.end)}`))
  }
  if (request.embedInfo) args.push('--embed-thumbnail', '--add-metadata')
  // Termux cannot read the cookies of Android browsers
  if (request.cookies && os !== 'android') args.push('--cookies-from-browser', request.cookies)
  if (request.fileName.trim()) {
    const file = sanitizeFilename(request.fileName, request.mode, { cliSafe: true, fallbackBase: FALLBACK_NAME[request.mode] })
    args.push('-o', quote(file.replace(/mp[34]$/, '%(ext)s')))
  }
  args.push('--', quote(link.url))

  return { ok: true, command: args.join(' ') }
}
