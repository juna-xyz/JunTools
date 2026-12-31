// Runs the exact commands of the page in a real shell, with the real yt-dlp and ffmpeg, against the files of
// make-lab.sh on this machine. Every run gets its own temporary home folder.
import { execFileSync, spawn } from 'node:child_process'
import { createReadStream, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import type { DownloadRequest } from '../../src/core/ytdlp-builder'
import { loadCore } from '../unit/load.ts'

const shell = process.argv[2] === 'zsh' ? 'zsh' : 'bash'
const { buildYtDlpCommand, DEFAULT_REQUEST } =
  await loadCore<typeof import('../../src/core/ytdlp-builder')>('ytdlp-builder.ts')

const TYPES: Record<string, string> = {
  '.flv': 'video/x-flv', '.m3u8': 'application/vnd.apple.mpegurl', '.m4s': 'video/iso.segment', '.mkv': 'video/x-matroska',
  '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.mpd': 'application/dash+xml', '.ts': 'video/mp2t', '.webm': 'video/webm',
}
const server = createServer((request, response) => {
  const file = join(import.meta.dirname, '../../node_modules/.cache/lab', normalize(new URL(request.url ?? '/', 'http://x').pathname))
  const size = statSync(file, { throwIfNoEntry: false })?.size
  if (size === undefined) return void response.writeHead(404).end()
  const range = /bytes=(\d+)-(\d*)/.exec(request.headers.range ?? '')
  const start = Number(range?.[1] ?? 0)
  const end = Math.min(Number(range?.[2] || size - 1), size - 1)
  response.writeHead(range ? 206 : 200, {
    'Accept-Ranges': 'bytes',
    'Content-Length': end - start + 1,
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    ...(range && { 'Content-Range': `bytes ${start}-${end}/${size}` }),
  })
  if (request.method === 'HEAD') return void response.end()
  createReadStream(file, { start, end }).pipe(response)
})
await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
const local = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

interface Result {
  name: string
  ext: string
  video?: string
  audio?: string
  height?: number
  pixels?: string
  bitrate?: number
  seconds: number
}
type Wanted = Partial<Result> & { tolerance?: number }

const MP4: Wanted = { ext: 'mp4', video: 'h264', audio: 'aac', height: 720, seconds: 8 }
/** Converted by yt-dlp; which encoder it is depends on the ffmpeg of this machine. */
const CONVERTED: Wanted = { ext: 'mp4', audio: 'aac', pixels: 'yuv420p', height: 720, seconds: 8 }
const MP3: Wanted = { ext: 'mp3', audio: 'mp3', seconds: 8 }

/** Name, file, options of the page, and what must arrive in the Downloads folder. */
const cases: [string, string, Partial<DownloadRequest>, Wanted][] = [
  ['MP4 file', 'single.mp4', {}, MP4],
  ['TikTok LIVE is FLV', 'single.flv', { url: 'https://www.tiktok.com/@nama/live' }, CONVERTED],
  ['TikTok LIVE, best', 'single.flv', { url: 'https://www.tiktok.com/@nama/live', videoPreset: 'best' }, CONVERTED],
  ['MKV', 'single.mkv', {}, CONVERTED],
  ['WebM VP9', 'vp9.webm', {}, CONVERTED],
  ['WebM VP8', 'vp8.webm', {}, CONVERTED],
  ['WebM VP8, odd size', 'odd8.webm', {}, { ...CONVERTED, seconds: 4 }],
  ['WebM 4:4:4, odd size', 'odd444.webm', {}, { ...CONVERTED, seconds: 4 }],
  ['HLS', 'hls/video.m3u8', {}, MP4],
  ['DASH, WhatsApp', 'dash/video.mpd', {}, MP4],
  ['DASH, Full HD', 'dash/video.mpd', { videoPreset: 'fullhd' }, { ...MP4, height: 1080 }],
  ['DASH, 480', 'dash/video.mpd', { videoPreset: 'hemat' }, { ...MP4, height: 480 }],
  ['DASH, best', 'dash/video.mpd', { videoPreset: 'best' }, { ext: 'mp4', video: 'vp9', audio: 'opus', height: 1080 }],
  ['MP3 192 from WebM', 'vp9.webm', { mode: 'mp3' }, { ...MP3, bitrate: 192_000 }],
  ['MP3 320 from MP4', 'single.mp4', { mode: 'mp3', mp3Quality: '320', embedInfo: true, fileName: 'lagu.mp3' }, { ...MP3, bitrate: 320_000, name: 'lagu.mp3' }],
  ['part of a WebM, named', 'vp9.webm', { start: '0:02', end: '0:06', fileName: 'liburan bali' }, { name: 'liburan-bali.mp4', seconds: 4, tolerance: 2.2 }],
  ['only sound', 'lagu.mp3', {}, { seconds: 8 }],
]

function inspect(file: string, name: string): Result {
  const fields = 'stream=codec_type,codec_name,height,pix_fmt,bit_rate:format=duration'
  const found = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', fields, '-of', 'json', file], { encoding: 'utf8' })) as {
    streams: { codec_type: string; codec_name: string; height?: number; pix_fmt?: string; bit_rate?: string }[]
    format: { duration: string }
  }
  const video = found.streams.find((stream) => stream.codec_type === 'video')
  const audio = found.streams.find((stream) => stream.codec_type === 'audio')
  return {
    name, ext: extname(name).slice(1), video: video?.codec_name, audio: audio?.codec_name, height: video?.height,
    pixels: video?.pix_fmt, bitrate: Number(audio?.bit_rate), seconds: Number(found.format.duration),
  }
}

