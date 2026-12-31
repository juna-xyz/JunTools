import {
  AlertCircle,
  BadgeCheck,
  BriefcaseBusiness,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  ImageIcon,
  Loader2,
  Lock,
  RotateCcw,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PdfPageCanvas } from '../../components/pdf/PdfPageCanvas'
import { SignedPdfNotice } from '../../components/pdf/SignedPdfNotice'
import { toolErrorMessage } from '../../components/pdf/pdf-error'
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
import { downloadGenericBlob } from '../../core/download'
import { validatePdfFile } from '../../core/file-validator'
import { extractBaseName, withNameSuffix } from '../../core/filename'
import { formatBytes } from '../../core/format'
import { toFile } from '../../core/handoff'
import { decodeUserImageFile, imageToCanvas } from '../../core/image-input'
import { openPdfJsDocument, pdfBlob, readPdfFile, type PdfJsDocument } from '../../core/pdf-render'
import {
  drawWatermark,
  ensureWatermarkFont,
  watermarkImage,
  watermarkPdf,
  type WatermarkPattern,
  type WatermarkStyle,
} from '../../core/pdf-stamp'
import { useT } from '../../core/preferences'
import { useSuggestedName } from '../../core/useSuggestedName'
import { useWakeLock } from '../../core/useWakeLock'

const MAX_WATERMARK_PDF_BYTES = 100 * 1024 * 1024

type Input =
  | { kind: 'pdf'; name: string; size: number; bytes: Uint8Array; doc: PdfJsDocument; isSigned: boolean; close: () => void }
  | { kind: 'image'; name: string; size: number; canvas: HTMLCanvasElement; isPng: boolean }

type PresetId = 'verify' | 'job' | 'copy'

const COLORS = [
  { id: 'gray', hex: '#4B5563' },
  { id: 'red', hex: '#DC2626' },
  { id: 'blue', hex: '#1D4ED8' },
  { id: 'black', hex: '#111827' },
  { id: 'white', hex: '#FFFFFF' },
] as const

const segmentBtn = (active: boolean) =>
  `min-h-[44px] rounded px-2 text-xs font-medium transition-colors sm:min-h-[34px] ${
    active ? 'bg-[#17191F] text-zinc-50 ring-1 ring-white/[0.12]' : 'text-zinc-500 hover:text-zinc-300'
  }`

function SliderField({
  id,
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
}: {
  id: string
  label: string
  value: number
  display: string
  min: number
  max: number
  step: number
  onChange: (value: number) => void
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[11px] font-medium text-zinc-400">{label}</label>
        <span className="font-mono text-[11px] tabular-nums text-zinc-300">{display}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="jun-slider w-full"
      />
    </div>
  )
}

/** Scaled photo preview with the live watermark drawn on top (same relative sizes as the export). */
function ImagePreview({ source, style, label }: { source: HTMLCanvasElement; style: WatermarkStyle; label: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const scale = Math.min(1, 1400 / Math.max(source.width, source.height))
    canvas.width = Math.max(1, Math.round(source.width * scale))
    canvas.height = Math.max(1, Math.round(source.height * scale))
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    drawWatermark(ctx, canvas.width, canvas.height, style)
  }, [source, style])
  return (
    <div
      data-theme-preserve="dark"
      className="checker-preview overflow-hidden rounded-md border border-white/[0.10]"
      style={{ aspectRatio: `${source.width} / ${source.height}` }}
    >
      <canvas ref={canvasRef} role="img" aria-label={label} className="h-full w-full" />
    </div>
  )
}

