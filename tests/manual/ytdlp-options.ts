// Feeds the generated commands to yt-dlp's own option parser and format choice. Nothing is downloaded.
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import type { DownloadRequest, TerminalOs } from '../../src/core/ytdlp-builder'
import { loadCore } from '../unit/load.ts'

const { buildYtDlpCommand, COOKIE_BROWSERS, DEFAULT_REQUEST, SUBTITLE_LANGS } =
  await loadCore<typeof import('../../src/core/ytdlp-builder')>('ytdlp-builder.ts')

const cases: { command: string; url: string; tag?: string }[] = []

function add(changes: Partial<DownloadRequest>, os: TerminalOs = 'unix', tag?: string): void {
  const request = { ...DEFAULT_REQUEST, url: 'https://youtu.be/dQw4w9WgXcQ?si=a', ...changes }
  const result = buildYtDlpCommand(request, os)
  if (!result.ok) throw new Error(JSON.stringify(result))
  cases.push({ command: result.command, url: request.url, tag })
}

for (const videoPreset of ['wa', 'fullhd', 'hemat', 'best'] as const) add({ videoPreset }, 'unix', videoPreset)
for (const url of ['https://youtu.be/dQw4w9WgXcQ', 'https://vimeo.com/76979871'])
  for (const os of ['windows', 'unix', 'android'] as const)
    for (const mode of ['mp4', 'mp3'] as const)
      for (const mp3Quality of ['128', '192', '320'] as const)
        for (const embedInfo of [true, false])
          for (const subtitles of [null, ...SUBTITLE_LANGS])
            for (const cookies of [null, ...COOKIE_BROWSERS])
              for (const start of ['', '1:05:00'])
                for (const fileName of ['', 'x y'])
                  add({ url, mode, mp3Quality, embedInfo, subtitles, cookies, start, fileName }, os)

const checker = spawnSync('python3', [join(import.meta.dirname, 'ytdlp_options.py')], {
  input: JSON.stringify(cases),
  stdio: ['pipe', 'inherit', 'inherit'],
  maxBuffer: Infinity,
})
process.exitCode = checker.status ?? 1
