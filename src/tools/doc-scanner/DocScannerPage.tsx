import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Cpu,
  Crop,
  Download,
  FileArchive,
  FileText,
  IdCard,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  RotateCw,
  ScanLine,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  VideoOff,
} from 'lucide-react'
import { useRef, type ChangeEvent } from 'react'
import { PrivacyBadge } from '../../components/layout/PrivacyBadge'
import { ToolHeader } from '../../components/layout/ToolHeader'
import { CompletedTimestampBadge } from '../../components/ui/CompletedTimestampBadge'
import { ContinueWith } from '../../components/ui/ContinueWith'
import { FilenameInput } from '../../components/ui/FilenameInput'
import { IncomingFiles } from '../../components/ui/IncomingFiles'
import { PresetChips, type PresetChipOption } from '../../components/ui/PresetChips'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import {
  AUTO_CAPTURE_COOLDOWN_MS,
  DOC_PAPER_SIZES,
  type DocFilterId,
  type DocPaperSizePreset,
} from '../../core/doc-scanner/vision'
import { sanitizeFilename } from '../../core/filename'
import { formatBytes } from '../../core/format'
import { useAutoTimestamp, useT } from '../../core/preferences'
import { CornerCropEditor } from './components/CornerCropEditor'
import { useDocScanner } from './hooks/useDocScanner'
import type { DocExportImageFormat } from './types'

const DOC_FILTERS: ReadonlyArray<{
  id: DocFilterId
  labelId: string
  labelEn: string
  hintId: string
  hintEn: string
}> = [
  {
    id: 'original',
    labelId: 'Original',
    labelEn: 'Original',
    hintId: 'Tanpa filter',
    hintEn: 'Unfiltered',
  },
  {
    id: 'magic',
    labelId: 'Magic Enhance',
    labelEn: 'Magic Enhance',
    hintId: 'Bebas bayangan & tajam',
    hintEn: 'Shadow-free & crisp',
  },
  {
    id: 'grayscale',
    labelId: 'Grayscale',
    labelEn: 'Grayscale',
    hintId: 'Abu-abu merata',
    hintEn: 'Balanced gray',
  },
  {
    id: 'bw',
    labelId: 'B&W Crisp',
    labelEn: 'B&W Crisp',
    hintId: 'Cetak B&W Sauvola',
    hintEn: 'Sauvola B&W print',
  },
]

const PAPER_SIZE_OPTIONS: ReadonlyArray<{
  id: DocPaperSizePreset
  shortId: string
  shortEn: string
}> = [
  { id: 'auto', shortId: 'Auto', shortEn: 'Auto' },
  { id: 'a4', shortId: 'A4', shortEn: 'A4' },
  { id: 'f4', shortId: 'F4', shortEn: 'F4' },
  { id: 'letter', shortId: 'Letter', shortEn: 'Letter' },
  { id: 'id-card', shortId: 'KTP / ID', shortEn: 'ID Card' },
  { id: 'free', shortId: 'Bebas', shortEn: 'Free' },
]

type ScanPresetId = 'ktp' | 'a4' | 'f4'

// One tap = paper ratio + Magic filter; the manual paper/filter controls stay available and just deselect the chip
const SCAN_PRESET_PAPER: Record<ScanPresetId, DocPaperSizePreset> = {
  ktp: 'id-card',
  a4: 'a4',
  f4: 'f4',
}

const IMAGE_EXPORT_FORMATS: readonly DocExportImageFormat[] = ['jpg', 'png', 'webp']

