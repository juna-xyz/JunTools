import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { DownloadRequest, MediaPlatform, TerminalOs } from '../../src/core/ytdlp-builder'
import { loadCore } from './load.ts'

const { buildYtDlpCommand, COOKIE_BROWSERS, DEFAULT_REQUEST, SUBTITLE_LANGS, validateMediaUrl } =
  await loadCore<typeof import('../../src/core/ytdlp-builder')>('ytdlp-builder.ts')

const SYSTEMS: TerminalOs[] = ['windows', 'unix', 'android']
const TO_MP4 = "--merge-output-format mp4 --recode-video mp4 --ppa 'VideoConvertor:-vf format=yuv420p,crop'"

/** The command, or the names of the refused fields. `unknown` lets a test pass values the page cannot. */
function build(changes: Partial<Record<keyof DownloadRequest, unknown>>, os: TerminalOs = 'unix'): string | string[] {
  const request = { ...DEFAULT_REQUEST, url: 'https://youtu.be/abc', ...changes } as DownloadRequest
  const result = buildYtDlpCommand(request, os)
  return result.ok ? result.command : Object.keys(result.errors)
}

function command(changes: Partial<Record<keyof DownloadRequest, unknown>>, os?: TerminalOs): string {
  const result = build(changes, os)
  assert.equal(typeof result, 'string', `refused: ${String(result)}`)
  return result as string
}

const ACCEPTED: Record<string, MediaPlatform> = {
  'https://youtu.be/dQw4w9WgXcQ': 'youtube',
  'https://youtu.be/dQw4w9WgXcQ?si=AbC_12-x': 'youtube',
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ': 'youtube',
  'https://m.youtube.com/shorts/abc_-123': 'youtube',
  'https://music.youtube.com/watch?v=abc': 'youtube',
  'https://www.instagram.com/reel/C1a2b3/?igsh=MzRlODBiNWFlZA==': 'instagram',
  'https://instagram.com/p/C1/': 'instagram',
  'https://www.tiktok.com/@user.name/video/7300000000000000000': 'tiktok',
  'https://vm.tiktok.com/ZMabc/': 'tiktok',
  'https://vt.tiktok.com/ZSabc/': 'tiktok',
  'https://www.facebook.com/watch/?v=123': 'facebook',
  'https://fb.watch/abc/': 'facebook',
  'https://m.facebook.com/story.php?id=1': 'facebook',
  'https://www.facebook.com/share/v/1AbC/': 'facebook',
  'https://vimeo.com/76979871': 'other',
  'https://x.com/a/status/1?s=20': 'other',
  'https://example.co.id/v%20ideo.mp4': 'other',
}

const NOT_A_FULL_LINK = [
  '', 'abc', 'youtu.be/abc', '//youtu.be/abc', 'https:youtu.be/abc', 'https:/youtu.be/abc', 'https://', 'https:///abc',
  'http://youtu.be/abc', 'ftp://a.com/x', 'javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x', 'ytsearch:abc',
]
const OPTIONS_IN_DISGUISE = ['-https://youtu.be/abc', '--exec=ls', '-o https://youtu.be/a', '-U', 'https://-a.com/x']
const PRIVATE_ADDRESSES = [
  'https://localhost/x', 'https://localhost./x', 'https://foo.localhost/x', 'https://intranet/x', 'https://router.local/x',
  'https://db.internal/x', 'https://nas.lan/x', 'https://x.home.arpa/x', 'https://127.0.0.1/x', 'https://127.1/x',
  'https://2130706433/', 'https://0x7f.1/', 'https://0177.0.0.1/', 'https://１２７.0.0.1/', 'https://0.0.0.0/',
  'https://10.0.0.5/', 'https://100.64.0.1/', 'https://169.254.169.254/latest', 'https://172.16.0.1/', 'https://192.168.1.1/',
  'https://[::1]/x', 'https://[fe80::1]/',
]
const LOGINS_AND_PORTS = [
  'https://user@youtu.be/abc', 'https://user:pw@youtu.be/abc', 'https://youtube.com@evil.com/', 'https://youtu.be\\@evil.com/',
  'https://youtu.be:8443/abc',
]
const SHELL_TEXT = [
  ';ls', ';rm -rf /', '$(whoami)', '${HOME}', '`id`', "'", "';ls;'", '"', '|ls', '&&ls', '&ls', '>b', '<b', '\\b', ' b', '!b',
  '{a,b}', '[a]', '^b', '\nls', '\r\nls', '\tls', '\u0000b', '\u001bb', '\u007fb', '\u0085b', '\u00a0ls', '\u2028ls',
  // PowerShell reads curly quotes as straight ones
  '\u2018', '\u2019;ls;\u2019', '\u201b', '\u201c', '\u200bb', '\u202eb',
].map((text) => `https://youtu.be/abc${text}`)

