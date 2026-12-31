import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eraser,
  FileText,
  ImageUp,
  Info,
  Loader2,
  PenLine,
  RotateCcw,
  Type,
  Undo2,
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
import { ShareFileButton } from '../../components/ui/ShareFileButton'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import { downloadGenericBlob } from '../../core/download'
import { extractBaseName, withNameSuffix } from '../../core/filename'
import { formatBytes } from '../../core/format'
import { toFile } from '../../core/handoff'
import { decodeUserImageFile, IMAGE_INPUT_ACCEPT, imageToCanvas } from '../../core/image-input'
import {
  getDisplayedPageSize,
  openPdfJsDocument,
  pdfBlob,
  readPdfFile,
  type PdfJsDocument,
} from '../../core/pdf-render'
import {
  composeSignatureStamp,
  extractInkFromPhoto,
  loadSignatureFonts,
  renderTypedSignature,
  SIGNATURE_FONTS,
  stampPngsOnPdf,
  type NormalizedRect,
  type SignatureFontId,
} from '../../core/pdf-stamp'
import { useT } from '../../core/preferences'
import { useSuggestedName } from '../../core/useSuggestedName'
import { fitRect, heightForWidth } from './placement'
import { PlacementBox } from './PlacementBox'
import { SignaturePad, type SignaturePadHandle } from './SignaturePad'

const MAX_SIGN_INPUT_BYTES = 100 * 1024 * 1024
const INKS = [
  { id: 'black', hex: '#111827' },
  { id: 'blue', hex: '#1D4ED8' },
] as const

type SourceTab = 'draw' | 'photo' | 'type'

interface LoadedPdf {
  name: string
  size: number
  bytes: Uint8Array
  doc: PdfJsDocument
  isSigned: boolean
  close: () => void
}

interface Placement {
  rect: NormalizedRect
  pageAspect: number
}

interface Stamp {
  png: Uint8Array
  url: string
  aspect: number
}

const tabBtn = (active: boolean) =>
  `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded px-2 text-xs font-medium transition-colors sm:min-h-[34px] ${
    active ? 'bg-[#17191F] text-zinc-50 ring-1 ring-white/[0.12]' : 'text-zinc-500 hover:text-zinc-300'
  }`