export default function DocScannerPage() {
  const { pick } = useT()
  const { autoTimestamp } = useAutoTimestamp()
  const {
    captureMode,
    setCaptureMode,
    defaultFilter,
    setDefaultFilter,
    paperSizePreset,
    setPaperSizePreset,
    setPagePaperSize,
    aiEnabled,
    aiStatus,
    aiCached,
    aiBackend,
    aiDownloadProgress,
    activeDetectionEngine,
    lastCompletedAt,
    toggleAiEngine,
    clearAiModelCache,
    cameraStatus,
    facingMode,
    liveQuad,
    autoStabilityProgress,
    autoCooldownRemainingMs,
    autoCaptureFlash,
    isLowLight,
    pages,
    activePage,
    selectedPageId,
    setSelectedPageId,
    pendingCrop,
    duplicateAlert,
    keepDuplicatePage,
    deleteDuplicatePage,
    outputBaseName,
    defaultBaseName,
    setOutputBaseName,
    zipImageFormat,
    setZipImageFormat,
    isBusy,
    isExporting,
    statusMessage,
    error,
    setVideoRef,
    startCamera,
    stopCamera,
    switchCamera,
    captureManualShutter,
    uploadFiles,
    autoDetectCropDraft,
    confirmCropDraft,
    cancelCropDraft,
    openEditCorners,
    rotatePage,
    setPageFilter,
    applyFilterToAll,
    movePage,
    deletePage,
    clearAllPages,
    downloadPdf,
    downloadActiveImage,
    downloadZip,
    shareDocument,
    makePdfFile,
  } = useDocScanner()

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const addMoreFileInputRef = useRef<HTMLInputElement | null>(null)

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : []
    e.target.value = ''
    if (files.length > 0) {
      void uploadFiles(files)
    }
  }

  const activeIndex = activePage ? pages.findIndex((p) => p.id === activePage.id) : -1
  const previewDate = lastCompletedAt ? new Date(lastCompletedAt) : undefined
  const pdfNamePreview = sanitizeFilename(outputBaseName, 'pdf', {
    fallbackBase: defaultBaseName,
    includeTimestamp: autoTimestamp,
    timestampDate: previewDate,
  })
  const zipNamePreview = sanitizeFilename(outputBaseName, 'zip', {
    fallbackBase: defaultBaseName,
    includeTimestamp: autoTimestamp,
    timestampDate: previewDate,
  })
  const scanPresetOptions: readonly PresetChipOption<ScanPresetId>[] = [
    {
      id: 'ktp',
      label: pick('Scan KTP / Kartu', 'ID card scan'),
      hint: pick('Rasio KTP · Magic', 'ID ratio · Magic'),
      icon: IdCard,
    },
    {
      id: 'a4',
      label: pick('Dokumen A4', 'A4 document'),
      hint: 'Auto-crop · Magic',
      icon: FileText,
    },
    {
      id: 'f4',
      label: pick('Dokumen F4 / Folio', 'F4 / Folio document'),
      hint: 'Auto-crop · Magic',
      icon: FileText,
    },
  ]
  // Chips mirror what NEW captures will use; null as soon as paper or filter is changed by hand
  const activeScanPreset =
    defaultFilter === 'magic'
      ? ((Object.keys(SCAN_PRESET_PAPER) as ScanPresetId[]).find(
          (id) => SCAN_PRESET_PAPER[id] === paperSizePreset,
        ) ?? null)
      : null
  const applyScanPreset = (id: ScanPresetId) => {
    setDefaultFilter('magic')
    // Same path as the paper-size buttons: re-renders the open page and sets the default for new captures
    if (activePage) setPagePaperSize(activePage.id, SCAN_PRESET_PAPER[id])
    else setPaperSizePreset(SCAN_PRESET_PAPER[id])
  }
  const livePolygonPts = liveQuad
    ? liveQuad.map((p) => `${(p.x * 100).toFixed(2)},${(p.y * 100).toFixed(2)}`).join(' ')
    : ''

  return (
    <div className={`space-y-6 ${pages.length > 0 ? 'pb-24 md:pb-0' : ''}`}>
      <ToolHeader
        suiteName="JunFiles"
        categoryLabel={pick('Dokumen · Kamera & Perspektif Lokal', 'Document · Camera & Local Deskew')}
        title={pick('Foto Dokumen', 'Document Scanner')}
        description={pick(
          'Scan dokumen lewat kamera (mode Auto deteksi kertas & capture otomatis, atau mode Manual 4 sudut draggable) maupun unggah foto langsung — tanpa unggah ke server.',
          'Scan physical documents using camera Auto capture (live edge tracking & auto-deskew) or Manual 4-corner adjustment, or upload existing photos — 100% locally in your browser.',
        )}
        rightSlot={
          <div
            role="group"
            aria-label={pick('Mode Pengambilan Dokumen', 'Document Capture Mode')}
            className="inline-flex items-center rounded-md border border-white/[0.08] bg-[#111216] p-0.5"
          >
            <button
              type="button"
              id="doc-mode-auto-btn"
              data-testid="doc-mode-auto-btn"
              aria-pressed={captureMode === 'auto'}
              onClick={() => setCaptureMode('auto')}
              className={`min-h-[44px] rounded px-3 text-xs font-medium transition-colors sm:min-h-[32px] ${
                captureMode === 'auto'
                  ? 'bg-[#17191F] text-[#38BDF8] ring-1 ring-white/[0.10]'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
              }`}
            >
              {pick('Mode Auto', 'Auto Mode')}
            </button>
            <button
              type="button"
              id="doc-mode-manual-btn"
              data-testid="doc-mode-manual-btn"
              aria-pressed={captureMode === 'manual'}
              onClick={() => setCaptureMode('manual')}
              className={`min-h-[44px] rounded px-3 text-xs font-medium transition-colors sm:min-h-[32px] ${
                captureMode === 'manual'
                  ? 'bg-[#17191F] text-[#38BDF8] ring-1 ring-white/[0.10]'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
              }`}
            >
              {pick('Mode Manual', 'Manual Mode')}
            </button>
          </div>
        }
      />

      <IncomingFiles onFiles={uploadFiles} hasFiles={pages.length > 0} />

      {error && (
        <div
          role="alert"
          data-testid="doc-scanner-error-banner"
          className="flex items-center gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs text-[#F4F4F5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {statusMessage && !error && (
        <div
          role="status"
          data-testid="doc-scanner-status-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-[#111216] px-3.5 py-2.5 text-xs text-[#F4F4F5]"
        >
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0 text-emerald-400" strokeWidth={2} aria-hidden="true" />
            <span className="font-mono">
              {pick('Siap / Diekspor:', 'Ready / Exported:')} {statusMessage}
            </span>
          </div>
          <CompletedTimestampBadge
            timestamp={lastCompletedAt}
            testId="doc-export-completed-timestamp"
          />
        </div>
      )}

      {duplicateAlert && (
        <div
          role="alert"
          data-testid="doc-duplicate-warning"
          className="flex flex-col gap-3 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-[#F4F4F5] sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="font-semibold text-amber-200">
                {pick(
                  `Dokumen duplikat terdeteksi (${duplicateAlert.occurrenceCount}×)`,
                  `Duplicate document detected (${duplicateAlert.occurrenceCount}×)`,
                )}
              </p>
              <p className="text-[11px] leading-relaxed text-[#F4F4F5]">
                {pick(
                  `Halaman terbaru ini mirip dengan halaman ${duplicateAlert.matchedPageNumbers.map((n) => `#${n}`).join(', ')} — sudah muncul ${duplicateAlert.occurrenceCount} kali di daftar scan.`,
                  `This newly added scan matches page ${duplicateAlert.matchedPageNumbers.map((n) => `#${n}`).join(', ')} — it now appears ${duplicateAlert.occurrenceCount} times in your deck.`,
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              id="doc-duplicate-delete-btn"
              data-testid="doc-duplicate-delete-btn"
              disabled={isBusy}
              onClick={deleteDuplicatePage}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-red-500/35 bg-red-500/10 px-3.5 text-xs font-semibold text-red-200 transition-colors hover:border-red-500/50 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
              <span>{pick('Hapus Duplikat', 'Delete Duplicate')}</span>
            </button>
            <button
              type="button"
              id="doc-duplicate-keep-btn"
              data-testid="doc-duplicate-keep-btn"
              disabled={isBusy}
              onClick={keepDuplicatePage}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.14] bg-[#17191F] px-3.5 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-[#38BDF8]/40 disabled:opacity-40"
            >
              <Check className="h-3.5 w-3.5 text-emerald-400" strokeWidth={1.8} aria-hidden="true" />
              <span>{pick('Tetap Simpan', 'Keep Page')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Hidden inputs for file fallback */}
      <input
        ref={fileInputRef}
        id="doc-scanner-upload-input"
        data-testid="doc-scanner-upload-input"
        type="file"
        multiple
        accept="image/*,.heic,.heif"
        onChange={handleFileInputChange}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
      />
      <input
        ref={addMoreFileInputRef}
        id="doc-scanner-add-input"
        data-testid="doc-scanner-add-input"
        type="file"
        multiple
        accept="image/*,.heic,.heif"
        onChange={handleFileInputChange}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
      />

      {/* Interactive 4-corner draft crop modal/card */}
      {pendingCrop && (
        <CornerCropEditor
          key={`${pendingCrop.targetPageId ?? 'new'}-${pendingCrop.previewUrl}`}
          draft={pendingCrop}
          isBusy={isBusy}
          onAutoDetect={autoDetectCropDraft}
          onConfirm={confirmCropDraft}
          onCancel={cancelCropDraft}
        />
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        {/* Left Column: Viewfinder & Active Page Deck */}
        <div className="min-w-0 space-y-5">
          {/* Camera Viewfinder + Fallback Drop */}
          <section
            data-testid="doc-camera-section"
            className="surface-panel overflow-hidden rounded-lg"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
              <div className="flex items-center gap-2">
                <ScanLine className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.6} aria-hidden="true" />
                <span className="text-xs font-semibold text-[#F4F4F5]">
                  {captureMode === 'auto'
                    ? pick('Kamera · Deteksi Tepi & Auto-Capture', 'Camera · Live Edge Auto-Capture')
                    : pick('Kamera · Foto Manual + Crop 4 Sudut', 'Camera · Manual Capture + 4-Corner Crop')}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {cameraStatus === 'active' && (
                  <>
                    <button
                      type="button"
                      id="doc-camera-switch-btn"
                      data-testid="doc-camera-switch-btn"
                      onClick={() => void switchCamera()}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-[#A1A1AA] hover:border-white/[0.16] hover:text-[#F4F4F5] sm:min-h-[32px]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>
                        {facingMode === 'environment'
                          ? pick('Ganti Depan', 'Front Cam')
                          : pick('Ganti Belakang', 'Rear Cam')}
                      </span>
                    </button>
                    <button
                      type="button"
                      id="doc-camera-stop-btn"
                      data-testid="doc-camera-stop-btn"
                      onClick={stopCamera}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-[#A1A1AA] hover:border-red-500/30 hover:text-[#F4F4F5] sm:min-h-[32px]"
                    >
                      <VideoOff className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>{pick('Tutup Kamera', 'Stop Camera')}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Hybrid AI Engine & Physical Paper Size Controls */}
            <div className="flex flex-col gap-2.5 border-b border-white/[0.08] bg-[#0A0A0C]/40 px-4 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  data-testid="doc-ai-status-badge"
                  className="inline-flex min-h-[28px] items-center gap-1.5 rounded border border-white/[0.08] bg-[#111216] px-2.5 font-mono text-[11px] text-[#F4F4F5]"
                >
                  <Cpu className="h-3.5 w-3.5 text-[#38BDF8]" strokeWidth={1.6} aria-hidden="true" />
                  <span>
                    {!aiEnabled
                      ? pick('CV Presisi (AI Off)', 'Precision CV (AI Off)')
                      : aiStatus === 'loading'
                        ? pick(
                            `Memuat AI… ${Math.round(aiDownloadProgress * 100)}%`,
                            `Loading AI… ${Math.round(aiDownloadProgress * 100)}%`,
                          )
                        : aiStatus === 'ready'
                          ? `AI ONNX · ${aiBackend === 'webgpu' ? 'WebGPU' : 'WASM'}`
                          : aiStatus === 'error'
                            ? pick('CV Presisi (AI Fallback)', 'Precision CV (AI Fallback)')
                            : aiCached
                              ? pick('AI Siap (Cache)', 'AI Ready (Cached)')
                              : pick('AI Siap (4.8 MB)', 'AI Ready (4.8 MB)')}
                  </span>
                </span>

                <button
                  type="button"
                  id="doc-ai-toggle-btn"
                  data-testid="doc-ai-toggle-btn"
                  aria-pressed={aiEnabled}
                  disabled={aiStatus === 'loading'}
                  onClick={toggleAiEngine}
                  className={`inline-flex min-h-[44px] items-center rounded border px-2.5 text-[11px] font-medium transition-colors disabled:opacity-50 sm:min-h-[30px] ${
                    aiEnabled
                      ? 'border-[#38BDF8]/40 bg-[#17191F] text-[#38BDF8]'
                      : 'border-white/[0.08] bg-[#111216] text-[#A1A1AA] hover:text-[#F4F4F5]'
                  }`}
                >
                  {aiEnabled
                    ? aiStatus === 'error'
                      ? pick('Coba AI Lagi', 'Retry AI')
                      : pick('AI Aktif', 'AI On')
                    : pick('Aktifkan AI', 'Enable AI')}
                </button>

                {(aiCached || aiStatus === 'ready') && (
                  <button
                    type="button"
                    id="doc-ai-clear-cache-btn"
                    data-testid="doc-ai-clear-cache-btn"
                    disabled={isBusy || aiStatus === 'loading'}
                    onClick={() => void clearAiModelCache()}
                    className="inline-flex min-h-[44px] items-center rounded border border-white/[0.08] bg-[#111216] px-2.5 text-[11px] text-[#71717A] transition-colors hover:border-red-500/30 hover:text-red-300 disabled:opacity-40 sm:min-h-[30px]"
                  >
                    {pick('Hapus Cache AI', 'Clear AI Cache')}
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-label={pick('Ukuran Kertas & Proporsi', 'Paper Size & Proportion')}
                className="flex flex-wrap items-center gap-1"
              >
                <span className="mr-1 font-mono text-[10px] text-[#71717A] uppercase">
                  {pick('Kertas:', 'Paper:')}
                </span>
                {PAPER_SIZE_OPTIONS.map((opt) => {
                  const currentPreset = activePage
                    ? (activePage.paperSize ?? paperSizePreset)
                    : paperSizePreset
                  const active = currentPreset === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      id={`doc-paper-size-${opt.id}`}
                      data-testid={`doc-paper-size-${opt.id}`}
                      aria-pressed={active}
                      disabled={isBusy}
                      onClick={() => {
                        if (activePage) {
                          setPagePaperSize(activePage.id, opt.id)
                        } else {
                          setPaperSizePreset(opt.id)
                        }
                      }}
                      className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border px-2 font-mono text-[11px] font-medium transition-colors disabled:opacity-40 sm:min-h-[30px] sm:min-w-0 ${
                        active
                          ? 'border-[#38BDF8]/50 bg-[#17191F] text-[#38BDF8]'
                          : 'border-white/[0.08] bg-[#111216] text-[#A1A1AA] hover:border-white/[0.16] hover:text-[#F4F4F5]'
                      }`}
                    >
                      {pick(opt.shortId, opt.shortEn)}
                    </button>
                  )
                })}
              </div>

              <PresetChips
                options={scanPresetOptions}
                activeId={activeScanPreset}
                onSelect={applyScanPreset}
                disabled={isBusy}
                testId="doc-scan-preset-chips"
                className="w-full"
              />
            </div>

            <div
              data-theme-preserve="dark"
              className="relative flex min-h-[260px] flex-col items-center justify-center bg-[#0A0A0C] sm:min-h-[320px]"
            >
              <div
                className={
                  cameraStatus === 'active'
                    ? 'relative inline-flex max-h-[440px] max-w-full items-center justify-center'
                    : 'hidden'
                }
              >
                <video
                  ref={setVideoRef}
                  data-testid="doc-camera-video"
                  autoPlay
                  playsInline
                  muted
                  className="block max-h-[440px] w-auto max-w-full bg-black object-contain"
                />

                {cameraStatus === 'active' && liveQuad && (
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  >
                    <polygon
                      points={livePolygonPts}
                      fill={
                        autoStabilityProgress >= 0.75
                          ? 'rgba(16, 185, 129, 0.14)'
                          : 'rgba(56, 189, 248, 0.10)'
                      }
                      stroke={autoStabilityProgress >= 0.75 ? '#34D399' : '#38BDF8'}
                      strokeWidth="0.7"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                )}
              </div>

              {cameraStatus === 'active' && (captureMode === 'auto' || isLowLight) && (
                <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
                  {captureMode === 'auto' &&
                    (autoCooldownRemainingMs > 0 ? (
                      <div
                        data-testid="doc-cooldown-pill"
                        aria-live="polite"
                        className="flex min-w-[180px] flex-col gap-1.5 rounded-xl border border-amber-400/35 bg-[#0A0A0C]/90 px-3 py-2 font-mono text-[11px] text-[#F4F4F5]"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2 w-2 rounded-full bg-amber-400"
                            aria-hidden="true"
                          />
                          <span className="tabular-nums">
                            {pick(
                              `Ganti kertas… (${(autoCooldownRemainingMs / 1000).toFixed(1)} dtk)`,
                              `Switch paper… (${(autoCooldownRemainingMs / 1000).toFixed(1)}s)`,
                            )}
                          </span>
                        </div>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                          <div
                            className="h-full rounded-full bg-amber-400 transition-[width] duration-100 ease-linear"
                            style={{
                              width: `${Math.min(100, Math.max(0, (autoCooldownRemainingMs / AUTO_CAPTURE_COOLDOWN_MS) * 100)).toFixed(1)}%`,
                            }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 rounded-full border border-white/[0.14] bg-[#0A0A0C]/85 px-3 py-1 font-mono text-[11px] text-[#F4F4F5]">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            autoStabilityProgress > 0.25 ? 'bg-emerald-400' : 'bg-[#38BDF8]'
                          }`}
                        />
                        <span className="rounded bg-white/10 px-1.5 py-px text-[9px] font-semibold uppercase text-[#38BDF8]">
                          {activeDetectionEngine === 'ai' ? 'AI' : 'CV'}
                        </span>
                        <span>
                          {autoStabilityProgress > 0.1
                            ? pick(
                                `Mengunci tepi kertas (${Math.round(autoStabilityProgress * 100)}%)…`,
                                `Locking edges (${Math.round(autoStabilityProgress * 100)}%)…`,
                              )
                            : pick('Arahkan ke dokumen agar tepi terdeteksi', 'Point at document edges')}
                        </span>
                      </div>
                    ))}

                  {isLowLight && (
                    <div
                      data-testid="doc-lowlight-pill"
                      className="ml-auto flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-[#0A0A0C]/85 px-2.5 py-1 font-mono text-[10px] text-amber-300"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                      <span>{pick('Cahaya redup — tahan stabil', 'Low light — hold steady')}</span>
                    </div>
                  )}
                </div>
              )}

              {autoCaptureFlash && (
                <div
                  aria-live="polite"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center bg-emerald-500/20"
                >
                  <span className="rounded-md bg-[#0A0A0C]/90 px-3.5 py-2 font-mono text-xs font-medium text-emerald-300">
                    {pick('Halaman terscan otomatis!', 'Page auto-captured!')}
                  </span>
                </div>
              )}

              {cameraStatus !== 'active' && (
                <div className="flex max-w-md flex-col items-center gap-4 px-5 py-10 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.08] bg-[#17191F] text-[#38BDF8]">
                    <Camera className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-[#F4F4F5]">
                      {cameraStatus === 'requesting'
                        ? pick('Meminta izin kamera…', 'Requesting camera permission…')
                        : pick(
                            'Aktifkan Kamera atau Unggah Foto Dokumen',
                            'Enable Camera or Upload Document Photos',
                          )}
                    </p>
                    <p className="text-xs leading-relaxed text-[#A1A1AA]">
                      {pick(
                        'Default menggunakan kamera belakang agar dokumen terbaca tajam. Bisa juga mengunggah foto JPG/PNG/WebP/HEIC dari galeri.',
                        'Defaults to rear camera for crisp document capture. You can also upload JPG/PNG/WebP/HEIC images from device storage.',
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      id="doc-start-camera-btn"
                      data-testid="doc-start-camera-btn"
                      disabled={cameraStatus === 'requesting' || isBusy}
                      onClick={() => void startCamera('environment')}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white disabled:opacity-50"
                    >
                      {cameraStatus === 'requesting' ? (
                        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Camera className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span>{pick('Aktifkan Kamera', 'Enable Camera')}</span>
                    </button>

                    <button
                      type="button"
                      id="doc-upload-photo-btn"
                      data-testid="doc-upload-photo-btn"
                      disabled={isBusy}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-white/[0.12] bg-[#17191F] px-4 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-[#38BDF8]/50 disabled:opacity-50"
                    >
                      <Upload className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.6} aria-hidden="true" />
                      <span>{pick('Upload Foto Dokumen', 'Upload Document Photos')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {cameraStatus === 'active' && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] px-4 py-3">
                <button
                  type="button"
                  id="doc-upload-while-active-btn"
                  disabled={isBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] sm:min-h-[36px]"
                >
                  <Upload className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>{pick('Upload File', 'Upload File')}</span>
                </button>

                <button
                  type="button"
                  id="doc-shutter-btn"
                  data-testid="doc-shutter-btn"
                  disabled={isBusy}
                  onClick={() => void captureManualShutter()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#F4F4F5] px-5 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white disabled:opacity-50 sm:min-h-[38px]"
                >
                  {isBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Camera className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>
                    {captureMode === 'manual'
                      ? pick('Ambil Foto & Atur Sudut', 'Capture & Adjust Corners')
                      : pick('Jepret Sekarang', 'Capture Now')}
                  </span>
                </button>
              </div>
            )}
          </section>

          {/* Active Page Preview & Filter Controls */}
          {activePage && !pendingCrop && (
            <section
              data-testid="doc-active-page-card"
              className="surface-panel animate-enter-up overflow-hidden rounded-lg"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-xs font-semibold text-[#F4F4F5]">
                      {pick(
                        `Halaman ${activeIndex + 1} dari ${pages.length}`,
                        `Page ${activeIndex + 1} of ${pages.length}`,
                      )}
                    </p>
                    {activePage.detectionEngine && (
                      <span
                        data-testid="doc-active-engine-badge"
                        className="rounded border border-white/[0.08] bg-[#17191F] px-1.5 py-px font-mono text-[10px] font-medium uppercase text-[#38BDF8]"
                      >
                        {activePage.detectionEngine === 'ai' ? 'AI' : 'CV'}
                      </span>
                    )}
                    {activePage.detectedPaperSize && (
                      <span
                        data-testid="doc-active-paper-badge"
                        className="rounded border border-[#38BDF8]/30 bg-[#17191F] px-1.5 py-px font-mono text-[10px] font-medium text-[#F4F4F5]"
                      >
                        {pick(
                          DOC_PAPER_SIZES[activePage.detectedPaperSize].labelId,
                          DOC_PAPER_SIZES[activePage.detectedPaperSize].labelEn,
                        )}
                      </span>
                    )}
                    {typeof activePage.fineDeskewAngleDeg === 'number' &&
                      Math.abs(activePage.fineDeskewAngleDeg) >= 0.35 && (
                        <span
                          data-testid="doc-deskew-badge"
                          className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-px font-mono text-[10px] text-emerald-300"
                        >
                          Deskew {activePage.fineDeskewAngleDeg > 0 ? '+' : ''}
                          {activePage.fineDeskewAngleDeg.toFixed(1)}°
                        </span>
                      )}
                    <CompletedTimestampBadge
                      timestamp={activePage.createdAtMs}
                      testId="doc-page-completed-timestamp"
                    />
                  </div>
                  <p className="truncate font-mono text-[11px] tabular-nums text-[#A1A1AA]">
                    {activePage.width}×{activePage.height}px · {formatBytes(activePage.renderedBlob.size)} ·{' '}
                    {activePage.sourceLabel}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    id="doc-edit-corners-btn"
                    data-testid="doc-edit-corners-btn"
                    disabled={isBusy}
                    onClick={() => openEditCorners(activePage.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-[#F4F4F5] hover:border-[#38BDF8]/40 disabled:opacity-40 sm:min-h-[32px]"
                  >
                    <Crop className="h-3.5 w-3.5 text-[#38BDF8]" strokeWidth={1.6} aria-hidden="true" />
                    <span>{pick('Edit Sudut', 'Adjust Corners')}</span>
                  </button>

                  <button
                    type="button"
                    id="doc-rotate-page-btn"
                    data-testid="doc-rotate-page-btn"
                    disabled={isBusy}
                    onClick={() => rotatePage(activePage.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-40 sm:min-h-[32px]"
                  >
                    <RotateCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>{pick('Putar 90°', 'Rotate 90°')}</span>
                  </button>

                  <button
                    type="button"
                    id="doc-delete-page-btn"
                    disabled={isBusy}
                    onClick={() => deletePage(activePage.id)}
                    aria-label={pick('Hapus halaman aktif', 'Delete active page')}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-[#A1A1AA] hover:border-red-500/30 hover:text-red-400 disabled:opacity-40 sm:min-h-[32px] sm:min-w-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span className="sr-only sm:not-sr-only">{pick('Hapus', 'Delete')}</span>
                  </button>
                </div>
              </div>

              <div
                data-theme-preserve="dark"
                className="flex max-h-[480px] items-center justify-center bg-[#0A0A0C] p-4"
              >
                <img
                  src={activePage.previewUrl}
                  alt={pick(`Pratinjau halaman ${activeIndex + 1}`, `Preview page ${activeIndex + 1}`)}
                  className="max-h-[430px] max-w-full rounded object-contain shadow-2xl"
                />
              </div>

              {/* Filter Ribbon */}
              <div className="space-y-2.5 border-t border-white/[0.08] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#A1A1AA]">
                    <Sparkles className="h-3.5 w-3.5 text-[#38BDF8]" strokeWidth={1.6} aria-hidden="true" />
                    <span>{pick('Filter Dokumen', 'Document Filter')}</span>
                  </span>
                  {pages.length > 1 && (
                    <button
                      type="button"
                      id="doc-apply-filter-all-btn"
                      disabled={isBusy}
                      onClick={() => void applyFilterToAll(activePage.filter)}
                      className="inline-flex min-h-[44px] items-center rounded border border-white/[0.08] bg-[#17191F] px-2.5 text-[11px] font-medium text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-40 sm:min-h-[28px]"
                    >
                      {pick('Terapkan ke Semua Halaman', 'Apply to All Pages')}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {DOC_FILTERS.map((f) => {
                    const active = activePage.filter === f.id
                    return (
                      <button
                        key={f.id}
                        type="button"
                        id={`doc-filter-${f.id}`}
                        data-testid={`doc-filter-${f.id}`}
                        disabled={isBusy}
                        aria-pressed={active}
                        onClick={() => setPageFilter(activePage.id, f.id)}
                        className={`min-h-[44px] rounded-md border px-2.5 py-2 text-left transition-colors ${
                          active
                            ? 'border-[#38BDF8]/50 bg-[#17191F]'
                            : 'border-white/[0.06] bg-[#0A0A0C] hover:border-white/[0.14]'
                        }`}
                      >
                        <p className={`text-xs font-semibold ${active ? 'text-[#F4F4F5]' : 'text-[#A1A1AA]'}`}>
                          {pick(f.labelId, f.labelEn)}
                        </p>
                        <p className="text-[10px] text-[#71717A]">{pick(f.hintId, f.hintEn)}</p>
                      </button>
                    )
                  })}
                </div>
              </div>
            </section>
          )}

          {/* Unlimited Multi-Page Deck */}
          {pages.length > 0 && (
            <section
              data-testid="doc-pages-deck"
              className="surface-panel space-y-3 rounded-lg p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#F4F4F5]">
                    {pick('Daftar Halaman Scan', 'Scanned Pages Deck')}
                  </span>
                  <span className="rounded bg-[#17191F] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#38BDF8]">
                    {pages.length} {pick('halaman', pages.length === 1 ? 'page' : 'pages')}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    id="doc-add-pages-btn"
                    disabled={isBusy}
                    onClick={() => addMoreFileInputRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.10] bg-[#17191F] px-3 text-xs font-medium text-[#F4F4F5] hover:border-[#38BDF8]/40 disabled:opacity-40 sm:min-h-[32px]"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#38BDF8]" strokeWidth={1.75} aria-hidden="true" />
                    <span>{pick('Tambah Foto', 'Add Photos')}</span>
                  </button>

                  {pages.length > 1 && (
                    <button
                      type="button"
                      id="doc-clear-pages-btn"
                      disabled={isBusy}
                      onClick={clearAllPages}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.08] bg-[#0A0A0C] px-2.5 text-xs text-[#71717A] hover:text-red-400 disabled:opacity-40 sm:min-h-[32px]"
                    >
                      <span>{pick('Kosongkan', 'Clear All')}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                {pages.map((p, idx) => {
                  const selected = p.id === selectedPageId
                  return (
                    <div
                      key={p.id}
                      data-testid={`doc-page-card-${idx}`}
                      className={`overflow-hidden rounded-md border transition-colors ${
                        selected
                          ? 'border-[#38BDF8]/60 bg-[#17191F]'
                          : 'border-white/[0.08] bg-[#0A0A0C]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedPageId(p.id)}
                        className="block w-full text-left"
                      >
                        <div
                          data-theme-preserve="dark"
                          className="relative flex aspect-[3/4] items-center justify-center overflow-hidden bg-black p-1.5"
                        >
                          <img
                            src={p.previewUrl}
                            alt={`Halaman ${idx + 1}`}
                            className="max-h-full max-w-full object-contain"
                          />
                          <span className="absolute top-1.5 left-1.5 rounded bg-[#0A0A0C]/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#F4F4F5]">
                            #{idx + 1}
                          </span>
                        </div>
                      </button>

                      <div className="flex items-center justify-between gap-1 border-t border-white/[0.06] px-1.5 py-1">
                        <button
                          type="button"
                          disabled={idx === 0 || isBusy}
                          onClick={() => movePage(p.id, -1)}
                          aria-label={pick(`Geser halaman ${idx + 1} ke kiri`, `Move page ${idx + 1} left`)}
                          className="inline-flex h-11 w-11 items-center justify-center rounded text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-30 sm:h-7 sm:w-7"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === pages.length - 1 || isBusy}
                          onClick={() => movePage(p.id, 1)}
                          aria-label={pick(`Geser halaman ${idx + 1} ke kanan`, `Move page ${idx + 1} right`)}
                          className="inline-flex h-11 w-11 items-center justify-center rounded text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-30 sm:h-7 sm:w-7"
                        >
                          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => deletePage(p.id)}
                          aria-label={pick(`Hapus halaman ${idx + 1}`, `Delete page ${idx + 1}`)}
                          className="inline-flex h-11 w-11 items-center justify-center rounded text-[#71717A] hover:text-red-400 disabled:opacity-30 sm:h-7 sm:w-7"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Export All Formats + Web Share */}
        <aside
          aria-label={pick('Ekspor Dokumen Scan', 'Export Scanned Document')}
          className="w-full space-y-4 lg:sticky lg:top-[72px]"
        >
          <div className="surface-panel overflow-hidden rounded-lg">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
              <h2 className="text-xs font-semibold tracking-wide text-[#F4F4F5] uppercase">
                {pick('Ekspor & Bagikan', 'Export & Share')}
              </h2>
              <span className="font-mono text-[11px] tabular-nums text-[#38BDF8]">
                {pages.length} {pick('hal.', pages.length === 1 ? 'pg' : 'pgs')}
              </span>
            </div>

            <div className="space-y-4 p-4">
              <FilenameInput
                id="doc-output-filename-input"
                testId="doc-output-filename-input"
                value={outputBaseName}
                onChange={setOutputBaseName}
                extension="pdf"
                fallbackBase={defaultBaseName}
                label={pick('Nama File Dokumen', 'Document Filename')}
                disabled={isExporting}
                batchCount={pages.length > 1 ? pages.length : undefined}
                batchItemExt={pages.length > 1 ? zipImageFormat : undefined}
                batchPrefixLabel={pick('halaman', 'page')}
                timestampDate={previewDate}
                extraHint={pick(
                  `ZIP: ${zipNamePreview} · Web Share: ${pdfNamePreview}`,
                  `ZIP: ${zipNamePreview} · Web Share: ${pdfNamePreview}`,
                )}
              />

              {/* Primary PDF & Web Share */}
              <div className="space-y-2">
                <button
                  type="button"
                  id="doc-export-pdf-btn"
                  data-testid="doc-export-pdf-btn"
                  disabled={pages.length === 0 || isExporting || isBusy}
                  onClick={() => void downloadPdf()}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-[#71717A]"
                >
                  {isExporting ? (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <FileText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>
                    {pages.length > 1
                      ? pick(`Download PDF (${pages.length} Halaman)`, `Download PDF (${pages.length} Pages)`)
                      : pick('Download PDF', 'Download PDF')}
                  </span>
                </button>

                <button
                  type="button"
                  id="doc-share-btn"
                  data-testid="doc-share-btn"
                  disabled={pages.length === 0 || isExporting || isBusy}
                  onClick={() => void shareDocument()}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-white/[0.10] bg-[#17191F] px-4 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-[#38BDF8]/50 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[38px]"
                >
                  <Share2 className="h-3.5 w-3.5 text-[#38BDF8]" strokeWidth={1.6} aria-hidden="true" />
                  <span>{pick('Bagikan Dokumen (Web Share)', 'Share Document (Web Share)')}</span>
                </button>
              </div>

              <ContinueWith
                kind="pdf"
                disabled={pages.length === 0 || isExporting || isBusy}
                files={makePdfFile}
              />

              {/* Single-Page Image Formats: JPG / PNG / WebP */}
              <div className="space-y-1.5 border-t border-white/[0.06] pt-3">
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#A1A1AA]">
                  <ImageIcon className="h-3.5 w-3.5 text-[#71717A]" strokeWidth={1.5} aria-hidden="true" />
                  <span>
                    {pick(
                      'Download Gambar Halaman Aktif',
                      'Download Active Page as Image',
                    )}
                  </span>
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {IMAGE_EXPORT_FORMATS.map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      id={`doc-export-${fmt}-btn`}
                      data-testid={`doc-export-${fmt}-btn`}
                      disabled={!activePage || isExporting || isBusy}
                      onClick={() => void downloadActiveImage(fmt)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-md border border-white/[0.08] bg-[#0A0A0C] font-mono text-xs font-medium text-[#F4F4F5] transition-colors hover:border-[#38BDF8]/40 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[34px]"
                    >
                      <Download className="h-3 w-3 text-[#38BDF8]" strokeWidth={1.6} aria-hidden="true" />
                      <span>{fmt.toUpperCase()}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Batch Multi-Page ZIP Archive */}
              <div className="space-y-2 border-t border-white/[0.06] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#A1A1AA]">
                    <FileArchive className="h-3.5 w-3.5 text-[#71717A]" strokeWidth={1.5} aria-hidden="true" />
                    <span>{pick('Bundel Semua Halaman (ZIP)', 'Bundle All Pages (ZIP)')}</span>
                  </span>
                  <div className="inline-flex rounded border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                    {IMAGE_EXPORT_FORMATS.map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        disabled={isExporting}
                        onClick={() => setZipImageFormat(fmt)}
                        className={`min-h-[44px] min-w-[44px] rounded px-2 font-mono text-[10px] uppercase sm:min-h-[26px] sm:min-w-0 ${
                          zipImageFormat === fmt
                            ? 'bg-[#17191F] text-[#38BDF8]'
                            : 'text-[#71717A] hover:text-[#A1A1AA]'
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  id="doc-export-zip-btn"
                  data-testid="doc-export-zip-btn"
                  disabled={pages.length === 0 || isExporting || isBusy}
                  onClick={() => void downloadZip(zipImageFormat)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-[#38BDF8]/50 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[36px]"
                >
                  <FileArchive className="h-3.5 w-3.5 text-[#38BDF8]" strokeWidth={1.6} aria-hidden="true" />
                  <span>
                    {pick(
                      `Download ZIP (${zipImageFormat.toUpperCase()} · ${pages.length} hal.)`,
                      `Download ZIP (${zipImageFormat.toUpperCase()} · ${pages.length} pgs)`,
                    )}
                  </span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-center">
            <PrivacyBadge />
          </div>
        </aside>
      </div>

      {pages.length > 0 && !pendingCrop && (
        <StickyMobileBar
          summary={`${pages.length} ${pick('Halaman', pages.length === 1 ? 'Page' : 'Pages')}`}
          subsummary={activePage ? `${activePage.width}×${activePage.height} · ${activePage.filter}` : ''}
          actionLabel={pick('Download PDF', 'Download PDF')}
          onAction={() => void downloadPdf()}
          disabled={isBusy}
          isLoading={isExporting}
          loadingLabel={pick('Menyimpan…', 'Exporting…')}
        />
      )}
    </div>
  )
}
