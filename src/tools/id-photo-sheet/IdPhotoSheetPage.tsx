import {
  AlertCircle,
  CreditCard,
  Download,
  Info,
  Loader2,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  RotateCw,
  ScanLine,
  TriangleAlert,
  UserSquare,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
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
import { ShareFileButton } from '../../components/ui/ShareFileButton'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import { downloadGenericBlob } from '../../core/download'
import { toFile } from '../../core/handoff'
import {
  BACKGROUND_COLORS,
  KTP_SIZE,
  layoutKtpSheet,
  layoutPhotoSheet,
  mmToPx,
  PAPER_SIZES,
  PHOTO_SIZES,
  PRINT_DPI,
  renderSheet,
  replacePlainBackground,
  sheetToPdf,
  type BackgroundColorId,
  type PaperId,
  type PhotoSizeId,
  type SheetLayout,
} from '../../core/id-photo-layout'
import { decodeUserImageFile, IMAGE_INPUT_ACCEPT, imageToCanvas } from '../../core/image-input'
import { withJpegDpi } from '../../core/jpeg-metadata'
import { canvasToBlob, pdfBlob, yieldToBrowser } from '../../core/pdf-render'
import { useT } from '../../core/preferences'
import { useSuggestedName } from '../../core/useSuggestedName'
import { CropFrame } from './CropFrame'
import { INITIAL_CROP, MAX_ZOOM, renderCrop, type CropState } from './crop'

type Mode = 'photo' | 'ktp'
type Background = 'original' | BackgroundColorId

interface Picture {
  full: HTMLCanvasElement
  preview: HTMLCanvasElement
}

const KTP_ASPECT = KTP_SIZE.widthMm / KTP_SIZE.heightMm
const PREVIEW_PHOTO_DPI = 150
const PREVIEW_SHEET_DPI = 50

const segmentBtn = (active: boolean) =>
  `min-h-[44px] rounded px-2 text-xs font-medium transition-colors sm:min-h-[34px] ${
    active ? 'bg-[#17191F] text-zinc-50 ring-1 ring-white/[0.12]' : 'text-zinc-500 hover:text-zinc-300'
  }`
const ghostBtn =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-white/[0.10] bg-[#17191F] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.20] disabled:opacity-40 sm:min-h-[34px]'

async function loadPicture(file: File): Promise<Picture> {
  const handle = await decodeUserImageFile(file)
  try {
    const full = imageToCanvas(handle.source, handle.width, handle.height, 0, 4096)
    return { full, preview: imageToCanvas(full, full.width, full.height, 0, 1400) }
  } finally {
    handle.dispose()
  }
}

function rotatePicture(picture: Picture): Picture {
  return {
    full: imageToCanvas(picture.full, picture.full.width, picture.full.height, 90, 4096),
    preview: imageToCanvas(picture.preview, picture.preview.width, picture.preview.height, 90, 1400),
  }
}

function paintInto(target: HTMLCanvasElement | null, source: HTMLCanvasElement) {
  if (!target) return
  target.width = source.width
  target.height = source.height
  target.getContext('2d')?.drawImage(source, 0, 0)
}

function ZoomSlider({ value, onChange, label }: { value: CropState; onChange: (next: CropState) => void; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="shrink-0 text-[11px] text-zinc-500">{label}</span>
      <input
        type="range"
        min={1}
        max={MAX_ZOOM}
        step={0.01}
        value={value.zoom}
        aria-label={label}
        onChange={(e) => onChange({ ...value, zoom: Number(e.target.value) })}
        className="jun-slider w-full"
      />
    </div>
  )
}

export default function IdPhotoSheetPage() {
  const { pick } = useT()
  const [mode, setMode] = useState<Mode>('photo')
  const [photo, setPhoto] = useState<Picture | null>(null)
  const [photoCrop, setPhotoCrop] = useState<CropState>(INITIAL_CROP)
  const [size, setSize] = useState<PhotoSizeId>('3x4')
  const [background, setBackground] = useState<Background>('original')
  const [tolerance, setTolerance] = useState(22)
  const [paper, setPaper] = useState<PaperId>('a4')
  const [copies, setCopies] = useState<number | null>(null)
  const [cutLines, setCutLines] = useState(true)
  const [front, setFront] = useState<Picture | null>(null)
  const [back, setBack] = useState<Picture | null>(null)
  const [frontCrop, setFrontCrop] = useState<CropState>(INITIAL_CROP)
  const [backCrop, setBackCrop] = useState<CropState>(INITIAL_CROP)
  const [ktpPaper, setKtpPaper] = useState<'a4' | 'f4'>('a4')
  const [pictureVersion, setPictureVersion] = useState(0)
  const [coverage, setCoverage] = useState<number | null>(null)
  const [busy, setBusy] = useState<null | 'loading' | 'saving'>(null)
  const [result, setResult] = useState<{ pdf: Blob; jpg: Blob; completedAt: number; key: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const photoPreviewRef = useRef<HTMLCanvasElement | null>(null)
  const sheetPreviewRef = useRef<HTMLCanvasElement | null>(null)

  const photoAspect = PHOTO_SIZES[size].widthMm / PHOTO_SIZES[size].heightMm
  const capacity = useMemo(() => layoutPhotoSheet(paper, size).capacity, [paper, size])
  const copyCount = copies === null ? capacity : Math.min(copies, capacity)

  const layout = useMemo<SheetLayout>(() => {
    if (mode === 'photo') return layoutPhotoSheet(paper, size, copyCount)
    const ktp = layoutKtpSheet(ktpPaper)
    return { ...ktp, slots: ktp.slots.slice(0, back ? 2 : 1) }
  }, [back, copyCount, ktpPaper, mode, paper, size])

  const ready = mode === 'photo' ? Boolean(photo) : Boolean(front)
  const settingsKey = JSON.stringify({ mode, photoCrop, size, background, tolerance, paper, copyCount, cutLines, frontCrop, backCrop, ktpPaper, pictureVersion })
  const isStale = Boolean(result && result.key !== settingsKey)

  // Debounced live preview: one photo (with the new backdrop) + the whole sheet in miniature
  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => {
      try {
        let images: HTMLCanvasElement[]
        if (mode === 'photo' && photo) {
          const spec = PHOTO_SIZES[size]
          const cropped = renderCrop(photo.preview, photoAspect, photoCrop, mmToPx(spec.widthMm, PREVIEW_PHOTO_DPI), mmToPx(spec.heightMm, PREVIEW_PHOTO_DPI))
          if (background !== 'original') {
            setCoverage(replacePlainBackground(cropped, BACKGROUND_COLORS[background], tolerance).coverage)
          } else {
            setCoverage(null)
          }
          paintInto(photoPreviewRef.current, cropped)
          images = [cropped]
        } else {
          const w = mmToPx(KTP_SIZE.widthMm, PREVIEW_PHOTO_DPI)
          const h = mmToPx(KTP_SIZE.heightMm, PREVIEW_PHOTO_DPI)
          images = [front, back]
            .map((pic, i) => (pic ? renderCrop(pic.preview, KTP_ASPECT, i === 0 ? frontCrop : backCrop, w, h) : null))
            .filter((c): c is HTMLCanvasElement => c !== null)
        }
        const sheet = renderSheet(layout, { images, cutLines, roundedCorners: mode === 'ktp', dpi: PREVIEW_SHEET_DPI })
        paintInto(sheetPreviewRef.current, sheet)
        sheet.width = 0
        for (const image of images) image.width = 0
      } catch {
        // Preview only; generation reports real errors
      }
    }, 120)
    return () => clearTimeout(timer)
  }, [back, backCrop, background, cutLines, front, frontCrop, layout, mode, photo, photoAspect, photoCrop, ready, size, tolerance])

  const loadInto = useCallback(
    (slot: 'photo' | 'front' | 'back') => async (files: File[]) => {
      const file = files[0]
      if (!file) return
      setError(null)
      setBusy('loading')
      try {
        const picture = await loadPicture(file)
        if (slot === 'photo') {
          setPhoto(picture)
          setPhotoCrop(INITIAL_CROP)
        } else if (slot === 'front') {
          setFront(picture)
          setFrontCrop(INITIAL_CROP)
        } else {
          setBack(picture)
          setBackCrop(INITIAL_CROP)
        }
        setPictureVersion((v) => v + 1)
      } catch (err) {
        setError(toolErrorMessage(err, pick))
      } finally {
        setBusy(null)
      }
    },
    [pick],
  )

  const rotate = (slot: 'photo' | 'front' | 'back') => {
    if (slot === 'photo' && photo) {
      setPhoto(rotatePicture(photo))
      setPhotoCrop(INITIAL_CROP)
    } else if (slot === 'front' && front) {
      setFront(rotatePicture(front))
      setFrontCrop(INITIAL_CROP)
    } else if (slot === 'back' && back) {
      setBack(rotatePicture(back))
      setBackCrop(INITIAL_CROP)
    }
    setPictureVersion((v) => v + 1)
  }

  const fallbackBase =
    mode === 'photo' ? pick(`pas-foto-${size}`, `id-photo-${size}`) : pick('cetak-ktp', 'id-card-print')
  const { name: baseName, setName: setBaseName } = useSuggestedName(fallbackBase)
  const pdfName = useOutputName(baseName, fallbackBase, 'pdf', result?.completedAt ?? null)
  const jpgName = useOutputName(baseName, fallbackBase, 'jpg', result?.completedAt ?? null)

  const generate = useCallback(async () => {
    if (!ready || busy) return
    setBusy('saving')
    setError(null)
    await yieldToBrowser()
    const canvases: HTMLCanvasElement[] = []
    try {
      if (mode === 'photo' && photo) {
        const spec = PHOTO_SIZES[size]
        const cropped = renderCrop(photo.full, photoAspect, photoCrop, mmToPx(spec.widthMm), mmToPx(spec.heightMm))
        if (background !== 'original') replacePlainBackground(cropped, BACKGROUND_COLORS[background], tolerance)
        canvases.push(cropped)
      } else {
        const w = mmToPx(KTP_SIZE.widthMm)
        const h = mmToPx(KTP_SIZE.heightMm)
        if (front) canvases.push(renderCrop(front.full, KTP_ASPECT, frontCrop, w, h))
        if (back) canvases.push(renderCrop(back.full, KTP_ASPECT, backCrop, w, h))
      }
      const sheet = renderSheet(layout, { images: canvases, cutLines, roundedCorners: mode === 'ktp' })
      canvases.push(sheet)
      const jpg = await withJpegDpi(await canvasToBlob(sheet, 'image/jpeg', 0.92), PRINT_DPI)
      const pdf = pdfBlob(await sheetToPdf(jpg, layout))
      setResult({ pdf, jpg, completedAt: Date.now(), key: settingsKey })
    } catch (err) {
      setError(toolErrorMessage(err, pick))
    } finally {
      for (const canvas of canvases) canvas.width = 0
      setBusy(null)
    }
  }, [back, backCrop, background, busy, cutLines, front, frontCrop, layout, mode, photo, photoAspect, photoCrop, pick, ready, settingsKey, size, tolerance])

  const sizeOptions = (Object.keys(PHOTO_SIZES) as PhotoSizeId[]).map((id) => ({
    id,
    label: PHOTO_SIZES[id].label,
    hint: `${mmToPx(PHOTO_SIZES[id].widthMm)}×${mmToPx(PHOTO_SIZES[id].heightMm)} px`,
  }))
  const backgroundOptions: ReadonlyArray<{ id: Background; label: string; swatch: string | null }> = [
    { id: 'original', label: pick('Asli', 'Original'), swatch: null },
    { id: 'red', label: pick('Merah', 'Red'), swatch: BACKGROUND_COLORS.red },
    { id: 'blue', label: pick('Biru', 'Blue'), swatch: BACKGROUND_COLORS.blue },
    { id: 'white', label: pick('Putih', 'White'), swatch: BACKGROUND_COLORS.white },
  ]

  const sheetAspect = layout.paperWidthMm / layout.paperHeightMm
  const summary =
    mode === 'photo'
      ? `${copyCount} × ${PHOTO_SIZES[size].label} · ${PAPER_SIZES[paper].label}`
      : `KTP ${back ? pick('depan + belakang', 'front + back') : pick('depan', 'front')} · ${PAPER_SIZES[ktpPaper].label}`

  const renderSlot = (slot: 'front' | 'back') => {
    const picture = slot === 'front' ? front : back
    const crop = slot === 'front' ? frontCrop : backCrop
    const setCrop = slot === 'front' ? setFrontCrop : setBackCrop
    const title = slot === 'front' ? pick('Sisi depan', 'Front side') : pick('Sisi belakang (opsional)', 'Back side (optional)')
    return (
      <div key={slot} className="space-y-2 rounded-lg border border-white/[0.08] bg-[#111216] p-3">
        <p className="text-xs font-medium text-zinc-200">{title}</p>
        {picture ? (
          <>
            <CropFrame image={picture.preview} aspect={KTP_ASPECT} value={crop} onChange={setCrop} guide="card" label={pick(`Atur posisi ${title}`, `Adjust ${title}`)} />
            <ZoomSlider value={crop} onChange={setCrop} label="Zoom" />
            <div className="flex gap-1.5">
              <button type="button" className={ghostBtn} onClick={() => rotate(slot)}>
                <RotateCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                {pick('Putar', 'Rotate')}
              </button>
              <label className={`${ghostBtn} cursor-pointer`}>
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                {pick('Ganti', 'Replace')}
                <input type="file" accept={IMAGE_INPUT_ACCEPT} className="sr-only" onChange={(e) => { const f = e.target.files; if (f?.length) void loadInto(slot)(Array.from(f)); e.target.value = '' }} />
              </label>
            </div>
          </>
        ) : (
          <Dropzone
            compact
            id={`ktp-${slot}-dropzone`}
            multiple={false}
            accept={IMAGE_INPUT_ACCEPT}
            disabled={busy === 'loading'}
            onFilesSelected={loadInto(slot)}
            compactTitle={pick('Pilih foto', 'Choose photo')}
            compactHint={pick('KTP difoto lurus dari atas', 'ID card shot straight from above')}
            buttonLabel={pick('Pilih', 'Choose')}
          />
        )}
      </div>
    )
  }

  return (
    <div className={`space-y-6 ${ready ? 'pb-24 md:pb-0' : ''}`}>
      <ToolHeader
        suiteName="JunFiles"
        categoryLabel={pick('Dokumen', 'Document')}
        title={pick('Pas Foto & Cetak KTP', 'ID Photo & ID Card Print')}
        description={pick(
          'Susun pas foto 2×3, 3×4, 4×6 atau KTP bolak-balik di kertas A4/F4 siap cetak dengan ukuran asli. Bisa ganti latar merah/biru.',
          'Lay out 2×3, 3×4, 4×6 cm photos or a two-sided ID card on A4/F4 paper at true size. Swap the backdrop to red/blue.',
        )}
        rightSlot={ready ? <div className="hidden sm:block"><PrivacyBadge variant="compact" /></div> : undefined}
      />

      <IncomingFiles onFiles={loadInto('photo')} hasFiles={ready} />

      <div role="tablist" aria-label={pick('Jenis cetakan', 'Print type')} className="grid max-w-md grid-cols-2 rounded-md border border-white/[0.08] bg-[#111216] p-0.5">
        <button type="button" role="tab" aria-selected={mode === 'photo'} onClick={() => setMode('photo')} className={`${segmentBtn(mode === 'photo')} inline-flex items-center justify-center gap-1.5`} data-testid="idphoto-mode-photo">
          <UserSquare className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
          {pick('Pas Foto', 'ID Photo')}
        </button>
        <button type="button" role="tab" aria-selected={mode === 'ktp'} onClick={() => setMode('ktp')} className={`${segmentBtn(mode === 'ktp')} inline-flex items-center justify-center gap-1.5`} data-testid="idphoto-mode-ktp">
          <CreditCard className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
          {pick('KTP Bolak-Balik', 'Two-sided ID')}
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs text-zinc-100">
          <AlertCircle className="mt-px h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="min-w-0 space-y-4">
          {mode === 'photo' ? (
            photo ? (
              <div className="grid gap-4 sm:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
                <div className="space-y-2">
                  <CropFrame image={photo.preview} aspect={photoAspect} value={photoCrop} onChange={setPhotoCrop} guide="face" label={pick('Atur posisi wajah: geser & zoom', 'Position the face: drag & zoom')} />
                  <ZoomSlider value={photoCrop} onChange={setPhotoCrop} label="Zoom" />
                  <p className="text-[11px] leading-relaxed text-zinc-500">{pick('Taruh wajah di dalam oval, bahu di garis bawah.', 'Keep the face inside the oval, shoulders on the lower line.')}</p>
                  <div className="flex gap-1.5">
                    <button type="button" className={ghostBtn} onClick={() => rotate('photo')}>
                      <RotateCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      {pick('Putar', 'Rotate')}
                    </button>
                    <label className={`${ghostBtn} cursor-pointer`}>
                      <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      {pick('Ganti Foto', 'Replace Photo')}
                      <input type="file" accept={IMAGE_INPUT_ACCEPT} className="sr-only" onChange={(e) => { const f = e.target.files; if (f?.length) void loadInto('photo')(Array.from(f)); e.target.value = '' }} />
                    </label>
                  </div>
                </div>
                <div className="space-y-3">
                  <div className="flex items-end gap-3">
                    <div data-theme-preserve="dark" className="w-24 shrink-0 overflow-hidden rounded-[3px] border border-white/[0.10] bg-white" style={{ aspectRatio: String(photoAspect) }}>
                      <canvas ref={photoPreviewRef} role="img" aria-label={pick('Pratinjau pas foto', 'ID photo preview')} className="h-full w-full" data-testid="idphoto-photo-preview" />
                    </div>
                    <p className="pb-1 font-mono text-[11px] text-zinc-400">
                      {PHOTO_SIZES[size].label}
                      <br />
                      {mmToPx(PHOTO_SIZES[size].widthMm)}×{mmToPx(PHOTO_SIZES[size].heightMm)} px · 300 DPI
                    </p>
                  </div>
                  {background !== 'original' && coverage !== null && (coverage < 0.08 || coverage > 0.8) && (
                    <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-amber-300">
                      <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                      {coverage < 0.08
                        ? pick('Latar polos tidak terdeteksi. Naikkan toleransi, atau pakai foto berlatar polos & terang.', 'No plain backdrop found. Raise the tolerance or use a photo with a plain, bright backdrop.')
                        : pick('Sebagian wajah/baju ikut terganti. Turunkan toleransi.', 'Parts of the face/clothes got replaced. Lower the tolerance.')}
                    </p>
                  )}
                  <div data-theme-preserve="dark" className="mx-auto max-w-[280px] overflow-hidden rounded-[3px] border border-white/[0.10] bg-white shadow-sm" style={{ aspectRatio: String(sheetAspect) }}>
                    <canvas ref={sheetPreviewRef} role="img" aria-label={pick('Pratinjau lembar cetak', 'Print sheet preview')} className="h-full w-full" data-testid="idphoto-sheet-preview" />
                  </div>
                  <p className="text-center font-mono text-[11px] text-zinc-400">{summary}</p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <Dropzone
                  id="idphoto-dropzone"
                  multiple={false}
                  accept={IMAGE_INPUT_ACCEPT}
                  disabled={busy === 'loading'}
                  onFilesSelected={loadInto('photo')}
                  title={busy === 'loading' ? pick('Membuka foto…', 'Opening the photo…') : pick('Tarik foto wajah ke sini atau pilih dari galeri', 'Drop a face photo here or pick from your gallery')}
                  subtitle={pick('Paling bagus: menghadap depan, latar polos, cahaya rata', 'Best: facing forward, plain backdrop, even light')}
                  buttonLabel={pick('Pilih Foto', 'Choose Photo')}
                />
                <div className="flex justify-center"><PrivacyBadge /></div>
              </div>
            )
          ) : (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {renderSlot('front')}
                {renderSlot('back')}
              </div>
              <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-zinc-500">
                <ScanLine className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span>
                  {pick('Foto KTP-nya miring? Luruskan dulu pakai ', 'Is the ID photo skewed? Straighten it first with ')}
                  <Link to="/doc-scanner" className="font-medium text-[#38BDF8] underline underline-offset-2">{pick('Foto Dokumen', 'Doc Scanner')}</Link>
                  {pick(' (pilih preset Scan KTP).', ' (choose the ID card preset).')}
                </span>
              </p>
              {front && (
                <div className="space-y-2">
                  <div data-theme-preserve="dark" className="mx-auto max-w-[280px] overflow-hidden rounded-[3px] border border-white/[0.10] bg-white shadow-sm" style={{ aspectRatio: String(sheetAspect) }}>
                    <canvas ref={sheetPreviewRef} role="img" aria-label={pick('Pratinjau lembar cetak KTP', 'ID card print sheet preview')} className="h-full w-full" data-testid="idphoto-sheet-preview" />
                  </div>
                  <p className="text-center font-mono text-[11px] text-zinc-400">{summary} · 85,6×53,98 mm</p>
                </div>
              )}
            </div>
          )}

          {result && busy !== 'saving' && (
            <section data-testid="idphoto-result" aria-label={pick('Lembar cetak siap', 'Print sheet ready')} className="animate-enter-up space-y-3 rounded-lg border border-white/[0.14] bg-[#111216] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-zinc-50">{pick('Lembar cetak siap', 'Print sheet ready')}</p>
                <CompletedTimestampBadge timestamp={result.completedAt} />
              </div>
              {isStale && <p className="text-xs text-amber-300">{pick('Ada perubahan — tekan Buat lagi untuk menerapkan.', 'Something changed — press Create again to apply.')}</p>}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => downloadGenericBlob(result.pdf, pdfName)} data-testid="idphoto-download-pdf" className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[36px]">
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  PDF · {pick('siap cetak', 'print-ready')}
                </button>
                <button type="button" onClick={() => downloadGenericBlob(result.jpg, jpgName)} data-testid="idphoto-download-jpg" className={ghostBtn}>
                  <Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  JPG
                </button>
                <ShareFileButton blob={result.pdf} fileName={pdfName} />
              </div>
              <ContinueWith kind="pdf" files={() => [toFile(result.pdf, pdfName)]} />
              <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-zinc-400">
                <Printer className="mt-px h-3.5 w-3.5 shrink-0 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                {pick('Saat mencetak, pilih skala 100% / "Ukuran sebenarnya" (bukan "Sesuaikan halaman") agar ukurannya pas.', 'When printing, choose 100% / "Actual size" (not "Fit to page") so sizes stay exact.')}
              </p>
            </section>
          )}
        </div>

        <aside aria-label={pick('Pengaturan cetak', 'Print settings')} className="w-full lg:sticky lg:top-[72px]">
          <div className="space-y-4 rounded-lg border border-white/[0.08] bg-[#111216] p-4">
            {mode === 'photo' ? (
              <>
                <PresetChips label={pick('Ukuran pas foto', 'Photo size')} testId="idphoto-size" options={sizeOptions} activeId={size} onSelect={setSize} />
                <fieldset className="space-y-1.5">
                  <legend className="text-[11px] font-medium text-zinc-400">{pick('Warna latar', 'Backdrop colour')}</legend>
                  <div className="grid grid-cols-4 gap-1.5">
                    {backgroundOptions.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={background === option.id}
                        data-testid={`idphoto-bg-${option.id}`}
                        onClick={() => setBackground(option.id)}
                        className={`inline-flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-md border text-[11px] font-medium transition-colors sm:min-h-[48px] ${
                          background === option.id ? 'border-[#38BDF8] bg-[#38BDF8]/10 text-[#38BDF8]' : 'border-white/[0.10] bg-[#0A0A0C] text-[#F4F4F5] hover:border-white/[0.22]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="h-3.5 w-3.5 rounded-full ring-1 ring-black/20"
                          style={option.swatch ? { backgroundColor: option.swatch } : { background: 'conic-gradient(#9CA3AF 0 25%, #F4F4F5 0 50%, #9CA3AF 0 75%, #F4F4F5 0)' }}
                        />
                        {option.label}
                      </button>
                    ))}
                  </div>
                  {background !== 'original' && (
                    <>
                      <div className="flex items-center gap-2 pt-1">
                        <label htmlFor="idphoto-tolerance" className="shrink-0 text-[11px] text-zinc-500">{pick('Toleransi', 'Tolerance')}</label>
                        <input id="idphoto-tolerance" type="range" min={6} max={45} step={1} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} className="jun-slider w-full" />
                        <span className="w-6 text-right font-mono text-[11px] tabular-nums text-zinc-300">{tolerance}</span>
                      </div>
                      <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-zinc-500">
                        <Info className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                        {pick('Paling rapi untuk foto berlatar polos & terang (tanpa AI). Cek pratinjau, terutama di rambut.', 'Works best on plain, bright backdrops (no AI). Check the preview, especially around hair.')}
                      </p>
                    </>
                  )}
                </fieldset>
                <fieldset className="space-y-1.5">
                  <legend className="text-[11px] font-medium text-zinc-400">{pick('Kertas', 'Paper')}</legend>
                  <div className="grid grid-cols-3 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                    {(['a4', 'f4', '4r'] as const).map((id) => (
                      <button key={id} type="button" aria-pressed={paper === id} onClick={() => setPaper(id)} className={segmentBtn(paper === id)}>
                        {id === '4r' ? '4R' : id.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-zinc-400">{pick('Jumlah foto', 'Number of photos')}</p>
                  <div className="flex items-center gap-1.5">
                    <button type="button" aria-label={pick('Kurangi', 'Fewer')} disabled={copyCount <= 1} onClick={() => setCopies(Math.max(1, copyCount - 1))} className={`${ghostBtn} w-11 px-0 sm:w-9`}>
                      <Minus className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                    </button>
                    <span className="min-w-[56px] text-center font-mono text-sm tabular-nums text-zinc-100" aria-live="polite">{copyCount}</span>
                    <button type="button" aria-label={pick('Tambah', 'More')} disabled={copyCount >= capacity} onClick={() => setCopies(Math.min(capacity, copyCount + 1))} className={`${ghostBtn} w-11 px-0 sm:w-9`}>
                      <Plus className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                    </button>
                    <button type="button" aria-pressed={copies === null} onClick={() => setCopies(null)} className={`${ghostBtn} ${copies === null ? 'border-[#38BDF8] text-[#38BDF8]' : ''}`}>
                      {pick(`Penuh (${capacity})`, `Full (${capacity})`)}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <fieldset className="space-y-1.5">
                <legend className="text-[11px] font-medium text-zinc-400">{pick('Kertas', 'Paper')}</legend>
                <div className="grid grid-cols-2 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                  {(['a4', 'f4'] as const).map((id) => (
                    <button key={id} type="button" aria-pressed={ktpPaper === id} onClick={() => setKtpPaper(id)} className={segmentBtn(ktpPaper === id)}>
                      {id.toUpperCase()}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] leading-relaxed text-zinc-500">{pick('Ukuran KTP asli 85,6 × 53,98 mm (skala 1:1, 300 DPI).', 'True ID card size 85.6 × 53.98 mm (1:1 scale, 300 DPI).')}</p>
              </fieldset>
            )}

            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs text-zinc-300 sm:min-h-[32px]">
              <input type="checkbox" checked={cutLines} onChange={(e) => setCutLines(e.target.checked)} className="h-4 w-4 accent-[#38BDF8]" />
              {pick('Garis potong tipis', 'Thin cut lines')}
            </label>

            <FilenameInput
              id="idphoto-filename"
              testId="idphoto-filename"
              value={baseName}
              onChange={setBaseName}
              extension="pdf"
              fallbackBase={fallbackBase}
              timestampDate={result ? new Date(result.completedAt) : undefined}
              disabled={busy === 'saving'}
            />

            <button
              type="button"
              onClick={() => void generate()}
              disabled={!ready || busy !== null}
              data-testid="idphoto-generate"
              className="hidden min-h-[40px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-zinc-500 md:inline-flex"
            >
              {busy === 'saving' && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />}
              {pick('Buat Lembar Cetak', 'Create Print Sheet')}
            </button>
          </div>
        </aside>
      </div>

      {ready && (
        <StickyMobileBar
          summary={summary}
          subsummary={result && !isStale ? pick('Siap diunduh', 'Ready to download') : pick('Siap dibuat', 'Ready to create')}
          actionLabel={result && !isStale ? pick('Unduh PDF', 'Download PDF') : pick('Buat Lembar', 'Create Sheet')}
          onAction={result && !isStale ? () => downloadGenericBlob(result.pdf, pdfName) : () => void generate()}
          isLoading={busy === 'saving'}
          loadingLabel={pick('Menyusun…', 'Building…')}
        />
      )}
    </div>
  )
}