export default function WatermarkDocPage() {
  const { locale, pick } = useT()
  const [input, setInput] = useState<Input | null>(null)
  const [pageIndex, setPageIndex] = useState(0)
  // A chosen preset is stored by id so its text follows the ID/EN switch; typing makes it custom
  const [presetId, setPresetId] = useState<PresetId | null>('verify')
  const [customText, setCustomText] = useState('')
  const [today] = useState(() => new Date())
  const [addDate, setAddDate] = useState(true)
  const [pattern, setPattern] = useState<WatermarkPattern>('diagonal')
  const [opacity, setOpacity] = useState(0.3)
  const [sizePct, setSizePct] = useState(6)
  const [angle, setAngle] = useState(30)
  const [color, setColor] = useState<string>(COLORS[0].hex)
  const [flatten, setFlatten] = useState(true)
  const [imageMime, setImageMime] = useState<'image/jpeg' | 'image/png'>('image/jpeg')
  const [fontReady, setFontReady] = useState(false)
  const [busy, setBusy] = useState<null | 'loading' | 'saving'>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [result, setResult] = useState<{ blob: Blob; completedAt: number; key: string; ext: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const wakeLockActive = useWakeLock(busy === 'saving')

  useEffect(() => {
    void ensureWatermarkFont().then(() => setFontReady(true))
  }, [])

  useEffect(() => () => abortRef.current?.abort(), [])
  useEffect(
    () => () => {
      if (input?.kind === 'pdf') input.close()
      if (input?.kind === 'image') input.canvas.width = 0
    },
    [input],
  )

  const presets = useMemo(
    () =>
      [
        { id: 'verify', label: pick('Verifikasi', 'Verification'), hint: pick('HANYA UNTUK VERIFIKASI', 'FOR VERIFICATION ONLY'), icon: BadgeCheck },
        { id: 'job', label: pick('Lamaran Kerja', 'Job Application'), hint: pick('UNTUK MELAMAR KERJA', 'FOR JOB APPLICATION'), icon: BriefcaseBusiness },
        { id: 'copy', label: pick('Salinan', 'Copy'), hint: pick('SALINAN — JANGAN DISALAHGUNAKAN', 'COPY — DO NOT MISUSE'), icon: Copy },
      ] satisfies ReadonlyArray<{ id: PresetId; label: string; hint: string; icon: typeof Copy }>,
    [pick],
  )
  const text = presetId ? (presets.find((p) => p.id === presetId)?.hint ?? '') : customText

  const dateLabel = useMemo(
    () => new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(today),
    [locale, today],
  )
  // No-break space keeps the "·" glued to the text when the centred pattern wraps
  const finalText = addDate && text.trim() ? `${text.trim()}\u00A0· ${dateLabel}` : text.trim()

  const style = useMemo<WatermarkStyle>(
    () => ({ text: finalText, pattern, opacity, sizePct, color, angle }),
    [angle, color, finalText, opacity, pattern, sizePct],
  )
  const decorate = useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number) => drawWatermark(ctx, w, h, style),
    [style],
  )

  const loadFile = useCallback(
    async (files: File[]) => {
      const file = files[0]
      if (!file) return
      setError(null)
      setBusy('loading')
      try {
        const isPdf = (await validatePdfFile(file)).valid
        if (isPdf) {
          const bytes = await readPdfFile(file, MAX_WATERMARK_PDF_BYTES)
          const opened = await openPdfJsDocument(bytes)
          setInput({ kind: 'pdf', name: file.name || pick('dokumen.pdf', 'document.pdf'), size: file.size, bytes, ...opened })
        } else {
          const handle = await decodeUserImageFile(file)
          try {
            const isPng = file.type === 'image/png' || /\.png$/i.test(file.name)
            setInput({
              kind: 'image',
              name: file.name || pick('foto.jpg', 'photo.jpg'),
              size: file.size,
              canvas: imageToCanvas(handle.source, handle.width, handle.height),
              isPng,
            })
            setImageMime(isPng ? 'image/png' : 'image/jpeg')
          } finally {
            handle.dispose()
          }
        }
        setPageIndex(0)
        setResult(null)
      } catch (err) {
        setError(toolErrorMessage(err, pick, MAX_WATERMARK_PDF_BYTES, true))
      } finally {
        setBusy(null)
      }
    },
    [pick],
  )

  const outputExt = input?.kind === 'pdf' ? 'pdf' : imageMime === 'image/png' ? 'png' : 'jpg'
  const settingsKey = `${JSON.stringify(style)}|${flatten}|${outputExt}`
  const isStale = Boolean(result && result.key !== settingsKey)
  const canRun = Boolean(input && finalText && !busy)
  const fallbackBase = withNameSuffix(
    extractBaseName(input?.name ?? '') || pick('dokumen', 'document'),
    'watermark',
  )
  const { name: baseName, setName: setBaseName } = useSuggestedName(fallbackBase)
  const outputName = useOutputName(baseName, fallbackBase, result?.ext ?? outputExt, result?.completedAt ?? null)

  const run = useCallback(async () => {
    if (!input || !canRun) return
    const controller = new AbortController()
    abortRef.current = controller
    setBusy('saving')
    setError(null)
    try {
      let blob: Blob
      if (input.kind === 'pdf') {
        setProgress({ done: 0, total: input.doc.numPages })
        const bytes = await watermarkPdf(input.bytes, style, {
          flatten,
          signal: controller.signal,
          onProgress: (done, total) => setProgress({ done, total }),
        })
        blob = pdfBlob(bytes)
      } else {
        blob = (await watermarkImage(input.canvas, input.canvas.width, input.canvas.height, style, imageMime)).blob
      }
      setResult({ blob, completedAt: Date.now(), key: settingsKey, ext: outputExt })
    } catch (err) {
      if (!controller.signal.aborted) setError(toolErrorMessage(err, pick, MAX_WATERMARK_PDF_BYTES))
    } finally {
      if (abortRef.current === controller) abortRef.current = null
      setBusy(null)
      setProgress(null)
    }
  }, [canRun, flatten, imageMime, input, outputExt, pick, settingsKey, style])

  const download = useCallback(() => {
    if (result) downloadGenericBlob(result.blob, outputName)
  }, [outputName, result])

  const pageCount = input?.kind === 'pdf' ? input.doc.numPages : 1

  return (
    <div className={`space-y-6 ${input ? 'pb-24 md:pb-0' : ''}`}>
      <ToolHeader
        suiteName="JunFiles"
        categoryLabel={pick('Dokumen', 'Document')}
        title={pick('Watermark KTP & Dokumen', 'ID & Document Watermark')}
        description={pick(
          'Kirim foto KTP atau dokumen dengan tulisan "HANYA UNTUK VERIFIKASI" supaya tidak disalahgunakan. Diproses di perangkatmu, tidak di-upload.',
          'Send ID or document copies stamped "FOR VERIFICATION ONLY" so they can’t be misused. Processed on your device, never uploaded.',
        )}
        rightSlot={input ? <div className="hidden sm:block"><PrivacyBadge variant="compact" /></div> : undefined}
      />

      <IncomingFiles onFiles={loadFile} hasFiles={Boolean(input)} />

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs text-zinc-100">
          <AlertCircle className="mt-px h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!input ? (
        <section className="mx-auto max-w-2xl space-y-4 pt-2 sm:pt-6">
          <Dropzone
            id="watermark-dropzone"
            multiple={false}
            disabled={busy === 'loading'}
            accept="application/pdf,.pdf,image/*,.heic,.heif"
            onFilesSelected={loadFile}
            title={busy === 'loading' ? pick('Membuka file…', 'Opening the file…') : pick('Tarik foto KTP/dokumen atau PDF ke sini', 'Drop an ID photo, document photo, or PDF here')}
            subtitle={pick('JPG · PNG · WebP · HEIC · PDF multi-halaman', 'JPG · PNG · WebP · HEIC · multi-page PDF')}
            buttonLabel={pick('Pilih File', 'Choose File')}
          />
          <div className="flex justify-center">
            <PrivacyBadge />
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#111216] p-3.5">
              <div className="flex min-w-0 items-center gap-3">
                {input.kind === 'pdf' ? (
                  <FileText className="h-5 w-5 shrink-0 text-zinc-100" strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <ImageIcon className="h-5 w-5 shrink-0 text-zinc-100" strokeWidth={1.5} aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-50" title={input.name}>{input.name}</p>
                  <p className="mt-0.5 font-mono text-xs tabular-nums text-zinc-400">
                    {input.kind === 'pdf'
                      ? `${pageCount} ${pick('halaman', 'pages')}`
                      : `${input.canvas.width}×${input.canvas.height}`}{' '}
                    · {formatBytes(input.size)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort()
                  setInput(null)
                  setResult(null)
                }}
                disabled={busy === 'saving'}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.16] hover:text-zinc-50 disabled:opacity-40 sm:min-h-[34px]"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                {pick('Ganti File', 'Change File')}
              </button>
            </div>

            {input.kind === 'pdf' && input.isSigned && <SignedPdfNotice />}

            {input.kind === 'pdf' && pageCount > 1 && (
              <div className="flex items-center justify-center gap-1">
                <button
                  type="button"
                  aria-label={pick('Halaman sebelumnya', 'Previous page')}
                  disabled={pageIndex === 0}
                  onClick={() => setPageIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-white/[0.10] bg-[#17191F] text-zinc-200 disabled:opacity-40 sm:h-9 sm:w-9"
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                </button>
                <span className="min-w-[88px] text-center font-mono text-xs tabular-nums text-zinc-300" aria-live="polite">
                  {pick('Hal.', 'Page')} {pageIndex + 1} / {pageCount}
                </span>
                <button
                  type="button"
                  aria-label={pick('Halaman berikutnya', 'Next page')}
                  disabled={pageIndex >= pageCount - 1}
                  onClick={() => setPageIndex((i) => Math.min(pageCount - 1, i + 1))}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-white/[0.10] bg-[#17191F] text-zinc-200 disabled:opacity-40 sm:h-9 sm:w-9"
                >
                  <ChevronRight className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                </button>
              </div>
            )}

            <div className="mx-auto w-full max-w-[640px]" data-testid="watermark-preview">
              {input.kind === 'pdf' ? (
                <PdfPageCanvas
                  key={fontReady ? 'font' : 'fallback'}
                  doc={input.doc}
                  pageNumber={pageIndex + 1}
                  decorate={decorate}
                  label={pick(`Pratinjau watermark halaman ${pageIndex + 1}`, `Watermark preview, page ${pageIndex + 1}`)}
                />
              ) : (
                <ImagePreview key={fontReady ? 'font' : 'fallback'} source={input.canvas} style={style} label={pick('Pratinjau watermark', 'Watermark preview')} />
              )}
            </div>

            {busy === 'saving' && progress && (
              <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-4">
                <ProgressBar
                  current={progress.done}
                  total={Math.max(1, progress.total)}
                  label={pick(`Memberi watermark halaman ${Math.min(progress.done + 1, progress.total)}/${progress.total}…`, `Watermarking page ${Math.min(progress.done + 1, progress.total)}/${progress.total}…`)}
                />
                {wakeLockActive && <p className="mt-2 font-mono text-[11px] text-zinc-500">{pick('Layar dijaga tetap menyala…', 'Keeping the screen awake…')}</p>}
              </div>
            )}

            {result && busy !== 'saving' && (
              <section data-testid="watermark-result" aria-label={pick('Hasil watermark', 'Watermark result')} className="animate-enter-up space-y-3 rounded-lg border border-white/[0.14] bg-[#111216] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-zinc-50">{pick('Watermark siap', 'Watermark ready')} · <span className="font-mono">{formatBytes(result.blob.size)}</span></p>
                  <CompletedTimestampBadge timestamp={result.completedAt} />
                </div>
                {isStale && <p className="text-xs text-amber-300">{pick('Pengaturan berubah — tekan Buat lagi untuk menerapkan.', 'Settings changed — press Create again to apply.')}</p>}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={download}
                    data-testid="watermark-download"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[36px]"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    {pick('Unduh', 'Download')} .{result.ext}
                  </button>
                  <ShareFileButton blob={result.blob} fileName={outputName} />
                </div>
                <ContinueWith kind={result.ext === 'pdf' ? 'pdf' : 'image'} files={() => [toFile(result.blob, outputName)]} />
              </section>
            )}
          </div>

          <aside aria-label={pick('Pengaturan watermark', 'Watermark settings')} className="w-full lg:sticky lg:top-[72px]">
            <div className="space-y-4 rounded-lg border border-white/[0.08] bg-[#111216] p-4">
              <PresetChips
                label={pick('Tulisan cepat', 'Quick text')}
                testId="watermark-presets"
                options={presets.map(({ id, label, icon }) => ({ id, label, icon }))}
                activeId={presetId}
                onSelect={setPresetId}
                disabled={busy === 'saving'}
              />

              <div className="space-y-1.5">
                <label htmlFor="watermark-text" className="text-[11px] font-medium text-zinc-400">{pick('Tulisan watermark', 'Watermark text')}</label>
                <input
                  id="watermark-text"
                  type="text"
                  value={text}
                  maxLength={80}
                  onChange={(e) => {
                    setPresetId(null)
                    setCustomText(e.target.value)
                  }}
                  placeholder={pick('Contoh: KHUSUS PENDAFTARAN BANK ABC', 'e.g. ONLY FOR ABC BANK SIGN-UP')}
                  className="min-h-[44px] w-full rounded-md border border-white/[0.08] bg-[#0A0A0C] px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#38BDF8] focus:outline-none sm:min-h-[36px]"
                />
                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs text-zinc-300 sm:min-h-[32px]">
                  <input type="checkbox" checked={addDate} onChange={(e) => setAddDate(e.target.checked)} className="h-4 w-4 accent-[#38BDF8]" />
                  {pick(`Tambah tanggal (${dateLabel})`, `Add date (${dateLabel})`)}
                </label>
              </div>

              <fieldset className="space-y-1.5">
                <legend className="text-[11px] font-medium text-zinc-400">{pick('Pola', 'Pattern')}</legend>
                <div className="grid grid-cols-2 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                  <button type="button" aria-pressed={pattern === 'diagonal'} onClick={() => { setPattern('diagonal'); setSizePct(6) }} className={segmentBtn(pattern === 'diagonal')}>
                    {pick('Diagonal berulang', 'Repeated diagonal')}
                  </button>
                  <button type="button" aria-pressed={pattern === 'center'} onClick={() => { setPattern('center'); setSizePct(10) }} className={segmentBtn(pattern === 'center')}>
                    {pick('Satu di tengah', 'Single, centred')}
                  </button>
                </div>
              </fieldset>

              <SliderField id="wm-opacity" label={pick('Transparansi', 'Opacity')} value={opacity} display={`${Math.round(opacity * 100)}%`} min={0.1} max={0.7} step={0.05} onChange={setOpacity} />
              <SliderField id="wm-size" label={pick('Ukuran tulisan', 'Text size')} value={sizePct} display={`${sizePct}%`} min={3} max={16} step={1} onChange={setSizePct} />
              <SliderField id="wm-angle" label={pick('Kemiringan', 'Angle')} value={angle} display={`${angle}°`} min={-60} max={60} step={5} onChange={setAngle} />

              <div role="radiogroup" aria-label={pick('Warna tulisan', 'Text colour')} className="flex flex-wrap gap-1.5">
                {COLORS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={color === option.hex}
                    aria-label={pick(
                      { gray: 'Abu-abu', red: 'Merah', blue: 'Biru', black: 'Hitam', white: 'Putih' }[option.id],
                      { gray: 'Grey', red: 'Red', blue: 'Blue', black: 'Black', white: 'White' }[option.id],
                    )}
                    onClick={() => setColor(option.hex)}
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-md border sm:h-9 sm:w-9 ${color === option.hex ? 'border-[#38BDF8]' : 'border-white/[0.10]'}`}
                  >
                    <span className="h-5 w-5 rounded-full ring-1 ring-black/20" style={{ backgroundColor: option.hex }} />
                  </button>
                ))}
              </div>

              {input.kind === 'pdf' ? (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-3">
                  <input type="checkbox" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#38BDF8]" />
                  <span className="space-y-0.5">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-100">
                      <Lock className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                      {pick('Kunci permanen (disarankan untuk KTP)', 'Lock permanently (recommended for IDs)')}
                    </span>
                    <span className="block text-[11px] leading-relaxed text-zinc-500">
                      {pick(
                        'Watermark menyatu dengan halaman sehingga tidak bisa dihapus di aplikasi PDF. Teks di PDF jadi gambar.',
                        'The watermark is merged into each page so PDF editors can’t remove it. PDF text becomes an image.',
                      )}
                    </span>
                  </span>
                </label>
              ) : (
                <fieldset className="space-y-1.5">
                  <legend className="text-[11px] font-medium text-zinc-400">{pick('Format hasil', 'Output format')}</legend>
                  <div className="grid grid-cols-2 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                    <button type="button" aria-pressed={imageMime === 'image/jpeg'} onClick={() => setImageMime('image/jpeg')} className={segmentBtn(imageMime === 'image/jpeg')}>JPG</button>
                    <button type="button" aria-pressed={imageMime === 'image/png'} onClick={() => setImageMime('image/png')} className={segmentBtn(imageMime === 'image/png')}>PNG</button>
                  </div>
                </fieldset>
              )}

              <FilenameInput
                id="watermark-filename"
                testId="watermark-filename"
                value={baseName}
                onChange={setBaseName}
                extension={outputExt}
                fallbackBase={fallbackBase}
                timestampDate={result ? new Date(result.completedAt) : undefined}
                disabled={busy === 'saving'}
              />

              <div className="hidden md:block">
                <button
                  type="button"
                  onClick={() => void run()}
                  disabled={!canRun}
                  data-testid="watermark-run"
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-zinc-500"
                >
                  {busy === 'saving' && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />}
                  {pick('Buat Watermark', 'Create Watermark')}
                </button>
                {busy === 'saving' && input.kind === 'pdf' && (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center rounded-md border border-white/[0.08] bg-[#0A0A0C] px-3 text-xs font-medium text-zinc-400 hover:text-zinc-100 sm:min-h-[36px]"
                  >
                    {pick('Batal', 'Cancel')}
                  </button>
                )}
              </div>
            </div>
          </aside>

          <StickyMobileBar
            summary={finalText || pick('Isi tulisan dulu', 'Add text first')}
            subsummary={input.name}
            actionLabel={result && !isStale ? pick('Unduh', 'Download') : pick('Buat Watermark', 'Create')}
            onAction={result && !isStale ? download : () => void run()}
            disabled={result && !isStale ? false : !canRun}
            isLoading={busy === 'saving'}
            onCancel={input.kind === 'pdf' ? () => abortRef.current?.abort() : undefined}
          />
        </div>
      )}
    </div>
  )
}
