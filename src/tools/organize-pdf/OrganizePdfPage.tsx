import { move } from '@dnd-kit/helpers'
import { DragDropProvider } from '@dnd-kit/react'
import { AlertCircle, Check, Download, FileText, Loader2, RotateCcw, Undo2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { PrivacyBadge } from '../../components/layout/PrivacyBadge'
import { ToolHeader } from '../../components/layout/ToolHeader'
import { toolErrorMessage } from '../../components/pdf/pdf-error'
import { SignedPdfNotice } from '../../components/pdf/SignedPdfNotice'
import { useOutputName } from '../../components/pdf/use-output-name'
import { CompletedTimestampBadge } from '../../components/ui/CompletedTimestampBadge'
import { ContinueWith } from '../../components/ui/ContinueWith'
import { Dropzone } from '../../components/ui/Dropzone'
import { FilenameInput } from '../../components/ui/FilenameInput'
import { IncomingFiles } from '../../components/ui/IncomingFiles'
import { ShareFileButton } from '../../components/ui/ShareFileButton'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import { announce } from '../../core/announce'
import { downloadGenericBlob } from '../../core/download'
import { extractBaseName, withNameSuffix } from '../../core/filename'
import { formatBytes } from '../../core/format'
import { toFile } from '../../core/handoff'
import { isUntouched, removePage, shiftPage, startPages, turnPage, type ArrangedPage } from '../../core/page-arrangement'
import { openPdfJsDocument, PdfToolError, readPdfFile, type OpenedPdfJs } from '../../core/pdf-render'
import { useT } from '../../core/preferences'
import { useSuggestedName } from '../../core/useSuggestedName'
import { PageCard, type PageAction } from './components/PageCard'
import { savePages } from './save-pages'

const MAX_INPUT_BYTES = 150 * 1024 * 1024

interface LoadedPdf extends OpenedPdfJs {
  file: File
  name: string
  /** A copy of pages has neither a fillable form nor bookmarks. */
  hasForm: boolean
  hasBookmarks: boolean
}

const secondaryBtn =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.16] hover:text-zinc-50 focus-visible:outline-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[34px]'

