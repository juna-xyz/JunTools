import {
  AlertCircle,
  AlertTriangle,
  Archive,
  Download,
  File as FileIcon,
  Folder,
  FolderPlus,
  Info,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from 'react'
import { PrivacyBadge } from '../../components/layout/PrivacyBadge'
import { ToolHeader } from '../../components/layout/ToolHeader'
import { CompletedTimestampBadge } from '../../components/ui/CompletedTimestampBadge'
import { FilenameInput } from '../../components/ui/FilenameInput'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { ShareFileButton } from '../../components/ui/ShareFileButton'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import { WakeLockNotice } from '../../components/ui/WakeLockNotice'
import { formatBytes } from '../../core/format'
import { useT } from '../../core/preferences'
import { useWakeLock } from '../../core/useWakeLock'
import { sanitizeZipRelativePath } from '../../core/zip'
import {
  extractEntriesFromDataTransfer,
  extractEntriesFromFileList,
} from './folder-drop'
import { useZipCompressor } from './hooks/useZipCompressor'
import { ZIP_PRESET_OPTIONS } from './types'

function extractShortExt(path: string): string {
  const base = path.split('/').pop() ?? ''
  const dotIdx = base.lastIndexOf('.')
  if (dotIdx <= 0 || dotIdx === base.length - 1) return 'FILE'
  return base.slice(dotIdx + 1, dotIdx + 7).toUpperCase()
}

function computeZipSavings(originalBytes: number, zipBytes: number): {
  savedBytes: number
  percent: number
  isSmaller: boolean
} {
  if (originalBytes <= 0) {
    return { savedBytes: 0, percent: 0, isSmaller: false }
  }
  const savedBytes = originalBytes - zipBytes
  if (savedBytes <= 0) {
    return { savedBytes: 0, percent: 0, isSmaller: false }
  }
  const percent = Math.max(1, Math.round((savedBytes / originalBytes) * 100))
  return { savedBytes, percent, isSmaller: true }
}

export default function ZipCompressorPage() {
  const { locale, pick } = useT()
  const {
    rawItems,
    activeItems,
    ignoredSystemCount,
    totalActiveBytes,
    preset,
    ignoreSystemFiles,
    outputFileName,
    defaultBaseName,
    safeOutputFileName,
    isCompressing,
    progress,
    result,
    workerError,
    showSoftWarning,
    softWarningThreshold,
    setOutputFileName,
    addEntries,
    removeItem,
    clearAll,
    updatePreset,
    toggleIgnoreSystemFiles,
    startCompression,
    cancelCompression,
    downloadResult,
  } = useZipCompressor()

  const wakeLockActive = useWakeLock(isCompressing)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)
  const dragDepthRef = useRef(0)
  const [isDraggingOver, setIsDraggingOver] = useState(false)
  const [isScanningDrop, setIsScanningDrop] = useState(false)

  useEffect(() => {
    document.title =
      locale === 'en' ? 'ZIP Compressor — JunFiles | JunTools' : 'ZIP Compressor — JunFiles | JunTools'
  }, [locale])

  // Configure non-standard webkitdirectory attribute cleanly without React JSX TS errors
  useEffect(() => {
    const folderInput = folderInputRef.current
    if (!folderInput) return
    folderInput.setAttribute('webkitdirectory', '')
    folderInput.setAttribute('directory', '')
  }, [])

  const openFilePicker = () => {
    if (isCompressing) return
    fileInputRef.current?.click()
  }

  const openFolderPicker = () => {
    if (isCompressing) return
    folderInputRef.current?.click()
  }

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files
    if (files && files.length > 0) {
      addEntries(extractEntriesFromFileList(files))
    }
    event.target.value = ''
  }

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (isCompressing) return
    dragDepthRef.current += 1
    setIsDraggingOver(true)
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (isCompressing) return
    event.dataTransfer.dropEffect = 'copy'
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) {
      setIsDraggingOver(false)
    }
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    dragDepthRef.current = 0
    setIsDraggingOver(false)
    if (isCompressing) return

    setIsScanningDrop(true)
    void extractEntriesFromDataTransfer(event.dataTransfer)
      .then((entries) => {
        if (entries.length > 0) {
          addEntries(entries)
        }
      })
      .finally(() => {
        setIsScanningDrop(false)
      })
  }

  const handleDropzoneKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (isCompressing) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openFilePicker()
    }
  }

  const hasAnyItems = rawItems.length > 0
  const hasActiveItems = activeItems.length > 0
  const savings = result ? computeZipSavings(result.originalBytes, result.zipBytes) : null

  const progressLabel = progress
    ? progress.stage === 'finalizing'
      ? pick('Menyusun arsip ZIP…', 'Finalizing ZIP archive…')
      : pick(
          `Mengompresi ${progress.current} dari ${progress.total} file (${progress.percent}%)…`,
          `Compressing ${progress.current} of ${progress.total} files (${progress.percent}%)…`,
        )
    : pick('Menyiapkan kompresi ZIP…', 'Preparing ZIP compression…')

  const bracketColor = isDraggingOver
    ? 'border-[#38BDF8]'
    : 'border-white/[0.22] group-hover:border-white/45'
  const bracketOffset = isDraggingOver
    ? 'inset-1.5'
    : 'inset-2.5 group-hover:inset-2'

  return (
    <div className={`space-y-6 ${hasAnyItems ? 'pb-24 md:pb-0' : ''}`}>
      {/* Hidden multi-file and folder inputs shared by empty & active states */}
      <input
        ref={fileInputRef}
        id="zip-file-input"
        type="file"
        multiple
        disabled={isCompressing}
        onChange={handleFileInputChange}
        className="sr-only"
      />
      <input
        ref={folderInputRef}
        id="zip-folder-input"
        type="file"
        multiple
        disabled={isCompressing}
        onChange={handleFileInputChange}
        className="sr-only"
      />

      {/* Minimal Header */}
      <ToolHeader
        suiteName="JunFiles"
        categoryLabel={pick('Arsip', 'Archive')}
        title="Universal File to ZIP Compressor"
        description={pick(
          'Kemas & kompres berbagai file maupun folder ke satu arsip .zip 100% lokal di browser.',
          'Bundle and compress files or nested folders into one .zip archive 100% locally in your browser.',
        )}
        rightSlot={
          hasAnyItems ? (
            <div className="hidden sm:block">
              <PrivacyBadge variant="compact" />
            </div>
          ) : undefined
        }
      />

      {/* Worker Error Banner */}
      {workerError && (
        <div
          role="alert"
          data-testid="zip-error-banner"
          className="flex items-center gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs text-[#F4F4F5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
          <span>{workerError}</span>
        </div>
      )}

      {/* EMPTY STATE */}
      {!hasAnyItems ? (
        <section className="mx-auto max-w-2xl space-y-4 pt-2 sm:pt-6">
          <div
            id="zip-dropzone"
            role="button"
            tabIndex={isCompressing ? -1 : 0}
            aria-disabled={isCompressing}
            aria-label={pick(
              'Tarik file atau folder ke sini, atau pilih file maupun folder untuk dikompresi ke ZIP',
              'Drop files or folders here, or choose files or folders to compress into ZIP',
            )}
            onClick={openFilePicker}
            onKeyDown={handleDropzoneKeyDown}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`group relative flex min-h-[296px] flex-col items-center justify-center rounded-lg border border-dashed px-6 py-12 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] sm:min-h-[330px] sm:px-10 ${
              isCompressing
                ? 'cursor-not-allowed border-white/[0.06] bg-[#111216] opacity-50'
                : isDraggingOver
                  ? 'border-[#38BDF8]/80 bg-[#17191F]'
                  : 'border-white/[0.14] bg-[#111216] hover:border-white/[0.26] hover:bg-[#14161B]'
            }`}
          >
            {/* Minimal architectural corner brackets */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute transition-all duration-200 ${bracketOffset}`}
            >
              <span
                className={`absolute top-0 left-0 h-2.5 w-2.5 border-t-[1.5px] border-l-[1.5px] transition-colors duration-200 ${bracketColor}`}
              />
              <span
                className={`absolute top-0 right-0 h-2.5 w-2.5 border-t-[1.5px] border-r-[1.5px] transition-colors duration-200 ${bracketColor}`}
              />
              <span
                className={`absolute bottom-0 left-0 h-2.5 w-2.5 border-b-[1.5px] border-l-[1.5px] transition-colors duration-200 ${bracketColor}`}
              />
              <span
                className={`absolute right-0 bottom-0 h-2.5 w-2.5 border-r-[1.5px] border-b-[1.5px] transition-colors duration-200 ${bracketColor}`}
              />
            </div>

            <Upload
              className={`mb-4 h-6 w-6 transition-all duration-200 ${
                isDraggingOver
                  ? '-translate-y-1 text-[#38BDF8]'
                  : 'text-[#A1A1AA] group-hover:-translate-y-0.5 group-hover:text-[#F4F4F5]'
              }`}
              strokeWidth={1.5}
              aria-hidden="true"
            />

            <p className="max-w-md text-sm font-medium text-[#F4F4F5] sm:text-base">
              {isDraggingOver
                ? pick(
                    'Lepaskan file atau folder untuk masuk antrean ZIP',
                    'Release files or folders to queue for ZIP',
                  )
                : pick(
                    'Tarik berbagai file atau folder ke sini, atau pilih langsung dari perangkat',
                    'Drop multiple files or folders here, or select from device',
                  )}
            </p>

            <p className="mt-1.5 font-mono text-xs text-[#71717A]">
              {pick(
                'Semua format · PDF · Office · Foto · Video · Teks · Kode · Struktur subfolder terjaga',
                'All formats · PDF · Office · Photos · Video · Docs · Code · Subfolder structure preserved',
              )}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                id="zip-pick-files-btn"
                onClick={(event) => {
                  event.stopPropagation()
                  openFilePicker()
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[36px]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{pick('Pilih File', 'Choose Files')}</span>
              </button>

              <button
                type="button"
                id="zip-pick-folder-btn"
                onClick={(event) => {
                  event.stopPropagation()
                  openFolderPicker()
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-white/[0.14] bg-[#17191F] px-4 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-white/[0.26] sm:min-h-[36px]"
              >
                <FolderPlus className="h-3.5 w-3.5 text-[#A1A1AA]" strokeWidth={1.5} aria-hidden="true" />
                <span>{pick('Pilih Folder', 'Choose Folder')}</span>
              </button>
            </div>
          </div>

          <div className="flex justify-center">
            <PrivacyBadge />
          </div>
        </section>
      ) : (
        /* ACTIVE WORKSPACE */
        <div className="space-y-4">
          {/* Soft Warning Banner for huge archives */}
          {showSoftWarning && (
            <div
              role="status"
              data-testid="zip-soft-warning"
              className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-[#111216] px-3.5 py-3 text-xs text-[#A1A1AA]"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                <span className="font-medium text-[#F4F4F5]">
                  {pick(
                    `Total ukuran file melebihi ${formatBytes(softWarningThreshold)} (${formatBytes(totalActiveBytes)}).`,
                    `Total file size exceeds ${formatBytes(softWarningThreshold)} (${formatBytes(totalActiveBytes)}).`,
                  )}
                </span>{' '}
                {pick(
                  'Pembuatan ZIP berjalan langsung di RAM browser — pertimbangkan membagi arsip menjadi beberapa bagian atau kompres media besar terlebih dulu agar tetap stabil.',
                  'ZIP bundling runs inside browser RAM — consider splitting huge archives into parts or compressing large media first.',
                )}
              </p>
            </div>
          )}

          {/* Active Progress Panel */}
          {isCompressing && progress && (
            <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-4">
              <ProgressBar
                current={progress.percent}
                total={100}
                label={progressLabel}
                sublabel={
                  progress.fileName || pick('Memproses di Web Worker', 'Processing in Web Worker')
                }
                indeterminate={progress.stage === 'finalizing'}
              />
              <WakeLockNotice active={wakeLockActive} />
            </div>
          )}

          {/* Result Banner */}
          {result && !isCompressing && savings && (
            <div
              data-testid="zip-result-banner"
              className="space-y-3 rounded-lg border border-white/[0.14] bg-[#111216] p-4"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-[#F4F4F5]">
                      {pick(
                        `Arsip ZIP selesai dibuat · ${result.includedCount} file`,
                        `ZIP archive created · ${result.includedCount} files`,
                      )}
                    </p>
                    {savings.isSmaller ? (
                      <span
                        data-testid="zip-savings-badge"
                        className="rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-xs font-medium text-emerald-400"
                      >
                        -{savings.percent}%
                      </span>
                    ) : (
                      <span
                        data-testid="zip-savings-badge"
                        className="rounded border border-white/[0.10] bg-[#17191F] px-1.5 py-0.5 font-mono text-xs text-[#A1A1AA]"
                      >
                        {pick('0% · terkemas', '0% · stored')}
                      </span>
                    )}
                    <CompletedTimestampBadge timestamp={result.completedAt} />
                  </div>

                  <p
                    data-testid="zip-size-comparison"
                    className="font-mono text-xs tabular-nums text-[#A1A1AA]"
                  >
                    {formatBytes(result.originalBytes)} →{' '}
                    <span className="text-[#F4F4F5]">{formatBytes(result.zipBytes)}</span>
                    {savings.isSmaller ? (
                      <span className="text-[#71717A]">
                        {' '}
                        ({pick('hemat', 'saved')} {formatBytes(savings.savedBytes)})
                      </span>
                    ) : (
                      <span className="text-[#71717A]">
                        {' '}
                        {pick('(sudah terkompresi / overhead header)', '(already compressed / container overhead)')}
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    id="zip-download-btn"
                    onClick={downloadResult}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[36px]"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{pick('Unduh .zip', 'Download .zip')}</span>
                  </button>

                  <ShareFileButton
                    id="zip-share-btn"
                    blob={result.blob}
                    fileName={safeOutputFileName}
                  />

                  <button
                    type="button"
                    id="zip-reset-btn"
                    onClick={clearAll}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-white/[0.12] bg-[#17191F] px-3 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.24] hover:text-[#F4F4F5] sm:min-h-[36px]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>{pick('Arsip Baru', 'New Archive')}</span>
                  </button>
                </div>
              </div>

              {result.skippedFiles.length > 0 && (
                <div className="rounded-md border border-amber-500/20 bg-[#17191F] px-3 py-2 text-xs text-[#A1A1AA]">
                  <p className="font-medium text-amber-300">
                    {pick(
                      `${result.skippedFiles.length} file dilewati karena tidak dapat dibaca:`,
                      `${result.skippedFiles.length} unreadable file(s) skipped:`,
                    )}
                  </p>
                  <ul className="mt-1 space-y-0.5 font-mono text-[11px] text-[#71717A]">
                    {result.skippedFiles.map((item) => (
                      <li key={item.fileName} className="truncate">
                        {item.fileName} — {item.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* 2-Column Inspector Workspace */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_328px] lg:items-start">
            {/* Left ~70%: Toolbar + Append Strip + Queue List */}
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-white/[0.08] bg-[#111216] px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    data-testid="zip-queue-summary"
                    className="font-mono text-xs tabular-nums text-[#F4F4F5]"
                  >
                    {activeItems.length} file · {formatBytes(totalActiveBytes)}
                  </span>
                  {ignoredSystemCount > 0 && (
                    <span
                      data-testid="zip-ignored-system-badge"
                      className="rounded border border-white/[0.08] bg-[#17191F] px-1.5 py-0.5 font-mono text-[11px] text-[#A1A1AA]"
                    >
                      {ignoredSystemCount} {pick('file sistem diabaikan', 'system files ignored')}
                    </span>
                  )}
                  {isScanningDrop && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#A1A1AA]">
                      <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.5} aria-hidden="true" />
                      <span>{pick('memindai folder…', 'scanning folder…')}</span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  id="zip-clear-all-btn"
                  disabled={isCompressing}
                  onClick={clearAll}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-red-500/30 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[30px] sm:px-2"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>{pick('Hapus Semua', 'Clear All')}</span>
                </button>
              </div>

              {/* Compact Append Dropzone with quick +File and +Folder actions */}
              <div
                id="zip-append-dropzone"
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-dashed px-3.5 py-2.5 transition-colors ${
                  isCompressing
                    ? 'border-white/[0.06] bg-[#111216] opacity-50'
                    : isDraggingOver
                      ? 'border-[#38BDF8] bg-[#17191F]'
                      : 'border-white/[0.12] bg-[#111216] hover:border-white/[0.22]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Plus className="h-4 w-4 shrink-0 text-[#A1A1AA]" strokeWidth={1.5} aria-hidden="true" />
                  <p className="truncate text-xs text-[#A1A1AA]">
                    <span className="font-medium text-[#F4F4F5]">
                      {pick('Tambah file atau folder', 'Add files or folders')}
                    </span>{' '}
                    — {pick('tarik ke sini atau pilih langsung', 'drop here or browse')}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    id="zip-add-files-btn"
                    disabled={isCompressing}
                    onClick={openFilePicker}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.12] bg-[#17191F] px-3 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-white/[0.24] disabled:opacity-40 sm:min-h-[30px] sm:px-2.5"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>File</span>
                  </button>
                  <button
                    type="button"
                    id="zip-add-folder-btn"
                    disabled={isCompressing}
                    onClick={openFolderPicker}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.12] bg-[#17191F] px-3 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-white/[0.24] disabled:opacity-40 sm:min-h-[30px] sm:px-2.5"
                  >
                    <FolderPlus className="h-3.5 w-3.5 text-[#A1A1AA]" strokeWidth={1.5} aria-hidden="true" />
                    <span>Folder</span>
                  </button>
                </div>
              </div>

              {/* File Queue */}
              {!hasActiveItems && ignoredSystemCount > 0 ? (
                <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-5 text-center text-xs text-[#A1A1AA]">
                  <p className="font-medium text-[#F4F4F5]">
                    {pick(
                      `Semua ${ignoredSystemCount} file yang dimasukkan terdeteksi sebagai file sistem (.DS_Store, ._*, Thumbs.db, atau __MACOSX).`,
                      `All ${ignoredSystemCount} dropped item(s) matched OS junk filters (.DS_Store, ._*, Thumbs.db, or __MACOSX).`,
                    )}
                  </p>
                  <p className="mt-1 text-[#71717A]">
                    {pick(
                      'Tambahkan file lain atau nonaktifkan opsi filter file sistem di panel kanan bila tetap ingin menyertakannya.',
                      'Add other files or disable the system file filter in the right panel if you want to include them.',
                    )}
                  </p>
                </div>
              ) : (
                <ul data-testid="zip-item-list" className="space-y-1.5">
                  {activeItems.map((item) => {
                    const safeDisplayPath = sanitizeZipRelativePath(item.relativePath)
                    const hasSubfolder = safeDisplayPath.includes('/')
                    const extLabel = extractShortExt(safeDisplayPath)

                    return (
                      <li
                        key={item.id}
                        data-testid="zip-item-row"
                        className="animate-enter-up flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#111216] px-3 py-2.5 transition-colors hover:border-white/[0.14]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-[#17191F] text-[#A1A1AA]">
                            {hasSubfolder ? (
                              <Folder className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                            ) : (
                              <FileIcon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                            )}
                          </span>

                          <div className="min-w-0">
                            <p
                              title={safeDisplayPath}
                              className="truncate text-xs font-medium text-[#F4F4F5] sm:text-sm"
                            >
                              {safeDisplayPath}
                            </p>
                            <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-[#71717A]">
                              <span className="rounded border border-white/[0.06] bg-[#17191F] px-1.5 py-px text-[10px] text-[#A1A1AA]">
                                {extLabel}
                              </span>
                              <span>{formatBytes(item.size)}</span>
                              {item.size === 0 && (
                                <span className="text-[#71717A]">
                                  · {pick('kosong', 'empty')}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isCompressing}
                          onClick={() => removeItem(item.id)}
                          aria-label={pick(
                            `Hapus ${safeDisplayPath} dari antrean`,
                            `Remove ${safeDisplayPath} from queue`,
                          )}
                          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md border border-white/[0.06] bg-[#17191F] text-[#71717A] transition-colors hover:border-red-500/30 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[30px] sm:min-w-[30px]"
                        >
                          <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            {/* Right ~30%: Settings Inspector Panel */}
            <aside className="space-y-4 rounded-lg border border-white/[0.08] bg-[#111216] p-4 lg:sticky lg:top-20">
              {/* Output Archive Filename */}
              <FilenameInput
                id="zip-filename-input"
                testId="zip-filename-input"
                value={outputFileName}
                onChange={setOutputFileName}
                extension="zip"
                fallbackBase={defaultBaseName}
                timestampDate={result ? new Date(result.completedAt) : undefined}
                label={pick('Nama File Arsip', 'Archive Filename')}
                placeholder={defaultBaseName}
                disabled={isCompressing}
              />

              {/* Compression Presets */}
              <div className="space-y-2 border-t border-white/[0.06] pt-3.5">
                <p className="text-xs font-medium text-[#F4F4F5]">
                  {pick('Level Kompresi DEFLATE', 'DEFLATE Compression Level')}
                </p>
                <div
                  role="radiogroup"
                  aria-label={pick('Pilih preset kompresi ZIP', 'Choose ZIP compression preset')}
                  className="space-y-2"
                >
                  {ZIP_PRESET_OPTIONS.map((option) => {
                    const selected = preset === option.value
                    return (
                      <button
                        key={option.value}
                        type="button"
                        id={`zip-preset-${option.value}`}
                        role="radio"
                        aria-checked={selected}
                        disabled={isCompressing}
                        onClick={() => updatePreset(option.value)}
                        className={`w-full rounded-md border p-3 text-left transition-colors disabled:opacity-50 ${
                          selected
                            ? 'border-[#38BDF8]/60 bg-[#17191F]'
                            : 'border-white/[0.08] bg-[#0A0A0C]/60 hover:border-white/[0.16]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#F4F4F5]">
                            {option.label}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                              selected
                                ? 'bg-[#38BDF8]/15 text-[#38BDF8]'
                                : 'bg-white/[0.05] text-[#71717A]'
                            }`}
                          >
                            {option.badge}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#A1A1AA]">
                          {option.description}
                        </p>
                      </button>
                    )
                  })}
                </div>

                {/* Honest compression guidance note */}
                <div className="flex items-start gap-2 rounded-md border border-white/[0.06] bg-[#0A0A0C]/70 px-2.5 py-2 text-[11px] leading-relaxed text-[#71717A]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A1A1AA]" strokeWidth={1.5} aria-hidden="true" />
                  <p>
                    {pick(
                      'Teks, dokumen, CSV, JSON, dan kode paling efektif diperkecil. Untuk foto atau video besar, gunakan Image/Video Compressor terlebih dulu.',
                      'Text, docs, CSV, JSON & code compress most effectively. For photos or videos, run Image/Video Compressor first.',
                    )}
                  </p>
                </div>
              </div>

              {/* System Junk Filter Toggle */}
              <div className="border-t border-white/[0.06] pt-3.5">
                <label
                  htmlFor="zip-ignore-system-checkbox"
                  className="flex min-h-[44px] cursor-pointer items-center gap-2.5 sm:min-h-0 sm:items-start"
                >
                  <input
                    id="zip-ignore-system-checkbox"
                    type="checkbox"
                    checked={ignoreSystemFiles}
                    disabled={isCompressing}
                    onChange={(event) => toggleIgnoreSystemFiles(event.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/[0.20] bg-[#0A0A0C] accent-[#38BDF8]"
                  />
                  <span className="text-xs leading-relaxed text-[#A1A1AA]">
                    {pick(
                      'Abaikan file sistem (.DS_Store, ._*, Thumbs.db, __MACOSX)',
                      'Ignore OS junk files (.DS_Store, ._*, Thumbs.db, __MACOSX)',
                    )}
                  </span>
                </label>
              </div>

              {/* Desktop Primary CTA */}
              <div className="hidden flex-col gap-2 border-t border-white/[0.06] pt-3.5 md:flex">
                <button
                  type="button"
                  id="zip-compress-btn"
                  disabled={!hasActiveItems || isCompressing}
                  onClick={startCompression}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-[#71717A]"
                >
                  {isCompressing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                      <span>{pick('Mengompresi…', 'Compressing…')}</span>
                    </>
                  ) : (
                    <>
                      <Archive className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>
                        {pick(
                          `Kompres ke ZIP (${activeItems.length} file)`,
                          `Compress to ZIP (${activeItems.length} files)`,
                        )}
                      </span>
                    </>
                  )}
                </button>

                {isCompressing && (
                  <button
                    type="button"
                    id="zip-cancel-btn"
                    onClick={cancelCompression}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.12] bg-[#17191F] px-3 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#F4F4F5] sm:min-h-[36px]"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>{pick('Batalkan', 'Cancel')}</span>
                  </button>
                )}
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* Mobile Sticky Bottom Bar */}
      {hasAnyItems && (
        <StickyMobileBar
          summary={`${activeItems.length} file · ${formatBytes(totalActiveBytes)}`}
          subsummary={
            result && !isCompressing
              ? `${safeOutputFileName} (${formatBytes(result.zipBytes)})`
              : safeOutputFileName
          }
          actionLabel={
            result && !isCompressing
              ? pick('Unduh ZIP', 'Download ZIP')
              : pick('Kompres ke ZIP', 'Compress to ZIP')
          }
          onAction={result && !isCompressing ? downloadResult : startCompression}
          disabled={!result && !hasActiveItems}
          isLoading={isCompressing}
          loadingLabel={progress ? `${progress.percent}%…` : pick('Mengompresi…', 'Compressing…')}
          onCancel={isCompressing ? cancelCompression : undefined}
          testId="zip-sticky-mobile-bar"
        />
      )}
    </div>
  )
}
