import { Check, ChevronDown, ClipboardPaste, Copy, Film, Music, Send, Smartphone, X } from 'lucide-react'
import { useRef, useState, type ClipboardEvent } from 'react'
import { PrivacyBadge } from '../../components/layout/PrivacyBadge'
import { ToolHeader } from '../../components/layout/ToolHeader'
import { FilenameInput } from '../../components/ui/FilenameInput'
import { PresetChips, type PresetChipOption } from '../../components/ui/PresetChips'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import { announce } from '../../core/announce'
import { detectOs } from '../../core/net/device-profile'
import { useT } from '../../core/preferences'
import {
  buildYtDlpCommand,
  COOKIE_BROWSERS,
  DEFAULT_REQUEST,
  FALLBACK_NAME,
  validateMediaUrl,
  type DownloadRequest,
  type MediaPlatform,
  type Mp3Quality,
  type TerminalOs,
  type VideoPreset,
} from '../../core/ytdlp-builder'
import { AdvancedOptions } from '../junsave/AdvancedOptions'
import { ClockRangeFields } from '../junsave/ClockRangeFields'

const OS_TABS: ReadonlyArray<{ id: TerminalOs; label: string }> = [
  { id: 'windows', label: 'Windows (PowerShell)' },
  { id: 'unix', label: 'macOS / Linux' },
  { id: 'android', label: 'Android (Termux)' },
]

/**
 * One-time setup. YouTube needs a JavaScript runtime since late 2025: winget and Homebrew install Deno
 * together with yt-dlp, everywhere else it has to be asked for (github.com/yt-dlp/yt-dlp/wiki/EJS).
 */
const INSTALL: Record<TerminalOs, { steps: ReadonlyArray<{ label: string; command: string }>; updates: readonly string[] }> = {
  windows: {
    steps: [{ label: 'Windows 10 / 11', command: 'winget install yt-dlp.yt-dlp Gyan.FFmpeg' }],
    updates: ['winget upgrade yt-dlp.yt-dlp'],
  },
  unix: {
    steps: [
      { label: 'macOS (Homebrew)', command: 'brew install yt-dlp ffmpeg' },
      { label: 'Ubuntu / Debian', command: "sudo apt install ffmpeg pipx && pipx install 'yt-dlp[default,deno]'" },
    ],
    updates: ['brew upgrade yt-dlp', 'pipx upgrade yt-dlp'],
  },
  android: {
    steps: [
      { label: 'Termux · 1', command: 'termux-setup-storage' },
      { label: 'Termux · 2', command: "pkg install python ffmpeg deno && pip install -U 'yt-dlp[default]'" },
    ],
    updates: ["pip install -U 'yt-dlp[default]'"],
  },
}

const PLATFORM_NAMES: Record<Exclude<MediaPlatform, 'other'>, string> = {
  youtube: 'YouTube',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  facebook: 'Facebook',
}

const BROWSER_NAMES: Record<(typeof COOKIE_BROWSERS)[number], string> = {
  chrome: 'Chrome',
  edge: 'Edge',
  firefox: 'Firefox',
  safari: 'Safari (Mac)',
  brave: 'Brave',
  opera: 'Opera',
}

const cardClass = 'space-y-3 rounded-lg border border-white/[0.08] bg-[#111216] p-4'
const secondaryButtonClass =
  'inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-md border border-white/[0.12] bg-[#17191F] px-3.5 text-xs font-medium text-zinc-100 transition-colors hover:border-white/[0.24] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]'
const selectClass =
  'min-h-[44px] w-full rounded-md border border-white/[0.10] bg-[#0A0A0C] px-3 text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[38px]'