test('accepts links and names their site', () => {
  for (const [url, platform] of Object.entries(ACCEPTED)) {
    assert.deepEqual(validateMediaUrl(url), { ok: true, url, platform })
  }
})

test('tidies up a link without changing where it leads', () => {
  const tidied: [string, string][] = [
    ['  https://youtu.be/abc \n', 'https://youtu.be/abc'],
    ['HTTPS://YouTu.be/abc', 'https://youtu.be/abc'],
    ['https://vimeo.com/é', 'https://vimeo.com/%C3%A9'],
  ]
  for (const [typed, url] of tidied) {
    const result = validateMediaUrl(typed)
    assert.equal(result.ok && result.url, url)
  }
})

test('a look-alike domain gets no badge', () => {
  for (const url of ['https://youtube.com.evil.com/x', 'https://notyoutube.com/x', 'https://evil.com/youtube.com', 'https://faketiktok.com/x']) {
    const result = validateMediaUrl(url)
    assert.equal(result.ok && result.platform, 'other', url)
  }
})

test('refuses a dangerous link and then makes no command for any system', () => {
  const refused = [
    ...NOT_A_FULL_LINK, ...OPTIONS_IN_DISGUISE, ...PRIVATE_ADDRESSES, ...LOGINS_AND_PORTS, ...SHELL_TEXT,
    `https://youtu.be/${'a'.repeat(3000)}`,
  ]
  for (const url of refused) {
    const name = JSON.stringify(url).slice(0, 80)
    const result = validateMediaUrl(url)
    assert.equal(result.ok, false, name)
    assert.ok(!result.ok && result.error, `${name} needs an explanation`)
    for (const os of SYSTEMS) assert.deepEqual(build({ url }, os), ['url'], `${name} on ${os}`)
  }
})

test('offers a shorter link only when an & was the single problem', () => {
  const suggestion = (url: string) => {
    const result = validateMediaUrl(url)
    return result.ok ? 'accepted' : result.suggestion
  }
  const shortened: [string, string][] = [
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1&index=2', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
    ['https://m.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ'],
    ['https://www.tiktok.com/@a/video/73?is_from_webapp=1&sender_device=pc', 'https://www.tiktok.com/@a/video/73?is_from_webapp=1'],
    ['https://www.facebook.com/watch/?ref=saved&v=123', 'https://www.facebook.com/watch/?v=123'],
  ]
  for (const [url, short] of shortened) assert.equal(suggestion(url), short)
  for (const url of [
    'https://youtu.be/abc&&ls;', "https://www.youtube.com/watch?v=a&b='", 'https://youtu.be/$(id)&a',
    'https://127.0.0.1/?v=1&b=2', 'https://vimeo.com/1?a=1&b=2',
  ]) assert.equal(suggestion(url), undefined, url)
})

test('video commands', () => {
  const link = "-- 'https://youtu.be/abc'"
  assert.equal(command({}), `yt-dlp --no-playlist -P '~/Downloads' -S 'vcodec:h264,res:720,acodec:aac' ${TO_MP4} ${link}`)
  assert.equal(command({}, 'windows'), command({}))
  assert.match(command({}, 'android'), / -P '\/sdcard\/Download' /)
  assert.match(command({ videoPreset: 'fullhd' }), / -S 'vcodec:h264,res:1080,acodec:aac' /)
  assert.match(command({ videoPreset: 'hemat' }), / -S 'vcodec:h264,res:480,acodec:aac' /)
  assert.equal(command({ videoPreset: 'best' }), `yt-dlp --no-playlist -P '~/Downloads' ${TO_MP4} ${link}`)
})

