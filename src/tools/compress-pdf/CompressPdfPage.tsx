import { AlertCircle, CheckCircle2, Download, FileText, Loader2, RotateCcw, TriangleAlert, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { toolErrorMessage } from '../../components/pdf/pdf-error'
import { SignedPdfNotice } from '../../components/pdf/SignedPdfNotice'
import { useOutputName } from '../../components/pdf/use-output-name'
import { PrivacyBadge } from '../../components/layout/PrivacyBadge'
import { ToolHeader } from '../../components/layout/ToolHeader'
import { CompletedTimestampBadge } from '../../components/ui/CompletedTimestampBadge'
import { ContinueWith } from '../../components/ui/ContinueWith'
import { Dropzone } from '../../components/ui/Dropzone'
import { FilenameInput } from '../../components/ui/FilenameInput'
import { IncomingFiles } from '../../components/ui/IncomingFiles'
import { PresetChips } from '../../components/ui/PresetChips'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { ShareFileButton } from '../../components/ui/ShareFileButton'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import { WakeLockNotice } from '../../components/ui/WakeLockNotice'
import { downloadGenericBlob } from '../../core/download'
import { extractBaseName, withNameSuffix } from '../../core/filename'
import { formatBytes, formatTargetSize } from '../../core/format'
import { toFile } from '../../core/handoff'
import type { CompressPdfResult, CompressProgress, PhotoQuality } from '../../core/pdf-compress'
import { openPdfJsDocument, pdfBlob, PdfToolError, readPdfFile } from '../../core/pdf-render'
import { useT } from '../../core/preferences'
import { useSuggestedName } from '../../core/useSuggestedName'
import { kbToBytes } from '../../core/target-size'
import { useWakeLock } from '../../core/useWakeLock'

const MAX_COMPRESS_INPUT_BYTES = 150 * 1024 * 1024

type Mode = 'sharp' | 'target'
type TargetChoice = '300' | '500' | '1000' | '2000' | 'custom'

interface LoadedPdf {
  name: string
  size: number
  bytes: Uint8Array
  pageCount: number
  isSigned: boolean
}

interface FinishedResult extends Omit<CompressPdfResult, 'bytes'> {
  blob: Blob
  completedAt: number
  mode: Mode
  targetBytes: number | null
  settingsKey: string
}

const segmentBtn = (active: boolean) =>
  `min-h-[44px] rounded px-2 text-xs font-medium transition-colors sm:min-h-[34px] ${
    active ? 'bg-[#17191F] text-zinc-50 ring-1 ring-white/[0.12]' : 'text-zinc-500 hover:text-zinc-300'
  }`

export default function CompressPdfPage() {
  const { pick } = useT()
  const [pdf, setPdf] = useState<LoadedPdf | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [mode, setMode] = useState<Mode>('sharp')
  const [photoQuality, setPhotoQuality] = useState<PhotoQuality>('balanced')
  const [targetChoice, setTargetChoice] = useState<TargetChoice>('500')
  const [customValue, setCustomValue] = useState('800')
  const [customUnit, setCustomUnit] = useState<'KB' | 'MB'>('KB')
  const [isRunning, setIsRunning] = useState(false)
  const [progress, setProgress] = useState<CompressProgress | null>(null)
  const [result, setResult] = useState<FinishedResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const wakeLockActive = useWakeLock(isRunning)

  useEffect(() => () => abortRef.current?.abort(), [])

  const customKb = Math.round(Number(customValue.replace(',', '.')) * (customUnit === 'MB' ? 1000 : 1))
  const customValid = Number.isFinite(customKb) && customKb >= 50 && customKb <= 500_000
  const targetBytes =
    mode !== 'target'
      ? null
      : targetChoice === 'custom'
        ? customValid
          ? kbToBytes(customKb)
          : null
        : kbToBytes(Number(targetChoice))
  const settingsKey = `${mode}|${photoQuality}|${targetBytes ?? ''}`
  const isStale = Boolean(result && result.settingsKey !== settingsKey)
  const canRun = Boolean(pdf && !isRunning && (mode === 'sharp' || targetBytes))

  const fallbackBase = withNameSuffix(
    extractBaseName(pdf?.name ?? '', 'pdf') || pick('dokumen', 'document'),
    pick('kompres', 'compressed'),
  )
  const { name: baseName, setName: setBaseName } = useSuggestedName(fallbackBase)
  const outputName = useOutputName(baseName, fallbackBase, 'pdf', result?.completedAt ?? null)

  const loadFile = useCallback(
    async (files: File[]) => {
      const file = files[0]
      if (!file || isRunning) return
      setError(null)
      setIsLoading(true)
      try {
        const bytes = await readPdfFile(file, MAX_COMPRESS_INPUT_BYTES)
        const { doc, close, isSigned } = await openPdfJsDocument(bytes)
        const pageCount = doc.numPages
        close()
        setPdf({ name: file.name || pick('dokumen.pdf', 'document.pdf'), size: file.size, bytes, pageCount, isSigned })
        setResult(null)
      } catch (err) {
        setError(toolErrorMessage(err, pick, MAX_COMPRESS_INPUT_BYTES))
      } finally {
        setIsLoading(false)
      }
    },
    [isRunning, pick],
  )

  const run = useCallback(async () => {
    if (!pdf || !canRun) return
    const controller = new AbortController()
    abortRef.current = controller
    setIsRunning(true)
    setError(null)
    setProgress({ phase: 'reading', done: 0, total: 1 })
    try {
      const { compressPdf } = await import('../../core/pdf-compress')
      const { bytes, ...summary } = await compressPdf(pdf.bytes, {
        mode,
        photoQuality,
        targetBytes: targetBytes ?? undefined,
        signal: controller.signal,
        onProgress: setProgress,
      })
      setResult({
        ...summary,
        blob: pdfBlob(bytes),
        completedAt: Date.now(),
        mode,
        targetBytes,
        settingsKey,
      })
    } catch (err) {
      const message = controller.signal.aborted ? null : toolErrorMessage(err, pick, MAX_COMPRESS_INPUT_BYTES)
      const onlyEditingFails = err instanceof PdfToolError && (err.code === 'locked' || err.code === 'unsafe')
      setError(
        message && onlyEditingFails
          ? `${message} ${pick('Mode Target Ukuran masih bisa dicoba: halamannya diubah jadi gambar.', 'Size Target mode may still work: it turns the pages into images.')}`
          : message,
      )
    } finally {
      if (abortRef.current === controller) abortRef.current = null
      setIsRunning(false)
      setProgress(null)
    }
  }, [canRun, mode, pdf, photoQuality, pick, settingsKey, targetBytes])

  const cancel = useCallback(() => abortRef.current?.abort(), [])

  const reset = useCallback(() => {
    abortRef.current?.abort()
    setPdf(null)
    setResult(null)
    setError(null)
  }, [])

  const download = useCallback(() => {
    if (result) downloadGenericBlob(result.blob, outputName)
  }, [outputName, result])

  const progressLabel = useMemo(() => {
    if (!progress) return ''
    switch (progress.phase) {
      case 'photos':
        return pick(
          `Mengompres foto di dalam PDF (${progress.done + 1}/${progress.total})…`,
          `Compressing photos inside the PDF (${progress.done + 1}/${progress.total})…`,
        )
      case 'saving':
        return pick('Menyusun ulang PDF…', 'Rebuilding the PDF…')
      case 'measuring':
        return pick('Mencari kualitas terbaik yang muat target…', 'Finding the best quality that fits…')
      case 'rendering':
        return pick(
          `Mengubah halaman ${Math.min(progress.done + 1, progress.total)}/${progress.total} jadi gambar…`,
          `Converting page ${Math.min(progress.done + 1, progress.total)}/${progress.total} to an image…`,
        )
      default:
        return pick('Membaca PDF…', 'Reading the PDF…')
    }
  }, [pick, progress])

  const targetOptions = [
    { id: '300' as const, label: '< 300 KB', hint: pick('Portal ketat', 'Strict portals') },
    { id: '500' as const, label: '< 500 KB', hint: pick('Lamaran kerja', 'Job applications') },
    { id: '1000' as const, label: '< 1 MB', hint: pick('Portal kampus', 'Campus portals') },
    { id: '2000' as const, label: '< 2 MB', hint: pick('Email / WA', 'Email / chat') },
    { id: 'custom' as const, label: pick('Atur sendiri', 'Custom'), hint: pick('KB / MB', 'KB / MB') },
  ]

  const savedPct = result && result.outputBytes < result.inputBytes
    ? Math.min(99, Math.round((1 - result.outputBytes / result.inputBytes) * 100))
    : 0
  const afterWidthPct = result ? Math.max(2, Math.min(100, (result.outputBytes / result.inputBytes) * 100)) : 0

  return (
    <div className={`space-y-6 ${pdf ? 'pb-24 md:pb-0' : ''}`}>
      <ToolHeader
        suiteName="JunFiles"
        categoryLabel="PDF"
        title={pick('Kompres PDF', 'Compress PDF')}
        description={pick(
          'Kecilkan PDF sampai pas batas upload (300 KB, 500 KB, 1 MB…) — atau rapikan tanpa mengubah teks. Semua di perangkatmu.',
          'Shrink a PDF to fit upload limits (300 KB, 500 KB, 1 MB…) — or tidy it without touching the text. All on your device.',
        )}
        rightSlot={pdf ? <div className="hidden sm:block"><PrivacyBadge variant="compact" /></div> : undefined}
      />

      <IncomingFiles onFiles={loadFile} hasFiles={Boolean(pdf)} />

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs text-zinc-100">
          <AlertCircle className="mt-px h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!pdf ? (
        <section className="mx-auto max-w-2xl space-y-4 pt-2 sm:pt-6">
          <Dropzone
            id="compress-pdf-dropzone"
            multiple={false}
            disabled={isLoading}
            accept="application/pdf,.pdf"
            onFilesSelected={loadFile}
            title={
              isLoading
                ? pick('Membaca PDF…', 'Reading the PDF…')
                : pick('Tarik 1 file PDF ke sini atau pilih dari perangkat', 'Drop 1 PDF here or choose from your device')
            }
            subtitle={pick(
              `Maks ${formatBytes(MAX_COMPRESS_INPUT_BYTES)} · diproses di browser, tidak di-upload`,
              `Max ${formatBytes(MAX_COMPRESS_INPUT_BYTES)} · processed in your browser, never uploaded`,
            )}
            buttonLabel={pick('Pilih PDF', 'Choose PDF')}
          />
          <div className="flex justify-center">
            <PrivacyBadge />
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_336px] lg:items-start">
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#111216] p-4">
              <div className="flex min-w-0 items-center gap-3">
                <FileText className="h-5 w-5 shrink-0 text-zinc-100" strokeWidth={1.5} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-50" title={pdf.name}>{pdf.name}</p>
                  <p className="mt-0.5 font-mono text-xs tabular-nums text-zinc-400">
                    {pdf.pageCount} {pick('halaman', 'pages')} · {formatBytes(pdf.size)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={reset}
                disabled={isRunning}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.16] hover:text-zinc-50 disabled:opacity-40 sm:min-h-[34px]"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span>{pick('Ganti PDF', 'Change PDF')}</span>
              </button>
            </div>

            {pdf.isSigned && <SignedPdfNotice />}

            {isRunning && progress && (
              <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-4">
                <ProgressBar
                  current={progress.done}
                  total={Math.max(1, progress.total)}
                  indeterminate={progress.phase === 'reading' || progress.phase === 'saving' || progress.phase === 'measuring'}
                  label={progressLabel}
                />
                <WakeLockNotice active={wakeLockActive} />
              </div>
            )}

            {result && !isRunning && (
              <section
                aria-label={pick('Hasil kompres', 'Compression result')}
                data-testid="compress-pdf-result"
                className="animate-enter-up space-y-4 rounded-lg border border-white/[0.14] bg-[#111216] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-zinc-50">
                    {result.method === 'original'
                      ? result.metTarget
                        ? pick('Tidak perlu dikompres', 'No compression needed')
                        : pick('Belum bisa dikecilkan', 'Couldn’t make it smaller')
                      : savedPct > 0
                        ? pick(`Hemat ${savedPct}%`, `Saved ${savedPct}%`)
                        : pick('Selesai', 'Done')}
                  </p>
                  <CompletedTimestampBadge timestamp={result.completedAt} />
                </div>

                <dl className="space-y-2.5">
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-3 text-xs">
                      <dt className="text-zinc-400">{pick('Sebelum', 'Before')}</dt>
                      <dd className="font-mono tabular-nums text-zinc-200">{formatBytes(result.inputBytes)}</dd>
                    </div>
                    <div aria-hidden="true" className="h-2 rounded-full bg-[#17191F]">
                      <div className="h-full w-full rounded-full bg-zinc-500/60" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-3 text-xs">
                      <dt className="text-zinc-400">{pick('Sesudah', 'After')}</dt>
                      <dd className="font-mono font-semibold tabular-nums text-zinc-50" data-testid="compress-pdf-output-size">
                        {formatBytes(result.outputBytes)}
                      </dd>
                    </div>
                    <div aria-hidden="true" className="h-2 rounded-full bg-[#17191F]">
                      <div className="h-full rounded-full bg-[#38BDF8]" style={{ width: `${afterWidthPct}%` }} />
                    </div>
                  </div>
                </dl>

                <ResultNotes result={result} pick={pick} onUseTarget={() => setMode('target')} />

                {isStale && (
                  <p className="text-xs text-amber-300">
                    {pick('Pengaturan berubah — tekan Kompres lagi untuk menerapkan.', 'Settings changed — press Compress again to apply.')}
                  </p>
                )}

                {result.method !== 'original' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={download}
                      data-testid="compress-pdf-download"
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[36px]"
                    >
                      <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>{pick('Unduh PDF', 'Download PDF')}</span>
                    </button>
                    <ShareFileButton blob={result.blob} fileName={outputName} />
                  </div>
                )}
                <ContinueWith
                  kind="pdf"
                  files={() => [toFile(result.blob, result.method === 'original' && pdf ? pdf.name : outputName)]}
                />
              </section>
            )}

            {!result && !isRunning && (
              <div className="rounded-lg border border-dashed border-white/[0.08] bg-[#111216]/60 px-5 py-6 text-xs leading-relaxed text-zinc-400">
                {mode === 'sharp'
                  ? pick(
                      'Mode Teks Tetap Tajam mengompres foto di dalam PDF dan membuang data yang tidak terpakai. Teks tetap bisa dicari & disalin. Cocok untuk PDF hasil scan atau berisi banyak foto.',
                      'Sharp Text mode recompresses photos inside the PDF and drops unused data. Text stays searchable and copyable. Best for scanned or photo-heavy PDFs.',
                    )
                  : pick(
                      'Mode Target Ukuran Ketat mencoba cara aman dulu. Kalau belum muat, setiap halaman diubah jadi gambar dengan kualitas tertinggi yang masih di bawah target — teksnya tidak bisa dicari lagi.',
                      'Strict Target mode tries the safe way first. If it still doesn’t fit, every page becomes an image at the highest quality under your target — text is no longer searchable.',
                    )}
              </div>
            )}
          </div>

          <aside aria-label={pick('Pengaturan kompres', 'Compression settings')} className="w-full lg:sticky lg:top-[72px]">
            <div className="space-y-4 rounded-lg border border-white/[0.08] bg-[#111216] p-4">
              <fieldset disabled={isRunning} className="space-y-1.5">
                <legend className="text-[11px] font-medium text-zinc-400">{pick('Cara kompres', 'Method')}</legend>
                <div className="grid grid-cols-2 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                  <button type="button" aria-pressed={mode === 'sharp'} onClick={() => setMode('sharp')} className={segmentBtn(mode === 'sharp')} data-testid="compress-mode-sharp">
                    {pick('Teks Tetap Tajam', 'Sharp Text')}
                  </button>
                  <button type="button" aria-pressed={mode === 'target'} onClick={() => setMode('target')} className={segmentBtn(mode === 'target')} data-testid="compress-mode-target">
                    {pick('Target Ukuran', 'Size Target')}
                  </button>
                </div>
              </fieldset>

              {mode === 'target' && (
                <div className="space-y-2">
                  <PresetChips
                    label={pick('Maksimal ukuran file', 'Maximum file size')}
                    testId="compress-target"
                    options={targetOptions}
                    activeId={targetChoice}
                    onSelect={setTargetChoice}
                    disabled={isRunning}
                  />
                  {targetChoice === 'custom' && (
                    <div className="flex items-stretch gap-2">
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="any"
                        value={customValue}
                        disabled={isRunning}
                        onChange={(e) => setCustomValue(e.target.value)}
                        aria-label={pick('Ukuran maksimal', 'Maximum size')}
                        aria-invalid={!customValid}
                        className={`min-h-[44px] w-full min-w-0 rounded-md border bg-[#0A0A0C] px-3 font-mono text-sm text-zinc-100 focus:outline-none sm:min-h-[36px] ${
                          customValid ? 'border-white/[0.08] focus:border-[#38BDF8]' : 'border-red-500/50'
                        }`}
                      />
                      <div className="grid shrink-0 grid-cols-2 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                        {(['KB', 'MB'] as const).map((unit) => (
                          <button key={unit} type="button" aria-pressed={customUnit === unit} onClick={() => setCustomUnit(unit)} className={`${segmentBtn(customUnit === unit)} min-w-[44px]`}>
                            {unit}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {targetChoice === 'custom' && !customValid && (
                    <p className="text-[11px] text-red-400">{pick('Isi antara 50 KB dan 500 MB.', 'Enter between 50 KB and 500 MB.')}</p>
                  )}
                </div>
              )}

              <fieldset disabled={isRunning} className="space-y-1.5">
                <legend className="text-[11px] font-medium text-zinc-400">{pick('Kualitas foto di dalam PDF', 'Photo quality inside the PDF')}</legend>
                <div className="grid grid-cols-3 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                  {([
                    ['high', pick('Tinggi', 'High')],
                    ['balanced', pick('Seimbang', 'Balanced')],
                    ['small', pick('Hemat', 'Small')],
                  ] as const).map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={photoQuality === value} onClick={() => setPhotoQuality(value)} className={segmentBtn(photoQuality === value)}>
                      {label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] leading-relaxed text-zinc-500">
                  {pick('Teks & garis tidak tersentuh di langkah ini.', 'Text and vector lines are untouched in this step.')}
                </p>
              </fieldset>

              <FilenameInput
                id="compress-pdf-filename"
                testId="compress-pdf-filename"
                value={baseName}
                onChange={setBaseName}
                extension="pdf"
                fallbackBase={fallbackBase}
                timestampDate={result ? new Date(result.completedAt) : undefined}
                disabled={isRunning}
              />

              <div className="hidden space-y-2 md:block">
                <button
                  type="button"
                  onClick={() => void run()}
                  disabled={!canRun}
                  data-testid="compress-pdf-run"
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-zinc-500"
                >
                  {isRunning ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                      <span>{pick('Mengompres…', 'Compressing…')}</span>
                    </>
                  ) : (
                    <span>{result && !isStale ? pick('Kompres Lagi', 'Compress Again') : pick('Kompres PDF', 'Compress PDF')}</span>
                  )}
                </button>
                {isRunning && (
                  <button
                    type="button"
                    onClick={cancel}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#0A0A0C] px-3 text-xs font-medium text-zinc-400 hover:text-zinc-100 sm:min-h-[36px]"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>{pick('Batal', 'Cancel')}</span>
                  </button>
                )}
              </div>
            </div>
          </aside>

          <StickyMobileBar
            summary={
              result && !isStale && result.method !== 'original'
                ? `${formatBytes(result.inputBytes)} → ${formatBytes(result.outputBytes)}`
                : `${pdf.pageCount} ${pick('hal.', 'pg')} · ${formatBytes(pdf.size)}`
            }
            subsummary={mode === 'sharp' ? pick('Teks Tetap Tajam', 'Sharp Text') : targetBytes ? `< ${formatTargetSize(targetBytes)}` : pick('Target belum valid', 'Invalid target')}
            actionLabel={result && !isStale && result.method !== 'original' ? pick('Unduh PDF', 'Download PDF') : pick('Kompres', 'Compress')}
            onAction={result && !isStale && result.method !== 'original' ? download : () => void run()}
            disabled={result && !isStale && result.method !== 'original' ? false : !canRun}
            isLoading={isRunning}
            loadingLabel={pick('Mengompres…', 'Compressing…')}
            onCancel={isRunning ? cancel : undefined}
          />
        </div>
      )}
    </div>
  )
}