async function run([title, file, changes, wanted]: (typeof cases)[number]): Promise<void> {
  const url = changes.url ?? `https://media.example.com/${file}`
  const made = buildYtDlpCommand({ ...DEFAULT_REQUEST, ...changes, url }, 'unix')
  if (!made.ok) throw new Error(`${title}: ${JSON.stringify(made)}`)
  const home = mkdtempSync(join(tmpdir(), 'juntools-lab-'))
  mkdirSync(join(home, 'Downloads'))
  // The page only accepts public links, so the address of this machine takes the place of the link here
  const child = spawn(shell, [shell === 'zsh' ? '-f' : '--norc', '-c', made.command.replace(url, `${local}/${file}`)], {
    cwd: home,
    env: { HOME: home, XDG_CONFIG_HOME: home, PATH: process.env.PATH, LANG: 'C.UTF-8' },
  })
  let output = ''
  child.stdout.on('data', (text) => (output += text))
  child.stderr.on('data', (text) => (output += text))
  const code = await new Promise((done) => child.on('close', done))

  const problems: string[] = []
  const names = readdirSync(join(home, 'Downloads'))
  if (code !== 0 || names.length !== 1) problems.push(`exit ${code}, files: ${names.join(', ') || 'none'}`, output.trim().split('\n').at(-1) ?? '')
  else {
    const result = inspect(join(home, 'Downloads', names[0]), names[0])
    const { seconds, tolerance = 0.3, ...exact } = wanted
    for (const [key, value] of Object.entries(exact)) {
      const got = result[key as keyof Result]
      if (got !== value) problems.push(`${key}: ${got}, not ${value}`)
    }
    if (seconds !== undefined && Math.abs(result.seconds - seconds) > tolerance) problems.push(`${result.seconds} s, not ${seconds} s`)
  }
  if (problems.length > 0) process.exitCode = 1
  console.log(problems.length > 0 ? 'FAIL' : 'PASS', shell, title, problems.join('; '))
  rmSync(home, { recursive: true, force: true })
}

const queue = [...cases]
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await run(next)
  }),
)
server.closeAllConnections()
server.close()