test('every video command ends in MP4, because any site can hand out a single WebM, MKV or FLV', () => {
  for (const url of Object.keys(ACCEPTED)) {
    for (const os of SYSTEMS) {
      for (const videoPreset of ['wa', 'fullhd', 'hemat', 'best']) {
        assert.equal(command({ url, videoPreset }, os).split(TO_MP4).length, 2, `${url} ${videoPreset} ${os}`)
      }
    }
    assert.doesNotMatch(command({ url, mode: 'mp3' }).split(' -- ')[0], /mp4|recode|ppa/)
  }
})

test('audio commands', () => {
  assert.equal(
    command({ mode: 'mp3' }),
    "yt-dlp --no-playlist -P '~/Downloads' -x --audio-format mp3 --audio-quality 192K -- 'https://youtu.be/abc'",
  )
  assert.match(command({ mode: 'mp3', mp3Quality: '320' }), / --audio-quality 320K /)
  assert.doesNotMatch(command({ mode: 'mp3', subtitles: 'id' }), /sub/)
})

test('advanced options', () => {
  assert.match(command({ start: '0:10', end: '1:00:30' }), / --download-sections '\*0:10-1:00:30' /)
  assert.match(command({ start: '1:00' }), / --download-sections '\*1:00-inf' /)
  assert.match(command({ end: '0:30' }), / --download-sections '\*0:00-0:30' /)
  assert.match(command({ embedInfo: true }), / --embed-thumbnail --add-metadata /)
  assert.match(command({ subtitles: 'id,en' }), / --write-subs --write-auto-subs --sub-langs 'id,en' /)
  assert.match(command({ cookies: 'firefox' }), / --cookies-from-browser firefox /)
  assert.doesNotMatch(command({ cookies: 'firefox' }, 'android'), /cookies/)
})

test('refuses values outside the lists', () => {
  assert.deepEqual(build({ start: '0:30', end: '0:10' }), ['time'])
  assert.deepEqual(build({ start: "0:10' ; ls" }), ['time'])
  for (const changes of [
    { videoPreset: "x'" }, { videoPreset: 'constructor' }, { mode: 'exe' }, { mode: 'mp3', mp3Quality: '192K;ls' },
    { subtitles: "id';ls" }, { cookies: 'chrome;ls' }, { cookies: 'constructor' },
  ]) assert.deepEqual(build(changes), ['options'], JSON.stringify(changes))
})

test('a typed name reaches the command only as safe characters', () => {
  const names: [string, string][] = [
    ['liburan bali', 'liburan-bali'],
    ['a.mp4', 'a'],
    ["x'; rm -rf / #", 'x-rm-rf'],
    ['%(title)s', 'titles'],
    ['--exec ls', 'exec-ls'],
    ['../../etc/passwd', 'passwd'],
    ['a\nb', 'ab'],
    ['$(id)', 'id'],
    ['CON', 'file-CON'],
    ['日本語', 'video'],
  ]
  for (const [typed, saved] of names) {
    assert.equal(/ -o '([^']*)' /.exec(command({ fileName: typed }))?.[1], `${saved}.%(ext)s`, JSON.stringify(typed))
  }
  assert.doesNotMatch(command({ fileName: '   ' }), / -o /)
})

test('every combination is one line whose only quotes are the pairs around our own values', () => {
  const quotedOrPlain = /^(?:[A-Za-z0-9 -]|'[^']*')+$/
  let combinations = 0
  for (const url of Object.keys(ACCEPTED))
    for (const os of SYSTEMS)
      for (const mode of ['mp4', 'mp3'])
        for (const videoPreset of ['wa', 'fullhd', 'hemat', 'best'])
          for (const embedInfo of [true, false])
            for (const subtitles of [null, ...SUBTITLE_LANGS])
              for (const cookies of [null, ...COOKIE_BROWSERS])
                for (const start of ['', '0:05'])
                  for (const fileName of ['', "a'b\u2019$(x)"]) {
                    const line = build({ url, mode, videoPreset, embedInfo, subtitles, cookies, start, fileName }, os)
                    combinations += 1
                    if (typeof line === 'string' && /^[\x20-\x7e]+$/.test(line) && quotedOrPlain.test(line) && line.endsWith(` -- '${url}'`)) continue
                    assert.fail(`${os}: ${JSON.stringify(line)}`)
                  }
  assert.ok(combinations > 90_000)
})
