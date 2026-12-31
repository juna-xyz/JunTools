// Every shell must hand yt-dlp exactly the same arguments. A stand-in for yt-dlp writes down what it receives.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DownloadRequest } from '../../src/core/ytdlp-builder'
import { loadCore } from '../unit/load.ts'

const { buildYtDlpCommand, DEFAULT_REQUEST } =
  await loadCore<typeof import('../../src/core/ytdlp-builder')>('ytdlp-builder.ts')

const links = [
  'https://youtu.be/dQw4w9WgXcQ?si=a', 'https://vimeo.com/76979871', 'https://example.co.id/v%20ideo.mp4?x=1#t=(2)',
  'https://www.tiktok.com/@user.name/video/73',
]
const requests: Partial<DownloadRequest>[] = [
  {},
  { videoPreset: 'best' },
  { videoPreset: 'fullhd', start: '0:10', end: '1:05:00' },
  { mode: 'mp3', fileName: 'lagu %(id)s $HOME' },
  { fileName: 'liburan bali', embedInfo: true, subtitles: 'id,en', cookies: 'edge' },
  { end: '0:30', fileName: '-x' },
]
const commands = links.flatMap((url) =>
  (['windows', 'android'] as const).flatMap((os) =>
    requests.map((changes) => {
      const result = buildYtDlpCommand({ ...DEFAULT_REQUEST, url, ...changes }, os)
      if (!result.ok) throw new Error(JSON.stringify(result))
      return result.command
    }),
  ),
)

const dir = mkdtempSync(join(tmpdir(), 'juntools-shells-'))
writeFileSync(join(dir, 'yt-dlp'), '#!/bin/sh\n{ printf "%s\\037" "$@"; printf "\\n"; } >> "$ARGUMENT_LOG"\n', { mode: 0o755 })
writeFileSync(join(dir, 'all.sh'), `${commands.join('\n')}\n`)
writeFileSync(join(dir, 'all.ps1'), `${commands.join('\n')}\n`)

const powershell = (passing: string) => [
  '-NoLogo', '-NoProfile', '-NonInteractive', '-Command', `$PSNativeCommandArgumentPassing='${passing}'; . '${dir}/all.ps1'`,
]
const shells: [string, string, string[]][] = [
  ['bash', 'bash', ['--norc', `${dir}/all.sh`]],
  ['zsh', 'zsh', ['-f', `${dir}/all.sh`]],
  ['PowerShell 7', 'pwsh', powershell('Standard')],
  ['PowerShell, passing arguments like Windows 5.1', 'pwsh', powershell('Legacy')],
]

// What the page means: single quotes around a value, and nothing else that is special
const wanted = commands.map((command) =>
  [...command.matchAll(/'([^']*)'|[^ ']+/g)].map((match) => match[1] ?? match[0]).slice(1),
)
shells.forEach(([name, program, args], index) => {
  const log = join(dir, `log${index}`)
  const run = spawnSync(program, args, {
    encoding: 'utf8',
    env: { PATH: `${dir}:${process.env.PATH}`, HOME: dir, ARGUMENT_LOG: log, POWERSHELL_TELEMETRY_OPTOUT: '1' },
  })
  if (run.error) return console.log('SKIP', name, '(not installed)')
  const received = readFileSync(log, 'utf8').trimEnd().split('\n').map((line) => line.split('\x1f').slice(0, -1))
  const different = wanted.filter((list, i) => JSON.stringify(list) !== JSON.stringify(received[i])).length
  const ok = received.length === wanted.length && different === 0 && !run.stderr
  if (!ok) process.exitCode = 1
  console.log(ok ? 'PASS' : 'FAIL', name, `${received.length}/${wanted.length} commands, ${different} different`, run.stderr.slice(0, 200))
})
rmSync(dir, { recursive: true, force: true })