export default function MediaDownloaderPage() {
  const { pick } = useT()
  const [device] = useState(() => detectOs(navigator.userAgent, navigator.platform, navigator.maxTouchPoints))
  const [os, setOs] = useState<TerminalOs>(() =>
    device === 'android' ? 'android' : device === 'macos' || device === 'linux' ? 'unix' : 'windows',
  )
  const [request, setRequest] = useState<DownloadRequest>(DEFAULT_REQUEST)
  const [copiedText, setCopiedText] = useState<string | null>(null)
  const [notice, setNotice] = useState<'copy' | 'paste' | null>(null)
  const urlInputRef = useRef<HTMLInputElement>(null)
  const copiedTimerRef = useRef<number | undefined>(undefined)

  const update = (partial: Partial<DownloadRequest>) => setRequest((prev) => ({ ...prev, ...partial }))
  const isVideo = request.mode === 'mp4'
  const isEmpty = request.url.trim() === ''
  const link = validateMediaUrl(request.url)
  const result = buildYtDlpCommand(request, os)
  const command = result.ok ? result.command : null
  const errors = result.ok ? {} : result.errors
  const platformName = link.ok
    ? link.platform === 'other'
      ? pick('Situs Lain (yt-dlp)', 'Other Site (yt-dlp)')
      : PLATFORM_NAMES[link.platform]
    : ''

  const videoPresets: readonly PresetChipOption<VideoPreset>[] = [
    { id: 'wa', label: pick('Kirim WA / iPhone', 'WhatsApp / iPhone'), hint: '720p · H.264' },
    { id: 'fullhd', label: 'Full HD', hint: '1080p · H.264' },
    { id: 'hemat', label: pick('Hemat', 'Small'), hint: '480p · H.264' },
    { id: 'best', label: pick('Kualitas Terbaik', 'Best Quality'), hint: pick('sampai 4K · untuk PC', 'up to 4K · for PC') },
  ]
  const audioPresets: readonly PresetChipOption<Mp3Quality>[] = [
    { id: '128', label: pick('Standar', 'Standard'), hint: '128 kbps' },
    { id: '192', label: pick('Jernih', 'Clear'), hint: '192 kbps' },
    { id: '320', label: pick('Maksimal', 'Maximum'), hint: '320 kbps' },
  ]
  const activePreset = isVideo
    ? videoPresets.find((preset) => preset.id === request.videoPreset)
    : audioPresets.find((preset) => preset.id === request.mp3Quality)

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setNotice(null)
      setCopiedText(text)
      announce(pick('Tersalin', 'Copied'))
      window.clearTimeout(copiedTimerRef.current)
      copiedTimerRef.current = window.setTimeout(() => setCopiedText(null), 2000)
    } catch {
      setNotice('copy')
    }
  }

  const pasteLink = async () => {
    try {
      update({ url: (await navigator.clipboard.readText()).trim() })
      setNotice(null)
    } catch {
      // Not supported, or the user declined: the field itself still takes a paste
      setNotice('paste')
      urlInputRef.current?.focus()
    }
  }

  // A text field silently joins pasted lines into one link; keep them, so the check can refuse them
  const keepPastedLines = (event: ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData('text').trim()
    if (!/[\r\n]/.test(text)) return
    event.preventDefault()
    const input = event.currentTarget
    const start = input.selectionStart ?? input.value.length
    const end = input.selectionEnd ?? input.value.length
    const url = input.value.slice(0, start) + text + input.value.slice(end)
    // Leaves the cursor behind the pasted text, as a normal paste does. The field never shows the line breaks
    input.setRangeText(text.replace(/[\r\n]/g, ''), start, end, 'end')
    update({ url })
  }

  const linkForPc = `${link.ok ? `${link.url}\n` : ''}${window.location.origin}/media-downloader`
  const sendLinkToPc = async () => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text: linkForPc })
        return
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return
      }
    }
    await copyText(linkForPc)
  }

  const copyIcon = (text: string | null) =>
    text !== null && copiedText === text ? (
      <Check className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2} aria-hidden="true" />
    ) : (
      <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
    )
  const isCommandCopied = command !== null && copiedText === command
  const copyCommandLabel = isCommandCopied ? pick('Tersalin', 'Copied') : pick('Salin Perintah', 'Copy Command')

  const activeExtras = [
    (request.start.trim() || request.end.trim()) && pick('potong waktu', 'time range'),
    request.embedInfo && pick('cover & info', 'cover & info'),
    isVideo && request.subtitles && 'subtitle',
    request.cookies && pick('login browser', 'browser login'),
    request.fileName.trim() && pick('nama file', 'file name'),
  ].filter(Boolean)

  return (
    <div className={`space-y-6 ${command ? 'pb-24 md:pb-0' : ''}`}>
      <ToolHeader
        suiteName="JunSave"
        categoryLabel={pick('Unduhan', 'Downloads')}
        title={pick('Unduh YT / IG / TT / FB', 'Download YT / IG / TT / FB')}
        description={pick(
          'Tempel link, lalu salin satu perintah. Komputermu yang mengunduh videonya lewat yt-dlp, program gratis tanpa iklan.',
          'Paste a link and copy one command. Your own computer downloads the video with yt-dlp, a free program without ads.',
        )}
        rightSlot={<PrivacyBadge variant="compact" className="hidden sm:inline-flex" />}
      />

      <div className="mx-auto max-w-3xl space-y-4">
        <aside
          data-testid="phone-note"
          className={`space-y-3 rounded-lg border border-amber-500/25 bg-[#111216] p-4 ${device === 'ios' || device === 'android' ? '' : 'md:hidden'}`}
        >
          <p className="flex items-start gap-2.5 text-xs leading-relaxed text-zinc-300">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" strokeWidth={1.5} aria-hidden="true" />
            {pick(
              'Di HP, video tidak langsung terunduh dari halaman ini. Perintahnya dijalankan di terminal laptop/PC, atau di aplikasi Termux kalau HP-mu Android.',
              'On a phone, this page does not download the video directly. The command runs in the terminal of a laptop/PC, or in the Termux app on Android.',
            )}
          </p>
          <button type="button" data-testid="send-to-pc-btn" onClick={() => void sendLinkToPc()} className={`${secondaryButtonClass} w-full sm:w-auto`}>
            {copiedText === linkForPc ? copyIcon(linkForPc) : <Send className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            {copiedText === linkForPc ? pick('Tersalin', 'Copied') : pick('Salin / Kirim Link ke PC', 'Copy / Send Link to PC')}
          </button>
        </aside>

        <section className={cardClass}>
          <label htmlFor="media-url" className="block text-sm font-semibold text-zinc-100">
            {pick('1. Tempel link video', '1. Paste the video link')}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <input
                ref={urlInputRef}
                id="media-url"
                data-testid="media-url"
                type="text"
                inputMode="url"
                value={request.url}
                placeholder="https://youtu.be/…"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={!isEmpty && !link.ok}
                aria-describedby="media-url-status"
                onPaste={keepPastedLines}
                onChange={(event) => update({ url: event.target.value })}
                className="min-h-[48px] w-full rounded-md border border-white/[0.12] bg-[#0A0A0C] pr-12 pl-3.5 font-mono text-sm text-[#F4F4F5] placeholder:text-[#8A8A94] focus:border-[#38BDF8] focus:outline-none sm:min-h-[44px]"
              />
              {!isEmpty && (
                <button
                  type="button"
                  data-testid="media-url-clear"
                  aria-label={pick('Bersihkan link', 'Clear the link')}
                  onClick={() => {
                    update({ url: '' })
                    urlInputRef.current?.focus()
                  }}
                  className="absolute top-1/2 right-0.5 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-zinc-400 hover:text-zinc-100"
                >
                  <X className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                </button>
              )}
            </div>
            <button type="button" data-testid="media-url-paste" onClick={() => void pasteLink()} className={secondaryButtonClass}>
              <ClipboardPaste className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              {pick('Tempel', 'Paste')}
            </button>
          </div>
          <div id="media-url-status" aria-live="polite" className="space-y-2 text-xs leading-relaxed">
            {notice === 'paste' && (
              <p className="text-amber-400">
                {pick('Browser tidak mengizinkan tempel otomatis. Tekan lama kolom di atas, lalu pilih Tempel.', 'The browser blocked pasting. Press and hold the field above, then choose Paste.')}
              </p>
            )}
            {isEmpty ? (
              <p className="text-zinc-400">
                {pick('Pakai link dari tombol Bagikan di YouTube, Instagram, TikTok, atau Facebook.', 'Use the link from the Share button of YouTube, Instagram, TikTok or Facebook.')}
              </p>
            ) : link.ok ? (
              <p
                data-testid="media-platform"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-2.5 py-1 font-medium text-[#38BDF8]"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                {platformName}
              </p>
            ) : (
              <>
                <p role="alert" data-testid="media-url-error" className="text-red-400">
                  {link.error}
                </p>
                {link.suggestion && (
                  <button
                    type="button"
                    data-testid="media-url-suggestion"
                    onClick={() => update({ url: link.suggestion })}
                    className={`${secondaryButtonClass} max-w-full py-2 text-left`}
                  >
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {pick('Pakai versi singkatnya:', 'Use the short version:')} <span className="font-mono text-[#38BDF8]">{link.suggestion}</span>
                    </span>
                  </button>
                )}
              </>
            )}
          </div>
        </section>

        <section className={cardClass}>
          <h2 className="text-sm font-semibold text-zinc-100">{pick('2. Pilih hasilnya', '2. Choose the result')}</h2>
          <div role="group" aria-label={pick('Jenis file', 'File type')} className="grid max-w-md grid-cols-2 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
            {([
              ['mp4', 'MP4 (Video)', Film],
              ['mp3', 'MP3 (Audio)', Music],
            ] as const).map(([mode, label, Icon]) => (
              <button
                key={mode}
                type="button"
                data-testid={`media-mode-${mode}`}
                aria-pressed={request.mode === mode}
                onClick={() => update({ mode })}
                className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#38BDF8] sm:min-h-[36px] ${
                  request.mode === mode ? 'bg-[#17191F] text-zinc-50 ring-1 ring-white/[0.12]' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          {isVideo ? (
            <PresetChips
              label={pick('Kualitas video', 'Video quality')}
              options={videoPresets}
              activeId={request.videoPreset}
              onSelect={(videoPreset) => update({ videoPreset })}
              testId="media-video-preset"
            />
          ) : (
            <PresetChips
              label={pick('Kualitas MP3', 'MP3 quality')}
              options={audioPresets}
              activeId={request.mp3Quality}
              onSelect={(mp3Quality) => update({ mp3Quality })}
              testId="media-mp3-preset"
            />
          )}
        </section>

        <AdvancedOptions
          id="media-advanced"
          summary={
            activeExtras.length > 0
              ? `${pick('Aktif', 'On')}: ${activeExtras.join(', ')}`
              : pick('Potong waktu, cover, subtitle, login, nama file', 'Time range, cover, subtitles, login, file name')
          }
        >
          <ClockRangeFields
            id="media-section"
            legend={pick('Unduh bagian tertentu saja', 'Download only a part')}
            start={request.start}
            end={request.end}
            onChange={update}
            endPlaceholder={pick('akhir', 'end')}
            error={errors.time ?? null}
            hint={pick('Kosongkan untuk mengunduh semuanya. Contoh isian: 0:15 atau 1:02:30.', 'Leave empty to download everything. Example: 0:15 or 1:02:30.')}
          />

          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-xs text-zinc-300">
            <input
              type="checkbox"
              data-testid="media-embed"
              checked={request.embedInfo}
              onChange={(event) => update({ embedInfo: event.target.checked })}
              className="h-4 w-4 shrink-0 accent-[#38BDF8]"
            />
            {pick('Sertakan gambar cover dan info (judul, kreator) di dalam file', 'Put the cover image and details (title, creator) inside the file')}
          </label>

          {isVideo && (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-100">Subtitle</span>
              <select
                data-testid="media-subtitles"
                value={request.subtitles ?? ''}
                onChange={(event) => update({ subtitles: (event.target.value || null) as DownloadRequest['subtitles'] })}
                className={selectClass}
              >
                <option value="">{pick('Tanpa subtitle', 'No subtitles')}</option>
                <option value="id">{pick('Indonesia', 'Indonesian')}</option>
                <option value="en">{pick('Inggris', 'English')}</option>
                <option value="id,en">{pick('Indonesia + Inggris', 'Indonesian + English')}</option>
              </select>
              <span className="block text-[11px] leading-relaxed text-zinc-400">
                {pick('Disimpan sebagai file terpisah. Kalau unduhan gagal karena subtitle, matikan opsi ini.', 'Saved as a separate file. If the download fails because of subtitles, turn this off.')}
              </span>
            </label>
          )}

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-zinc-100">{pick('Pakai login dari browser', 'Use the login of a browser')}</span>
            <select
              data-testid="media-cookies"
              value={request.cookies ?? ''}
              onChange={(event) => update({ cookies: (event.target.value || null) as DownloadRequest['cookies'] })}
              className={selectClass}
            >
              <option value="">{pick('Tidak perlu', 'Not needed')}</option>
              {COOKIE_BROWSERS.map((browser) => (
                <option key={browser} value={browser}>
                  {BROWSER_NAMES[browser]}
                </option>
              ))}
            </select>
            <span className="block text-[11px] leading-relaxed text-zinc-400">
              {os === 'android'
                ? pick('Tidak berlaku di Termux, karena Termux tidak bisa membaca login browser HP.', 'Has no effect in Termux, which cannot read the login of phone browsers.')
                : pick(
                    'Untuk konten IG/FB yang butuh login. yt-dlp membaca cookies browser di komputermu, dan JunTools tidak ikut melihatnya. Di Windows, coba Firefox kalau Chrome atau Edge gagal.',
                    'For IG/FB content that needs a login. yt-dlp reads the browser cookies on your computer and JunTools never sees them. On Windows, try Firefox if Chrome or Edge fails.',
                  )}
            </span>
          </label>

          <FilenameInput
            id="media-filename"
            testId="media-filename"
            label={pick('Nama file (opsional)', 'File name (optional)')}
            value={request.fileName}
            onChange={(fileName) => update({ fileName })}
            extension={request.mode}
            // What the preview shows for an empty field: yt-dlp then uses the title
            fallbackBase={request.fileName.trim() ? FALLBACK_NAME[request.mode] : pick('judul-asli-video', 'original-video-title')}
            cliSafe
            hideTimestampToggle
            extraHint={pick('Kosongkan untuk memakai judul asli videonya.', 'Leave empty to use the original title of the video.')}
          />
        </AdvancedOptions>

        <section className={cardClass}>
          <h2 className="text-sm font-semibold text-zinc-100">{pick('3. Salin perintah, tempel di terminal', '3. Copy the command, paste it in the terminal')}</h2>
          <div
            role="tablist"
            aria-label={pick('Pilih perangkat', 'Choose the device')}
            className="flex flex-col gap-1 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-1 sm:inline-flex sm:flex-row sm:gap-0 sm:p-0.5"
          >
            {OS_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`media-os-${tab.id}`}
                data-testid={`media-os-${tab.id}`}
                aria-selected={os === tab.id}
                aria-controls="media-command-panel"
                onClick={() => setOs(tab.id)}
                className={`min-h-[44px] rounded px-3.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#38BDF8] sm:min-h-[34px] ${
                  os === tab.id ? 'bg-[#17191F] text-zinc-50 ring-1 ring-white/[0.12]' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div id="media-command-panel" role="tabpanel" aria-labelledby={`media-os-${os}`} className="space-y-3">
            <p className="text-xs leading-relaxed text-zinc-400">
              {os === 'windows'
                ? pick('Buka Start, ketik “PowerShell”, tempel perintah ini, lalu tekan Enter. Jangan pakai Command Prompt (cmd).', 'Open Start, type “PowerShell”, paste this command and press Enter. Do not use Command Prompt (cmd).')
                : os === 'unix'
                  ? pick('Buka aplikasi Terminal, tempel perintah ini, lalu tekan Enter.', 'Open the Terminal app, paste this command and press Enter.')
                  : pick('Buka aplikasi Termux, tempel perintah ini, lalu tekan Enter.', 'Open the Termux app, paste this command and press Enter.')}{' '}
              {os === 'android' ? pick('Hasilnya masuk ke folder Download di HP.', 'The file lands in the Download folder of the phone.') : pick('Hasilnya masuk ke folder Downloads.', 'The file lands in your Downloads folder.')}
            </p>
            {command ? (
              <pre
                data-testid="media-command"
                className="rounded-md border border-white/[0.10] bg-[#0A0A0C] p-3.5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-zinc-100 select-all [overflow-wrap:anywhere]"
              >
                {command}
              </pre>
            ) : (
              <p data-testid="media-command-empty" className="rounded-md border border-dashed border-white/[0.12] bg-[#0A0A0C] p-3.5 text-xs leading-relaxed text-zinc-400">
                {isEmpty
                  ? pick('Perintahnya muncul di sini setelah link ditempel.', 'The command appears here once you paste a link.')
                  : `${pick('Perintah belum dibuat.', 'No command yet.')} ${errors.url ? pick('Perbaiki link di langkah 1.', 'Fix the link in step 1.') : (errors.time ?? errors.options ?? '')}`}
              </p>
            )}
            <button
              type="button"
              id="media-copy-btn"
              disabled={!command}
              onClick={() => command && void copyText(command)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-5 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-zinc-500 sm:w-auto"
            >
              {isCommandCopied ? <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />}
              {copyCommandLabel}
            </button>
            {notice === 'copy' && (
              <p role="alert" className="text-xs text-amber-400">
                {pick('Browser tidak mengizinkan salin otomatis. Tekan lama teksnya, lalu pilih Salin.', 'The browser blocked copying. Press and hold the text, then choose Copy.')}
              </p>
            )}

            <details data-testid="media-install" className="group rounded-md border border-white/[0.10]">
              <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-2.5 text-xs font-medium text-zinc-100 [&::-webkit-details-marker]:hidden">
                {pick('Baru pertama kali? Cara pasang yt-dlp (1 menit)', 'First time? How to install yt-dlp (1 minute)')}
                <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200 group-open:rotate-180" strokeWidth={1.6} aria-hidden="true" />
              </summary>
              <div className="space-y-3 px-3.5 pb-3.5 text-xs leading-relaxed text-zinc-400">
                <p>
                  {pick('Cukup sekali. Jalankan ini di terminal yang sama, lalu tutup dan buka lagi terminalnya.', 'Only once. Run this in the same terminal, then close and reopen it.')}
                  {os === 'android' && ` ${pick('Pasang Termux dari F-Droid, dan izinkan akses penyimpanan saat diminta.', 'Install Termux from F-Droid and allow storage access when asked.')}`}
                </p>
                {INSTALL[os].steps.map((step) => (
                  <div key={step.command} className="space-y-1">
                    <p className="text-[11px] text-zinc-400">{step.label}</p>
                    <div className="flex items-stretch gap-2">
                      <code className="flex min-w-0 flex-1 items-center rounded-md border border-white/[0.10] bg-[#0A0A0C] px-3 py-2 font-mono text-xs text-zinc-100 select-all [overflow-wrap:anywhere]">
                        {step.command}
                      </code>
                      <button
                        type="button"
                        aria-label={pick(`Salin perintah pemasangan ${step.label}`, `Copy the install command for ${step.label}`)}
                        onClick={() => void copyText(step.command)}
                        className={`${secondaryButtonClass} w-11 px-0`}
                      >
                        {copyIcon(step.command)}
                      </button>
                    </div>
                  </div>
                ))}
                <p>
                  {pick('Kalau suatu hari unduhan gagal, biasanya cukup diperbarui:', 'If downloads fail one day, an update usually fixes it:')}
                  {INSTALL[os].updates.map((update) => (
                    <code key={update} className="mt-1 block font-mono text-zinc-100 select-all [overflow-wrap:anywhere]">
                      {update}
                    </code>
                  ))}
                </p>
              </div>
            </details>
          </div>
        </section>

        <p className="px-1 text-xs leading-relaxed text-zinc-400">
          {pick(
            'Pakai untuk arsip pribadi atau konten yang kamu punya izinnya, ya. Hargai hak cipta kreatornya. JunTools hanya menyusun perintah: link-mu tidak dikirim ke mana pun dari halaman ini.',
            'Please use this for personal archives or content you have permission for, and respect the creators’ copyright. JunTools only writes the command: your link is not sent anywhere from this page.',
          )}
        </p>
      </div>

      {command && (
        <StickyMobileBar
          summary={platformName}
          subsummary={`${request.mode.toUpperCase()} · ${activePreset?.label ?? ''}`}
          actionLabel={copyCommandLabel}
          onAction={() => void copyText(command)}
        />
      )}
    </div>
  )
}
