import { AlertCircle, AlertTriangle, Check, Download, FileAudio, FileVideo, Loader2, RotateCcw, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { PrivacyBadge } from '../../components/layout/PrivacyBadge'
import { ToolHeader } from '../../components/layout/ToolHeader'
import { CompletedTimestampBadge } from '../../components/ui/CompletedTimestampBadge'
import { Dropzone } from '../../components/ui/Dropzone'
import { FilenameInput } from '../../components/ui/FilenameInput'
import { IncomingFiles } from '../../components/ui/IncomingFiles'
import { PresetChips, type PresetChipOption } from '../../components/ui/PresetChips'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { ShareFileButton } from '../../components/ui/ShareFileButton'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import { WakeLockNotice } from '../../components/ui/WakeLockNotice'
import { formatClock } from '../../core/clock'
import { formatBytes } from '../../core/format'
import { useT } from '../../core/preferences'
import { useWakeLock } from '../../core/useWakeLock'
import { AdvancedOptions } from '../junsave/AdvancedOptions'
import { ClockRangeFields } from '../junsave/ClockRangeFields'
import type { AudioBitrate, AudioFormat } from './audio-output'
import { useAudioExtractor } from './hooks/useAudioExtractor'

const ACCEPT =
  'video/mp4,video/quicktime,video/webm,video/x-matroska,audio/*,.mp4,.mov,.webm,.mkv,.mp3,.m4a,.wav,.aac,.ogg,.opus'

export default function VideoToMp3Page() {
  const { pick } = useT()
  const audio = useAudioExtractor()
  const { source, probe, settings, trim, phase, result, extension } = audio
  const isConverting = phase === 'converting'
  const wakeLockActive = useWakeLock(isConverting)
  const playerRef = useRef<HTMLMediaElement | null>(null)
  const [unplayableUrl, setUnplayableUrl] = useState<string | null>(null)

  const hasBitrate = settings.format === 'mp3' || settings.format === 'm4a'
  const extensionLabel = extension.toUpperCase()
  const qualityOptions: readonly PresetChipOption<`${AudioBitrate}`>[] = [
    { id: '128', label: pick('Standar', 'Standard'), hint: pick('128 kbps · hemat', '128 kbps · small') },
    { id: '192', label: pick('Jernih', 'Clear'), hint: pick('192 kbps · disarankan', '192 kbps · recommended') },
    { id: '320', label: pick('Maksimal', 'Maximum'), hint: pick('320 kbps · terbesar', '320 kbps · largest') },
  ]
  const formatOptions: ReadonlyArray<{ id: AudioFormat; label: string; hint: string; disabled?: boolean }> = [
    { id: 'mp3', label: 'MP3', hint: pick('Bisa diputar di mana saja', 'Plays everywhere') },
    { id: 'm4a', label: 'M4A (AAC)', hint: pick('Cocok untuk iPhone', 'Good for iPhone') },
    { id: 'wav', label: 'WAV', hint: pick('Untuk diedit, file besar', 'For editing, large file') },
    {
      id: 'copy',
      label: pick('Salin Audio Asli', 'Copy Original Audio'),
      hint: audio.copyExtension
        ? pick(`Tanpa konversi ulang · .${audio.copyExtension}`, `Not converted again · .${audio.copyExtension}`)
        : pick('Tidak tersedia untuk file ini', 'Not available for this file'),
      disabled: !audio.copyExtension,
    },
  ]

  const settingsText = [
    extensionLabel,
    settings.format === 'copy' ? pick('asli', 'original') : hasBitrate ? `${settings.bitrate} kbps` : '',
    trim.isTrimmed ? `${formatClock(trim.start)}–${trim.end === null ? pick('akhir', 'end') : formatClock(trim.end)}` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  // One main action, the same on the desktop button and in the mobile bar
  const isReadyToDownload = Boolean(result && audio.isResultCurrent && phase === 'idle')
  const needsRetry = Boolean(source && !probe && phase === 'idle')
  // Why the button is off, next to the button: the panel with the trim fields may be closed
  const blocker = trim.error
    ? `${pick('Potong durasi', 'Trim')}: ${trim.error}`
    : audio.isTooLarge
      ? pick(
          'Hasil WAV sepanjang ini terlalu besar untuk memori browser. Pilih MP3, atau potong bagian yang lebih pendek.',
          'A WAV of this length is too large for the browser’s memory. Choose MP3 or a shorter part.',
        )
      : null
  const convertLabel = needsRetry
    ? pick('Coba Lagi', 'Try Again')
    : settings.format === 'copy'
      ? pick('Ambil Audio Asli', 'Extract Original Audio')
      : pick(`Ubah ke ${extensionLabel}`, `Convert to ${extensionLabel}`)
  const loadingLabel =
    phase === 'preparing'
      ? pick('Menyiapkan…', 'Preparing…')
      : pick(`Memproses (${audio.progressPercent}%)…`, `Processing (${audio.progressPercent}%)…`)
  const runConvert = () => void (needsRetry ? audio.retry() : audio.convert())
  const canRun = needsRetry || audio.canConvert

  const duration = probe?.duration ?? null
  const lastSecond = duration === null ? 0 : Math.ceil(duration)
  const sliderEnd = trim.end ?? lastSecond
  const trimSliders = [
    { key: 'start', label: pick('Geser titik mulai', 'Move the start'), value: Math.min(trim.start, lastSecond) },
    { key: 'end', label: pick('Geser titik akhir', 'Move the end'), value: sliderEnd },
  ] as const
  const moveTrim = (key: 'start' | 'end', value: number) => {
    // The two handles keep at least one second between them; an outer edge is an empty field
    const next = key === 'start' ? Math.min(value, sliderEnd - 1) : Math.max(value, trim.start + 1)
    audio.updateSettings({ [key]: next > 0 && next < lastSecond ? formatClock(next) : '' })
    if (playerRef.current) playerRef.current.currentTime = next
  }

  const playerProps = source && {
    src: source.previewUrl,
    controls: true,
    preload: 'metadata',
    onError: () => setUnplayableUrl(source.previewUrl),
  }

  return (
    <div className={`space-y-6 ${source ? 'pb-24 md:pb-0' : ''}`}>
      <ToolHeader
        suiteName="JunSave"
        categoryLabel="Audio"
        title={pick('Video ke MP3', 'Video to MP3')}
        description={pick(
          'Ambil suara dari video, voice note WhatsApp, atau rekaman iPhone. Semua diproses di perangkatmu.',
          'Get the sound out of a video, a WhatsApp voice note or an iPhone recording. Everything runs on your device.',
        )}
        rightSlot={source ? <PrivacyBadge variant="compact" className="hidden sm:inline-flex" /> : undefined}
      />

      <IncomingFiles onFiles={audio.loadFile} hasFiles={Boolean(source)} />

      <div className="mx-auto max-w-3xl space-y-4">
        {audio.error && (
          <div
            role="alert"
            data-testid="audio-error"
            className="flex items-start gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs leading-relaxed text-zinc-100"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
            <span>{audio.error}</span>
          </div>
        )}

        {!source || !playerProps ? (
          <section className="space-y-4 pt-2">
            <Dropzone
              id="audio-dropzone"
              multiple={false}
              onFilesSelected={(files) => void audio.loadFile(files)}
              accept={ACCEPT}
              title={pick('Tarik 1 video atau audio ke sini, atau pilih dari perangkat', 'Drop 1 video or audio file here, or pick one from your device')}
              dragTitle={pick('Lepaskan filenya di sini', 'Drop the file here')}
              subtitle="MP4 · MOV · WebM · MKV · OGG · OPUS · M4A · WAV · AAC · MP3"
            />
            <div className="flex justify-center">
              <PrivacyBadge />
            </div>
          </section>
        ) : (
          <>
            <section
              data-testid="audio-source-card"
              className="flex flex-wrap items-center gap-3 rounded-lg border border-white/[0.08] bg-[#111216] px-4 py-3"
            >
              {source.kind === 'video' ? (
                <FileVideo className="h-5 w-5 shrink-0 text-zinc-400" strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <FileAudio className="h-5 w-5 shrink-0 text-zinc-400" strokeWidth={1.5} aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-zinc-50" title={source.file.name}>
                  {source.file.name}
                </p>
                <p className="mt-0.5 font-mono text-xs tabular-nums text-zinc-400">
                  {[source.formatLabel, formatBytes(source.file.size), duration !== null && formatClock(duration)].filter(Boolean).join(' · ')}
                </p>
              </div>
              <button
                type="button"
                id="audio-change-file-btn"
                disabled={isConverting}
                onClick={audio.reset}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.16] hover:text-zinc-50 disabled:opacity-40 sm:min-h-[34px]"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                {pick('Ganti File', 'Change File')}
              </button>
            </section>

            {phase === 'preparing' && (
              <p role="status" data-testid="audio-preparing" className="flex items-center gap-2 px-1 text-xs text-zinc-400">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#38BDF8]" strokeWidth={1.75} aria-hidden="true" />
                {pick('Menyiapkan mesin audio (±32 MB, cukup diunduh sekali)…', 'Preparing the audio engine (~32 MB, downloaded once)…')}
              </p>
            )}

            {probe && !probe.codec && (
              <div
                role="alert"
                data-testid="audio-silent-note"
                className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-[#111216] px-3.5 py-3 text-xs leading-relaxed text-zinc-300"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" strokeWidth={1.5} aria-hidden="true" />
                {pick(
                  'Video ini tidak punya suara, jadi tidak ada audio yang bisa diambil. Pilih file lain, ya.',
                  'This video has no sound, so there is no audio to extract. Please pick another file.',
                )}
              </div>
            )}

            {isConverting && (
              <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-4">
                <ProgressBar
                  current={audio.progressPercent}
                  total={100}
                  label={pick('Mengambil suara…', 'Extracting the sound…')}
                  sublabel={settingsText}
                  indeterminate={audio.progressPercent === 0}
                />
                <WakeLockNotice active={wakeLockActive} />
              </div>
            )}

            {result && (
              <section
                data-testid="audio-result-card"
                className="animate-enter-up space-y-3 rounded-lg border border-white/[0.14] bg-[#111216] p-4"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                        <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                      </span>
                      <p className="text-sm font-medium text-zinc-50">
                        {pick(`Selesai (${(result.elapsedMs / 1000).toFixed(1)} dtk)`, `Done (${(result.elapsedMs / 1000).toFixed(1)}s)`)}
                      </p>
                      <CompletedTimestampBadge timestamp={result.completedAt} />
                    </div>
                    <p data-testid="audio-result-name" className="truncate font-mono text-xs text-zinc-400" title={audio.resultFileName}>
                      {audio.resultFileName} · {formatBytes(result.blob.size)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      id="audio-download-btn"
                      onClick={audio.download}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[36px] sm:flex-none"
                    >
                      <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      {pick('Unduh', 'Download')} {result.extension.toUpperCase()}
                    </button>
                    <ShareFileButton id="audio-share-btn" blob={result.blob} fileName={audio.resultFileName} />
                  </div>
                </div>
                <audio src={result.previewUrl} controls preload="metadata" aria-label={pick('Putar hasil', 'Play the result')} className="w-full" />
                {!audio.isResultCurrent && !blocker && (
                  <p role="status" className="text-xs text-amber-400">
                    {pick(
                      `Pengaturan sudah berubah. Tekan “${convertLabel}” untuk membuat ulang.`,
                      `The settings have changed. Press “${convertLabel}” to make it again.`,
                    )}
                  </p>
                )}
              </section>
            )}

            <section
              aria-label={pick('Pengaturan audio', 'Audio settings')}
              className="space-y-4 rounded-lg border border-white/[0.08] bg-[#111216] p-4"
            >
              <PresetChips
                label={settings.format === 'm4a' ? pick('Kualitas M4A', 'M4A quality') : pick('Kualitas MP3', 'MP3 quality')}
                options={qualityOptions}
                activeId={hasBitrate ? `${settings.bitrate}` : null}
                onSelect={(id) =>
                  audio.updateSettings({ bitrate: Number(id) as AudioBitrate, format: hasBitrate ? settings.format : 'mp3' })
                }
                disabled={isConverting}
                testId="audio-quality"
              />
              <FilenameInput
                id="audio-filename"
                testId="audio-filename"
                value={audio.outputFileName}
                onChange={audio.setOutputFileName}
                extension={extension}
                fallbackBase={audio.fallbackBase}
                timestampDate={result && audio.isResultCurrent ? new Date(result.completedAt) : undefined}
                disabled={isConverting}
              />
              {blocker && (
                <p role="alert" data-testid="audio-blocker" className="text-xs leading-relaxed text-red-400">
                  {blocker}
                </p>
              )}
              <div className="hidden gap-2 md:flex">
                <button
                  type="button"
                  id="audio-convert-btn"
                  disabled={!canRun}
                  onClick={runConvert}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-zinc-500"
                >
                  {phase !== 'idle' && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />}
                  {phase === 'idle' ? convertLabel : loadingLabel}
                </button>
                {isConverting && (
                  <button
                    type="button"
                    id="audio-cancel-btn"
                    onClick={audio.cancel}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#0A0A0C] px-4 text-xs font-medium text-zinc-400 hover:text-zinc-100"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    {pick('Batal', 'Cancel')}
                  </button>
                )}
              </div>
            </section>

            <AdvancedOptions id="audio-advanced" summary={pick('Dengarkan, potong durasi, format lain', 'Listen, trim, other formats')}>
              <fieldset disabled={isConverting} className="space-y-2">
                <legend className="text-xs font-medium text-zinc-100">{pick('Format hasil', 'Output format')}</legend>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {formatOptions.map((option) => {
                    const active = settings.format === option.id
                    return (
                      <button
                        key={option.id}
                        type="button"
                        data-testid={`audio-format-${option.id}`}
                        aria-pressed={active}
                        disabled={option.disabled}
                        onClick={() => audio.updateSettings({ format: option.id })}
                        className={`min-h-[48px] rounded-md border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:opacity-50 ${
                          active ? 'border-[#38BDF8] bg-[#38BDF8]/10' : 'border-white/[0.10] bg-[#0A0A0C] hover:border-white/[0.22]'
                        }`}
                      >
                        <span className={`block text-xs font-medium ${active ? 'text-[#38BDF8]' : 'text-zinc-100'}`}>{option.label}</span>
                        <span className="mt-0.5 block text-[11px] text-zinc-400">{option.hint}</span>
                      </button>
                    )
                  })}
                </div>
              </fieldset>

              <div className="space-y-2">
                <p className="text-xs font-medium text-zinc-100">{pick('Dengarkan file asli', 'Listen to the original')}</p>
                {source.kind === 'video' ? (
                  <video
                    {...playerProps}
                    ref={(node) => {
                      playerRef.current = node
                    }}
                    playsInline
                    data-testid="audio-preview"
                    className="mx-auto max-h-[280px] w-full rounded-md bg-black object-contain"
                  />
                ) : (
                  <audio
                    {...playerProps}
                    ref={(node) => {
                      playerRef.current = node
                    }}
                    data-testid="audio-preview"
                    className="w-full"
                  />
                )}
                {unplayableUrl === source.previewUrl && (
                  <p role="status" className="text-[11px] text-zinc-400">
                    {pick(
                      'Browser ini tidak bisa memutar format aslinya, tapi suaranya tetap bisa diambil.',
                      'This browser cannot play the original format, but the sound can still be extracted.',
                    )}
                  </p>
                )}
              </div>

              <ClockRangeFields
                id="audio-trim"
                legend={pick('Potong durasi', 'Trim')}
                start={settings.start}
                end={settings.end}
                onChange={audio.updateSettings}
                endPlaceholder={duration === null ? pick('akhir', 'end') : formatClock(lastSecond)}
                error={trim.error}
                hint={
                  trim.isTrimmed && duration !== null
                    ? pick(
                        `Hasilnya ${formatClock((trim.end ?? duration) - trim.start)} dari total ${formatClock(duration)}.`,
                        `The result is ${formatClock((trim.end ?? duration) - trim.start)} of ${formatClock(duration)}.`,
                      )
                    : pick('Kosongkan kalau mau semuanya. Contoh isian: 0:15 atau 1:02:30.', 'Leave empty to keep everything. Example: 0:15 or 1:02:30.')
                }
                disabled={isConverting}
              >
                {lastSecond > 1 &&
                  trimSliders.map((slider) => (
                    <input
                      key={slider.key}
                      id={`audio-trim-${slider.key}-slider`}
                      type="range"
                      min={0}
                      max={lastSecond}
                      step={1}
                      value={slider.value}
                      aria-label={slider.label}
                      aria-valuetext={formatClock(slider.value)}
                      onChange={(event) => moveTrim(slider.key, Number(event.target.value))}
                      className="jun-slider block w-full"
                    />
                  ))}
              </ClockRangeFields>
            </AdvancedOptions>

            <StickyMobileBar
              summary={isReadyToDownload && result ? formatBytes(result.blob.size) : settingsText}
              subsummary={isReadyToDownload ? settingsText : source.file.name}
              actionLabel={isReadyToDownload ? pick(`Unduh ${extensionLabel}`, `Download ${extensionLabel}`) : convertLabel}
              onAction={isReadyToDownload ? audio.download : runConvert}
              disabled={!isReadyToDownload && !canRun}
              isLoading={phase !== 'idle'}
              loadingLabel={isConverting ? `${audio.progressPercent}%` : loadingLabel}
              onCancel={isConverting ? audio.cancel : undefined}
            />
          </>
        )}
      </div>
    </div>
  )
}
