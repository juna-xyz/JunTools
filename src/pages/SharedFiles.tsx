import { Share2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { SendToTools } from '../components/ui/ContinueWith'
import { formatBytes } from '../core/format'
import { sharedReceivers } from '../core/handoff'
import { useT } from '../core/preferences'
import { discardSharedFiles, takeSharedFiles } from '../core/shared-files'

const MAX_LISTED = 4

/** On the home page after sharing files to the installed app: which tool should open them? */
export function SharedFiles() {
  const { pick } = useT()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [shared] = useState(() => searchParams.get('shared'))
  /** `null`: nothing to show. An empty list: files were shared, but they did not arrive. */
  const [files, setFiles] = useState<File[] | null>(null)
  const toolIds = useMemo(() => sharedReceivers(files ?? []), [files])

  // StrictMode mounts twice. The timer leaves the files alone until the mount that stays.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (shared === null) {
        // Storage can be blocked; then nothing was kept either
        discardSharedFiles().catch(() => {})
        return
      }
      takeSharedFiles().then(setFiles, () => setFiles([]))
      // A reload or a bookmark must not announce the same files again
      void navigate('/', { replace: true })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [navigate, shared])

  if (!files) return null

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0)
  const hidden = files.length - MAX_LISTED

  return (
    <section
      aria-labelledby="shared-files-title"
      data-testid="shared-files"
      className="animate-enter-up space-y-3 rounded-lg border border-[#38BDF8]/40 bg-[#111216] p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div role="status" className="min-w-0 space-y-1">
          <h2 id="shared-files-title" className="flex items-center gap-2 text-sm font-semibold text-zinc-50">
            <Share2 className="h-4 w-4 shrink-0 text-[#38BDF8]" strokeWidth={1.6} aria-hidden="true" />
            {files.length > 0
              ? pick('Mau diapakan file ini?', 'What should happen to this?')
              : pick('File belum bisa diterima', 'The file did not arrive')}
          </h2>
          {files.length > 0 ? (
            <ul className="space-y-0.5 font-mono text-xs text-zinc-400">
              {files.slice(0, MAX_LISTED).map((file, index) => (
                <li key={index} className="truncate" title={file.name}>{file.name}</li>
              ))}
              {hidden > 0 && <li>{pick(`+${hidden} file lain`, `+${hidden} more`)}</li>}
              <li className="text-zinc-500">{formatBytes(totalBytes)}</li>
            </ul>
          ) : (
            <p className="text-xs leading-relaxed text-zinc-400">
              {pick(
                'Coba bagikan sekali lagi, atau buka salah satu tool di bawah lalu pilih filenya dari sana.',
                'Share it once more, or open one of the tools below and choose the file there.',
              )}
            </p>
          )}
        </div>
        <button
          type="button"
          aria-label={pick('Tutup', 'Close')}
          onClick={() => setFiles(null)}
          className="-mt-2.5 -mr-2.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-zinc-500 hover:text-zinc-200"
        >
          <X className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
        </button>
      </div>
      {toolIds.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <SendToTools toolIds={toolIds} files={() => files} />
        </div>
      )}
    </section>
  )
}