export default function OrganizePdfPage() {
  const { pick } = useT()
  const [pdf, setPdf] = useState<LoadedPdf | null>(null)
  /** Every arrangement so far; the last one is on screen, so Undo only drops it. */
  const [history, setHistory] = useState<ArrangedPage[][]>([[]])
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [result, setResult] = useState<{ blob: Blob; completedAt: number; pageCount: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const gridRef = useRef<HTMLOListElement | null>(null)
  const resultRef = useRef<HTMLElement | null>(null)
  const focusAfterRemoval = useRef<number | null>(null)

  const pages = history[history.length - 1]
  const pageCount = pdf?.doc.numPages ?? 0
  const removedCount = pageCount - pages.length

  useEffect(() => () => pdf?.close(), [pdf])
  useEffect(() => () => abortRef.current?.abort(), [])

  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ block: 'nearest' })
  }, [result])

  // The pressed button left together with its page; go on at the page that took its place
  useEffect(() => {
    if (focusAfterRemoval.current === null) return
    const card = gridRef.current?.children[Math.min(focusAfterRemoval.current, pages.length - 1)]
    focusAfterRemoval.current = null
    card?.querySelector<HTMLElement>('[data-action=remove]')?.focus({ preventScroll: true })
  }, [pages])

  const fallbackBase = withNameSuffix(
    extractBaseName(pdf?.name ?? '', 'pdf') || pick('dokumen', 'document'),
    pick('atur', 'organized'),
  )
  const { name: baseName, setName: setBaseName } = useSuggestedName(fallbackBase)
  const outputName = useOutputName(baseName, fallbackBase, 'pdf', result?.completedAt ?? null)

  const loadFile = useCallback(
    async (files: File[]) => {
      const file = files[0]
      if (!file) return
      setError(null)
      setIsLoading(true)
      try {
        const opened = await openPdfJsDocument(await readPdfFile(file, MAX_INPUT_BYTES))
        if (opened.isLocked) {
          opened.close()
          throw new PdfToolError('locked', 'The PDF’s owner has locked it against changes.')
        }
        const [outline, fields] = await Promise.all([
          opened.doc.getOutline().catch(() => null),
          opened.doc.getFieldObjects().catch(() => null),
        ])
        setPdf({
          ...opened,
          file,
          name: file.name || pick('dokumen.pdf', 'document.pdf'),
          hasForm: Boolean(fields?.size),
          hasBookmarks: Boolean(outline?.length),
        })
        setHistory([startPages(opened.doc.numPages)])
        setResult(null)
      } catch (err) {
        setError(toolErrorMessage(err, pick, MAX_INPUT_BYTES))
      } finally {
        setIsLoading(false)
      }
    },
    [pick],
  )

  const change = useCallback((next: (current: ArrangedPage[]) => ArrangedPage[]) => {
    setHistory((all) => {
      const current = all[all.length - 1]
      const changed = next(current)
      return changed === current ? all : [...all, changed]
    })
    setResult(null)
    setError(null)
  }, [])

  const onAction = useCallback(
    (action: PageAction, id: number, index: number) => {
      if (action === 'back' || action === 'forward') {
        change((current) => shiftPage(current, id, action === 'back' ? -1 : 1))
        announce(action === 'back' ? pick('Halaman maju satu tempat.', 'Page moved one place earlier.') : pick('Halaman mundur satu tempat.', 'Page moved one place later.'))
      } else if (action === 'turn') {
        change((current) => turnPage(current, id))
        announce(pick('Halaman diputar 90 derajat.', 'Page rotated 90 degrees.'))
      } else {
        focusAfterRemoval.current = index
        change((current) => removePage(current, id))
        announce(pick('Halaman dihapus.', 'Page deleted.'))
      }
    },
    [change, pick],
  )

  const undo = useCallback(() => {
    setHistory((all) => (all.length > 1 ? all.slice(0, -1) : all))
    setResult(null)
    announce(pick('Perubahan terakhir diurungkan.', 'Last change undone.'))
  }, [pick])

  const save = useCallback(async () => {
    if (!pdf || isSaving) return
    const controller = new AbortController()
    abortRef.current = controller
    setIsSaving(true)
    setError(null)
    setResult(null)
    try {
      const blob = await savePages(pdf.file, pages, controller.signal)
      setResult({ blob, completedAt: Date.now(), pageCount: pages.length })
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsSaving(false)
    }
  }, [isSaving, pages, pdf])

  const cancel = useCallback(() => abortRef.current?.abort(), [])

  const reset = useCallback(() => {
    abortRef.current?.abort()
    setPdf(null)
    setHistory([[]])
    setResult(null)
    setError(null)
  }, [])

  const download = useCallback(() => {
    if (result) downloadGenericBlob(result.blob, outputName)
  }, [outputName, result])

  const summary = `${pages.length} ${pick('halaman', pages.length === 1 ? 'page' : 'pages')}`
  const removedNote = removedCount > 0 ? pick(`${removedCount} dihapus`, `${removedCount} deleted`) : null

  return (
    <div className={`space-y-6 ${pdf ? 'pb-24 md:pb-0' : ''}`}>
      <ToolHeader
        suiteName="JunFiles"
        categoryLabel="PDF"
        title={pick('Atur Halaman PDF', 'Organize PDF Pages')}
        description={pick(
          'Urutkan, putar, dan hapus halaman PDF sambil melihat isinya. Semua di perangkatmu.',
          'Reorder, rotate, and delete PDF pages while you see what is on them. All on your device.',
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
            id="organize-pdf-dropzone"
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
              `Maks ${formatBytes(MAX_INPUT_BYTES)} · diproses di browser, tidak di-upload`,
              `Max ${formatBytes(MAX_INPUT_BYTES)} · processed in your browser, never uploaded`,
            )}
            buttonLabel={pick('Pilih PDF', 'Choose PDF')}
          />
          <div className="flex justify-center">
            <PrivacyBadge />
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#111216] p-4">
            <div className="flex min-w-0 items-center gap-3">
              <FileText className="h-5 w-5 shrink-0 text-zinc-100" strokeWidth={1.5} aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-zinc-50" title={pdf.name}>{pdf.name}</p>
                <p className="mt-0.5 font-mono text-xs tabular-nums text-zinc-400">
                  {pageCount} {pick('halaman', pageCount === 1 ? 'page' : 'pages')} · {formatBytes(pdf.file.size)}
                </p>
              </div>
            </div>
            <button type="button" onClick={reset} disabled={isSaving} className={secondaryBtn}>
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span>{pick('Ganti PDF', 'Change PDF')}</span>
            </button>
          </div>

          {pdf.isSigned && <SignedPdfNotice />}

          {result && (
            <section
              ref={resultRef}
              aria-label={pick('Hasil', 'Result')}
              data-testid="organize-pdf-result"
              className="animate-enter-up scroll-mt-20 space-y-4 rounded-lg border border-white/[0.14] bg-[#111216] p-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                  <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </span>
                <p className="text-sm font-medium text-zinc-50">
                  {pick('PDF siap diunduh', 'PDF ready to download')}{' '}
                  <span className="font-mono text-xs text-zinc-400">
                    ({result.pageCount} {pick('halaman', result.pageCount === 1 ? 'page' : 'pages')} · {formatBytes(result.blob.size)})
                  </span>
                </p>
                <CompletedTimestampBadge timestamp={result.completedAt} />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={download}
                  data-testid="organize-pdf-download"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[36px]"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{pick('Unduh PDF', 'Download PDF')}</span>
                </button>
                <ShareFileButton blob={result.blob} fileName={outputName} />
              </div>
              <ContinueWith kind="pdf" files={() => [toFile(result.blob, outputName)]} />
            </section>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_316px] lg:items-start">
            <section aria-label={pick('Halaman', 'Pages')} className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-white/[0.08] bg-[#111216] px-3 py-2">
                <p data-testid="organize-pdf-summary" className="font-mono text-xs tabular-nums text-zinc-100">
                  {summary}
                  {removedNote && <span className="text-zinc-400"> · {removedNote}</span>}
                </p>
                <div className="flex gap-2">
                  <button type="button" onClick={undo} disabled={isSaving || history.length === 1} data-testid="organize-pdf-undo" className={secondaryBtn}>
                    <Undo2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>{pick('Urungkan', 'Undo')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => change(() => startPages(pageCount))}
                    disabled={isSaving || isUntouched(pages, pageCount)}
                    data-testid="organize-pdf-restore"
                    className={secondaryBtn}
                  >
                    <span>{pick('Kembalikan semua', 'Restore all')}</span>
                  </button>
                </div>
              </div>

              <DragDropProvider
                onDragEnd={(event) => {
                  const moved = event.canceled ? pages : move(pages, event)
                  if (moved !== pages) change(() => moved)
                }}
              >
                <ol ref={gridRef} data-testid="page-grid" className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 2xl:grid-cols-5">
                  {pages.map((page, index) => (
                    <PageCard
                      key={page.id}
                      doc={pdf.doc}
                      page={page}
                      index={index}
                      isLast={index === pages.length - 1}
                      disabled={isSaving}
                      onAction={onAction}
                    />
                  ))}
                </ol>
              </DragDropProvider>
            </section>

            <aside aria-label={pick('Simpan', 'Save')} className="w-full lg:sticky lg:top-[72px]">
              <div className="space-y-4 rounded-lg border border-white/[0.08] bg-[#111216] p-4">
                <FilenameInput
                  id="organize-pdf-filename"
                  testId="organize-pdf-filename"
                  value={baseName}
                  onChange={setBaseName}
                  extension="pdf"
                  fallbackBase={fallbackBase}
                  timestampDate={result ? new Date(result.completedAt) : undefined}
                  disabled={isSaving}
                />

                {(pdf.hasForm || pdf.hasBookmarks) && (
                  <p data-testid="organize-pdf-loss" className="text-[11px] leading-relaxed text-amber-300">
                    {pdf.hasForm && pick('Isian formulir ikut tersimpan, tapi tidak bisa diubah lagi. ', 'Form answers are kept but can no longer be edited. ')}
                    {pdf.hasBookmarks && pick('Bookmark (daftar isi di samping) tidak ikut. ', 'Bookmarks (the outline in the sidebar) are left out. ')}
                    {pick('Simpan file aslinya.', 'Keep the original file.')}
                  </p>
                )}

                <div className="hidden space-y-2 md:block">
                  <button
                    type="button"
                    onClick={() => void save()}
                    disabled={isSaving}
                    data-testid="organize-pdf-save"
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-zinc-500"
                  >
                    {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />}
                    <span>{isSaving ? pick('Menyimpan…', 'Saving…') : pick('Simpan PDF', 'Save PDF')}</span>
                  </button>
                  {isSaving && (
                    <button type="button" onClick={cancel} className={`${secondaryBtn} w-full`}>
                      <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>{pick('Batal', 'Cancel')}</span>
                    </button>
                  )}
                </div>
              </div>
            </aside>
          </div>

          <StickyMobileBar
            summary={summary}
            subsummary={result ? formatBytes(result.blob.size) : (removedNote ?? undefined)}
            actionLabel={result ? pick('Unduh PDF', 'Download PDF') : pick('Simpan PDF', 'Save PDF')}
            onAction={result ? download : () => void save()}
            isLoading={isSaving}
            loadingLabel={pick('Menyimpan…', 'Saving…')}
            onCancel={isSaving ? cancel : undefined}
          />
        </div>
      )}
    </div>
  )
}