const ghostBtn =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-white/[0.10] bg-[#17191F] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.20] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[34px]'

export default function SignPdfPage() {
  const { locale, pick } = useT()
  const [pdf, setPdf] = useState<LoadedPdf | null>(null)
  const [pageIndex, setPageIndex] = useState(0)
  const [pageAspect, setPageAspect] = useState(0.7071)
  const [placements, setPlacements] = useState<Record<number, Placement>>({})
  const [stamp, setStamp] = useState<Stamp | null>(null)
  const [tab, setTab] = useState<SourceTab>('draw')
  const [ink, setInk] = useState<string>(INKS[0].hex)
  const [addDate, setAddDate] = useState(false)
  const [strokeCount, setStrokeCount] = useState(0)
  const [typedName, setTypedName] = useState('')
  const [fontId, setFontId] = useState<SignatureFontId>('caveat')
  const [fontsReady, setFontsReady] = useState(false)
  const [photoSource, setPhotoSource] = useState<HTMLCanvasElement | null>(null)
  const [busy, setBusy] = useState<null | 'loading' | 'photo' | 'stamp' | 'saving'>(null)
  const [result, setResult] = useState<{ blob: Blob; completedAt: number; key: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const padRef = useRef<SignaturePadHandle | null>(null)
  const creatorRef = useRef<HTMLDivElement | null>(null)
  const previewRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => () => pdf?.close(), [pdf])
  useEffect(() => () => { if (stamp) URL.revokeObjectURL(stamp.url) }, [stamp])

  const pageCount = pdf?.doc.numPages ?? 0

  useEffect(() => {
    if (!pdf) return
    let cancelled = false
    void pdf.doc.getPage(pageIndex + 1).then((page) => {
      if (cancelled) return
      const size = getDisplayedPageSize(page)
      setPageAspect(size.width / size.height)
    })
    return () => {
      cancelled = true
    }
  }, [pageIndex, pdf])

  // Live preview for the photo / typed sources (the drawing pad is its own preview)
  const previewUrl = useMemo(() => {
    if (tab === 'draw') return null
    const canvas =
      tab === 'photo'
        ? photoSource
          ? extractInkFromPhoto(photoSource, photoSource.width, photoSource.height, ink)
          : null
        : fontsReady
          ? renderTypedSignature(typedName, fontId, ink)
          : null
    if (!canvas) return null
    const url = canvas.toDataURL('image/png')
    canvas.width = 0
    return url
  }, [fontId, fontsReady, ink, photoSource, tab, typedName])

  useEffect(() => {
    if (tab !== 'type' || fontsReady) return
    void loadSignatureFonts().then(() => setFontsReady(true))
  }, [fontsReady, tab])

  const loadPdf = useCallback(
    async (files: File[]) => {
      const file = files[0]
      if (!file) return
      setError(null)
      setBusy('loading')
      try {
        const bytes = await readPdfFile(file, MAX_SIGN_INPUT_BYTES)
        const opened = await openPdfJsDocument(bytes)
        setPdf({ name: file.name || pick('dokumen.pdf', 'document.pdf'), size: file.size, bytes, ...opened })
        setPageIndex(0)
        setPlacements({})
        setResult(null)
      } catch (err) {
        setError(toolErrorMessage(err, pick, MAX_SIGN_INPUT_BYTES))
      } finally {
        setBusy(null)
      }
    },
    [pick],
  )

  const loadPhoto = useCallback(
    async (files: File[]) => {
      const file = files[0]
      if (!file) return
      setError(null)
      setBusy('photo')
      try {
        const handle = await decodeUserImageFile(file)
        try {
          setPhotoSource(imageToCanvas(handle.source, handle.width, handle.height, 0, 2000))
        } finally {
          handle.dispose()
        }
      } catch (err) {
        setError(toolErrorMessage(err, pick))
      } finally {
        setBusy(null)
      }
    },
    [pick],
  )

  const defaultRect = useCallback(
    (aspect: number, imageAspect: number): NormalizedRect => {
      const width = 0.32
      return fitRect({ x: 0.6, y: 0.74, width, height: heightForWidth(width, aspect, imageAspect) }, aspect, imageAspect)
    },
    [],
  )

  const applySignature = useCallback(async () => {
    const signature =
      tab === 'draw'
        ? padRef.current?.exportCanvas() ?? null
        : tab === 'photo'
          ? photoSource
            ? extractInkFromPhoto(photoSource, photoSource.width, photoSource.height, ink)
            : null
          : renderTypedSignature(typedName, fontId, ink)
    if (!signature) {
      setError(
        tab === 'photo'
          ? pick('Tinta tidak terdeteksi. Pakai foto tanda tangan di kertas polos yang terang.', 'No ink found. Use a photo of the signature on plain, bright paper.')
          : pick('Buat tanda tangan dulu ya.', 'Create a signature first.'),
      )
      return
    }
    setError(null)
    setBusy('stamp')
    try {
      const caption = addDate
        ? new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())
        : null
      const { png, aspect } = await composeSignatureStamp(signature, caption, ink)
      const url = URL.createObjectURL(new Blob([png as Uint8Array<ArrayBuffer>], { type: 'image/png' }))
      setStamp({ png, url, aspect })
      setPlacements((prev) => {
        const next: Record<number, Placement> = {}
        for (const [key, placement] of Object.entries(prev)) {
          next[Number(key)] = { ...placement, rect: fitRect(placement.rect, placement.pageAspect, aspect) }
        }
        if (!next[pageIndex]) next[pageIndex] = { rect: defaultRect(pageAspect, aspect), pageAspect }
        return next
      })
      previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (err) {
      setError(toolErrorMessage(err, pick))
    } finally {
      signature.width = 0
      setBusy(null)
    }
  }, [addDate, defaultRect, fontId, ink, locale, pageAspect, pageIndex, photoSource, pick, tab, typedName])

  const placeHere = () => {
    if (!stamp) return
    setPlacements((prev) => ({ ...prev, [pageIndex]: { rect: defaultRect(pageAspect, stamp.aspect), pageAspect } }))
  }

  const removeHere = () =>
    setPlacements((prev) => {
      const next = { ...prev }
      delete next[pageIndex]
      return next
    })

  const placeOnAllPages = async () => {
    if (!pdf || !stamp) return
    const source = placements[pageIndex]?.rect ?? defaultRect(pageAspect, stamp.aspect)
    const next: Record<number, Placement> = {}
    for (let i = 0; i < pdf.doc.numPages; i += 1) {
      const page = await pdf.doc.getPage(i + 1)
      const size = getDisplayedPageSize(page)
      const aspect = size.width / size.height
      next[i] = { rect: fitRect({ ...source }, aspect, stamp.aspect), pageAspect: aspect }
    }
    setPlacements(next)
  }

  const placedCount = Object.keys(placements).length
  const resultKey = useMemo(() => `${stamp?.url ?? ''}|${JSON.stringify(placements)}`, [placements, stamp])
  const isStale = Boolean(result && result.key !== resultKey)
  const canSave = Boolean(pdf && stamp && placedCount > 0 && !busy)

  const fallbackBase = withNameSuffix(
    extractBaseName(pdf?.name ?? '', 'pdf') || pick('dokumen', 'document'),
    pick('ttd', 'signed'),
  )
  const { name: baseName, setName: setBaseName } = useSuggestedName(fallbackBase)
  const outputName = useOutputName(baseName, fallbackBase, 'pdf', result?.completedAt ?? null)

  const save = useCallback(async () => {
    if (!pdf || !stamp || !canSave) return
    setBusy('saving')
    setError(null)
    try {
      const stamps = Object.entries(placements).map(([key, placement]) => ({
        pageIndex: Number(key),
        rect: placement.rect,
        png: stamp.png,
      }))
      const bytes = await stampPngsOnPdf(pdf.bytes, stamps)
      setResult({ blob: pdfBlob(bytes), completedAt: Date.now(), key: resultKey })
    } catch (err) {
      setError(toolErrorMessage(err, pick, MAX_SIGN_INPUT_BYTES))
    } finally {
      setBusy(null)
    }
  }, [canSave, pdf, pick, placements, resultKey, stamp])

  const download = useCallback(() => {
    if (result) downloadGenericBlob(result.blob, outputName)
  }, [outputName, result])

  const resetAll = () => {
    setPdf(null)
    setPlacements({})
    setResult(null)
    setError(null)
  }

  const currentPlacement = placements[pageIndex]
  const canUseSignature =
    !busy && (tab === 'draw' ? strokeCount > 0 : tab === 'photo' ? Boolean(photoSource) : typedName.trim().length > 0)

  return (
    <div className={`space-y-6 ${pdf ? 'pb-24 md:pb-0' : ''}`}>
      <ToolHeader
        suiteName="JunFiles"
        categoryLabel="PDF"
        title={pick('Tanda Tangan PDF', 'Sign PDF')}
        description={pick(
          'Tanda tangani PDF langsung di HP atau laptop — gambar, foto tanda tangan, atau ketik nama. File tidak pernah di-upload.',
          'Sign a PDF right on your phone or laptop — draw, photograph, or type your signature. Files are never uploaded.',
        )}
        rightSlot={pdf ? <div className="hidden sm:block"><PrivacyBadge variant="compact" /></div> : undefined}
      />

      <IncomingFiles onFiles={loadPdf} hasFiles={Boolean(pdf)} />

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs text-zinc-100">
          <AlertCircle className="mt-px h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!pdf ? (
        <section className="mx-auto max-w-2xl space-y-4 pt-2 sm:pt-6">
          <Dropzone
            id="sign-pdf-dropzone"
            multiple={false}
            disabled={busy === 'loading'}
            accept="application/pdf,.pdf"
            onFilesSelected={loadPdf}
            title={busy === 'loading' ? pick('Membuka PDF…', 'Opening the PDF…') : pick('Tarik PDF yang mau ditandatangani ke sini', 'Drop the PDF you want to sign here')}
            subtitle={pick('Surat, formulir, kontrak · diproses di browser, tidak di-upload', 'Letters, forms, contracts · processed in your browser, never uploaded')}
            buttonLabel={pick('Pilih PDF', 'Choose PDF')}
          />
          <div className="flex justify-center">
            <PrivacyBadge />
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <div ref={previewRef} className="min-w-0 scroll-mt-20 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#111216] p-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <FileText className="h-5 w-5 shrink-0 text-zinc-100" strokeWidth={1.5} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-50" title={pdf.name}>{pdf.name}</p>
                  <p className="mt-0.5 font-mono text-xs tabular-nums text-zinc-400">
                    {pageCount} {pick('halaman', 'pages')} · {formatBytes(pdf.size)}
                  </p>
                </div>
              </div>
              <button type="button" onClick={resetAll} disabled={busy !== null} className={ghostBtn}>
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span>{pick('Ganti PDF', 'Change PDF')}</span>
              </button>
            </div>

            {pdf.isSigned && <SignedPdfNotice />}

            {!stamp && (
              <button
                type="button"
                onClick={() => creatorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[#38BDF8] bg-[#38BDF8]/10 px-3 text-xs font-medium text-[#38BDF8] lg:hidden"
              >
                <PenLine className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                {pick('Buat tanda tanganmu dulu ↓', 'Create your signature first ↓')}
              </button>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={pick('Halaman sebelumnya', 'Previous page')}
                  disabled={pageIndex === 0}
                  onClick={() => setPageIndex((i) => Math.max(0, i - 1))}
                  className={`${ghostBtn} w-11 px-0 sm:w-9`}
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
                  className={`${ghostBtn} w-11 px-0 sm:w-9`}
                >
                  <ChevronRight className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                </button>
              </div>
              {stamp && (
                <div className="flex flex-wrap gap-1.5">
                  {currentPlacement ? (
                    <button type="button" onClick={removeHere} className={ghostBtn}>
                      <Eraser className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      {pick('Hapus dari halaman ini', 'Remove from this page')}
                    </button>
                  ) : (
                    <button type="button" onClick={placeHere} className={ghostBtn} data-testid="sign-place-here">
                      <PenLine className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      {pick('Tempel di halaman ini', 'Place on this page')}
                    </button>
                  )}
                  {pageCount > 1 && (
                    <button type="button" onClick={() => void placeOnAllPages()} className={ghostBtn} data-testid="sign-place-all">
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      {pick('Semua halaman (paraf)', 'All pages (initials)')}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="mx-auto w-full max-w-[640px]">
              <PdfPageCanvas
                doc={pdf.doc}
                pageNumber={pageIndex + 1}
                label={pick(`Pratinjau halaman ${pageIndex + 1}`, `Preview of page ${pageIndex + 1}`)}
              >
                {stamp && currentPlacement && (
                  <PlacementBox
                    rect={currentPlacement.rect}
                    imageUrl={stamp.url}
                    imageAspect={stamp.aspect}
                    pageAspect={currentPlacement.pageAspect}
                    label={pick('Tanda tangan: geser untuk memindah, tombol panah juga bisa', 'Signature: drag to move, arrow keys work too')}
                    removeLabel={pick('Hapus tanda tangan dari halaman ini', 'Remove signature from this page')}
                    onChange={(rect) => setPlacements((prev) => ({ ...prev, [pageIndex]: { ...prev[pageIndex], rect } }))}
                    onRemove={removeHere}
                  />
                )}
              </PdfPageCanvas>
            </div>
            {stamp && (
              <p className="text-center text-[11px] text-zinc-500">
                {pick('Geser untuk memindah · tarik titik biru di sudut untuk ubah ukuran', 'Drag to move · pull the blue corner dot to resize')}
              </p>
            )}

            {result && (
              <section
                data-testid="sign-pdf-result"
                aria-label={pick('Hasil tanda tangan', 'Signed result')}
                className="animate-enter-up space-y-3 rounded-lg border border-white/[0.14] bg-[#111216] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-zinc-50">
                    {pick(`PDF ditandatangani di ${placedCount} halaman`, `PDF signed on ${placedCount} page(s)`)}
                  </p>
                  <CompletedTimestampBadge timestamp={result.completedAt} />
                </div>
                {isStale && (
                  <p className="text-xs text-amber-300">
                    {pick('Ada perubahan setelah disimpan — tekan Buat PDF lagi.', 'Changed after saving — press Create PDF again.')}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={download}
                    data-testid="sign-pdf-download"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[36px]"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    {pick('Unduh PDF', 'Download PDF')} · {formatBytes(result.blob.size)}
                  </button>
                  <ShareFileButton blob={result.blob} fileName={outputName} />
                </div>
                <ContinueWith kind="pdf" files={() => [toFile(result.blob, outputName)]} />
              </section>
            )}
          </div>

          <aside aria-label={pick('Buat & simpan tanda tangan', 'Create & save signature')} className="w-full space-y-4 lg:sticky lg:top-[72px]">
            <div ref={creatorRef} className="scroll-mt-20 space-y-3.5 rounded-lg border border-white/[0.08] bg-[#111216] p-4">
              <h2 className="text-xs font-semibold tracking-wide text-zinc-100 uppercase">{pick('1 · Buat tanda tangan', '1 · Create signature')}</h2>
              <div role="tablist" aria-label={pick('Cara membuat tanda tangan', 'How to create the signature')} className="grid grid-cols-3 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                {([
                  ['draw', pick('Gambar', 'Draw'), PenLine],
                  ['photo', pick('Foto', 'Photo'), ImageUp],
                  ['type', pick('Ketik', 'Type'), Type],
                ] as const).map(([id, label, Icon]) => (
                  <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={tabBtn(tab === id)} data-testid={`sign-tab-${id}`}>
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>

              {tab === 'draw' && (
                <div className="space-y-2">
                  <SignaturePad
                    ref={padRef}
                    ink={ink}
                    label={pick('Area menggambar tanda tangan', 'Signature drawing area')}
                    placeholder={pick('Tanda tangan di sini pakai jari atau mouse', 'Sign here with your finger or mouse')}
                    onStrokeCountChange={setStrokeCount}
                  />
                  <div className="flex gap-1.5">
                    <button type="button" className={ghostBtn} disabled={strokeCount === 0} onClick={() => padRef.current?.undo()}>
                      <Undo2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      {pick('Urungkan', 'Undo')}
                    </button>
                    <button type="button" className={ghostBtn} disabled={strokeCount === 0} onClick={() => padRef.current?.clear()}>
                      <Eraser className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      {pick('Hapus', 'Clear')}
                    </button>
                  </div>
                </div>
              )}

              {tab === 'photo' && (
                <div className="space-y-2">
                  <Dropzone
                    compact
                    id="sign-photo-dropzone"
                    multiple={false}
                    accept={IMAGE_INPUT_ACCEPT}
                    disabled={busy === 'photo'}
                    onFilesSelected={loadPhoto}
                    compactTitle={photoSource ? pick('Ganti foto', 'Change photo') : pick('Foto tanda tangan', 'Signature photo')}
                    compactHint={pick('di kertas putih, cahaya terang', 'on white paper, good light')}
                    buttonLabel={pick('Pilih', 'Choose')}
                  />
                  <p className="text-[11px] leading-relaxed text-zinc-500">
                    {pick('Latar kertas dihapus otomatis; tinta diwarnai ulang sesuai pilihan.', 'The paper background is removed automatically; ink is recoloured to your choice.')}
                  </p>
                </div>
              )}

              {tab === 'type' && (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={typedName}
                    maxLength={60}
                    onChange={(e) => setTypedName(e.target.value)}
                    placeholder={pick('Ketik nama lengkap', 'Type your full name')}
                    aria-label={pick('Nama untuk tanda tangan', 'Name for the signature')}
                    className="min-h-[44px] w-full rounded-md border border-white/[0.08] bg-[#0A0A0C] px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#38BDF8] focus:outline-none sm:min-h-[36px]"
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    {SIGNATURE_FONTS.map((font) => (
                      <button
                        key={font.id}
                        type="button"
                        aria-pressed={fontId === font.id}
                        onClick={() => setFontId(font.id)}
                        className={`min-h-[44px] rounded-md border px-2 text-lg transition-colors sm:min-h-[40px] ${
                          fontId === font.id ? 'border-[#38BDF8] bg-[#38BDF8]/10 text-[#38BDF8]' : 'border-white/[0.10] bg-[#0A0A0C] text-[#F4F4F5] hover:border-white/[0.22]'
                        }`}
                        style={{ fontFamily: `'${font.family}', cursive`, fontWeight: font.weight }}
                      >
                        {pick(font.label, font.id === 'caveat' ? 'Casual' : font.id === 'dancing' ? 'Neat' : 'Elegant')}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {tab !== 'draw' && previewUrl && (
                <div data-theme-preserve="dark" className="flex h-28 items-center justify-center rounded-md border border-white/[0.10] bg-white p-3">
                  <img src={previewUrl} alt={pick('Pratinjau tanda tangan', 'Signature preview')} className="max-h-full max-w-full object-contain" />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div role="radiogroup" aria-label={pick('Warna tinta', 'Ink colour')} className="flex items-center gap-1.5">
                  {INKS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={ink === option.hex}
                      aria-label={option.id === 'black' ? pick('Tinta hitam', 'Black ink') : pick('Tinta biru', 'Blue ink')}
                      onClick={() => setInk(option.hex)}
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-md border sm:h-9 sm:w-9 ${
                        ink === option.hex ? 'border-[#38BDF8]' : 'border-white/[0.10]'
                      }`}
                    >
                      <span className="h-5 w-5 rounded-full" style={{ backgroundColor: option.hex }} />
                    </button>
                  ))}
                </div>
                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs text-zinc-300 sm:min-h-[36px]">
                  <input type="checkbox" checked={addDate} onChange={(e) => setAddDate(e.target.checked)} className="h-4 w-4 accent-[#38BDF8]" />
                  {pick('Tambah tanggal hari ini', 'Add today’s date')}
                </label>
              </div>

              <button
                type="button"
                onClick={() => void applySignature()}
                disabled={!canUseSignature}
                data-testid="sign-use-signature"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-zinc-500 sm:min-h-[38px]"
              >
                {busy === 'stamp' || busy === 'photo' ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" /> : null}
                {stamp ? pick('Perbarui tanda tangan', 'Update signature') : pick('Pakai tanda tangan ini', 'Use this signature')}
              </button>
            </div>

            <div className="space-y-3.5 rounded-lg border border-white/[0.08] bg-[#111216] p-4">
              <h2 className="text-xs font-semibold tracking-wide text-zinc-100 uppercase">{pick('2 · Simpan', '2 · Save')}</h2>
              <p className="font-mono text-[11px] text-zinc-400">
                {placedCount > 0
                  ? pick(`Tanda tangan dipasang di ${placedCount} halaman`, `Signature placed on ${placedCount} page(s)`)
                  : pick('Belum ada tanda tangan di halaman', 'No signature placed yet')}
              </p>
              <FilenameInput
                id="sign-pdf-filename"
                testId="sign-pdf-filename"
                value={baseName}
                onChange={setBaseName}
                extension="pdf"
                fallbackBase={fallbackBase}
                timestampDate={result ? new Date(result.completedAt) : undefined}
                disabled={busy === 'saving'}
              />
              <button
                type="button"
                onClick={() => void save()}
                disabled={!canSave}
                data-testid="sign-pdf-save"
                className="hidden min-h-[40px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-zinc-500 md:inline-flex"
              >
                {busy === 'saving' && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />}
                {pick('Buat PDF Bertanda Tangan', 'Create Signed PDF')}
              </button>
              <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-zinc-500">
                <Info className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                {pick(
                  'Ini tanda tangan gambar (visual), bukan tanda tangan elektronik tersertifikasi (PSrE/BSrE).',
                  'This is a visual (image) signature, not a certified electronic signature.',
                )}
              </p>
            </div>
          </aside>

          <StickyMobileBar
            summary={placedCount > 0 ? pick(`${placedCount} halaman bertanda tangan`, `${placedCount} page(s) signed`) : pick('Belum ada tanda tangan', 'No signature yet')}
            subsummary={pdf.name}
            actionLabel={result && !isStale ? pick('Unduh PDF', 'Download PDF') : pick('Buat PDF', 'Create PDF')}
            onAction={result && !isStale ? download : () => void save()}
            disabled={result && !isStale ? false : !canSave}
            isLoading={busy === 'saving'}
            loadingLabel={pick('Menyimpan…', 'Saving…')}
          />
        </div>
      )}
    </div>
  )
}