function ResultNotes({
  result,
  pick,
  onUseTarget,
}: {
  result: FinishedResult
  pick: (id: string, en: string) => string
  onUseTarget: () => void
}) {
  const notes: Array<{ tone: 'ok' | 'warn' | 'bad'; text: string; action?: 'target' | 'split' }> = []
  if (result.method === 'original') {
    if (result.metTarget) {
      notes.push({ tone: 'ok', text: pick('Ukurannya sudah di bawah target — file aslinya aman dipakai.', 'It’s already under the target — the original file is fine to use.') })
    } else if (result.mode === 'sharp') {
      notes.push({
        tone: 'warn',
        text: pick(
          'Tidak ada foto JPEG besar atau data sisa yang bisa dikecilkan di PDF ini tanpa mengubah teks jadi gambar. Coba mode Target Ukuran.',
          'This PDF has no large JPEG photos or leftover data to shrink without turning text into images. Try Size Target mode.',
        ),
        action: 'target',
      })
    }
  }
  if (result.method === 'optimized') {
    notes.push({ tone: 'ok', text: pick('Teks tetap tajam, bisa dicari & disalin.', 'Text stays sharp, searchable and copyable.') })
    if (result.recompressedPhotos > 0) {
      notes.push({
        tone: 'ok',
        text: pick(`${result.recompressedPhotos} foto di dalam PDF dikompres ulang.`, `${result.recompressedPhotos} embedded photos recompressed.`),
      })
    }
  }
  if (result.pagePixels) {
    const { width, height } = result.pagePixels
    notes.push({
      tone: 'warn',
      text: pick(
        `Supaya lebih kecil, halaman diubah jadi gambar (halaman 1: ${width}×${height} px). Teks tidak bisa dicari/disalin lagi — simpan juga file aslinya.`,
        `To get smaller, pages were turned into images (page 1: ${width}×${height} px). Text is no longer searchable — keep your original too.`,
      ),
    })
  }
  if (result.metTarget === false && result.targetBytes) {
    if (result.rasterBlocked) {
      notes.push({
        tone: 'warn',
        text: pick(
          'Halaman tidak diubah jadi gambar karena ada gambar atau font yang tidak bisa dibaca browser; isinya akan hilang.',
          'Pages were not turned into images because the browser can’t read an image or font in this PDF; it would be lost.',
        ),
      })
    } else if (result.method !== 'raster') {
      notes.push({
        tone: 'warn',
        text: pick(
          'Kalau halamannya diubah jadi gambar, ukurannya malah lebih besar, jadi teksnya dibiarkan.',
          'Turning the pages into images would make the file bigger, so the text was kept.',
        ),
      })
    }
    notes.push({
      tone: 'bad',
      text: pick(
        `Belum bisa di bawah ${formatTargetSize(result.targetBytes)} — ini hasil terkecil yang bisa dibuat. Coba target lebih longgar atau pecah PDF-nya.`,
        `Couldn’t get under ${formatTargetSize(result.targetBytes)} — this is the smallest result possible here. Try a looser target or split the PDF.`,
      ),
      action: 'split',
    })
  }

  return (
    <ul className="space-y-1.5">
      {notes.map((note) => {
        const Icon = note.tone === 'ok' ? CheckCircle2 : note.tone === 'warn' ? TriangleAlert : AlertCircle
        const color = note.tone === 'ok' ? 'text-emerald-400' : note.tone === 'warn' ? 'text-amber-300' : 'text-red-400'
        return (
          <li key={note.text} className="flex items-start gap-2 text-xs leading-relaxed text-zinc-300">
            <Icon className={`mt-px h-3.5 w-3.5 shrink-0 ${color}`} strokeWidth={1.75} aria-hidden="true" />
            <span>
              {note.text}{' '}
              {note.action === 'target' && (
                <button type="button" onClick={onUseTarget} className="inline-flex min-h-[44px] items-center font-medium text-[#38BDF8] underline underline-offset-2 sm:min-h-0">
                  {pick('Pakai Target Ukuran', 'Use Size Target')}
                </button>
              )}
              {note.action === 'split' && (
                <Link to="/split-pdf" className="inline-flex min-h-[44px] items-center font-medium text-[#38BDF8] underline underline-offset-2 sm:min-h-0">
                  {pick('Buka Split PDF', 'Open Split PDF')}
                </Link>
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
