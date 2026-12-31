import { CornerDownRight } from 'lucide-react'
import { useEffect, useEffectEvent, useState } from 'react'
import { useLocation } from 'react-router'
import { unpackFiles } from '../../core/handoff'
import { getLocalizedTool } from '../../core/i18n'
import { useT } from '../../core/preferences'
import { getActiveTools } from '../../core/registry'

interface IncomingFilesProps {
  /** The same function that the file picker calls, so the files are checked in the same way. */
  onFiles: (files: File[]) => unknown
  /** Whether the tool has a file open. The note is about that file, so it leaves together with it. */
  hasFiles: boolean
}

/** Receives files that another tool or the Share menu sent to this page, and says where they came from. */
export function IncomingFiles({ onFiles, hasFiles }: IncomingFilesProps) {
  const { locale, pick } = useT()
  const { state } = useLocation()
  const [source, setSource] = useState<{ from: string | null; names: string[] } | null>(null)
  const [isLoaded, setIsLoaded] = useState(false)

  // Refused by the tool, or closed later on. A file chosen after that did not come from there.
  if (source && isLoaded && !hasFiles) setSource(null)

  const receive = useEffectEvent(async () => {
    const parcel = unpackFiles(state)
    if (!parcel) return
    setSource({ from: parcel.from, names: parcel.files.map((file) => file.name) })
    await onFiles(parcel.files)
    setIsLoaded(true)
  })

  // StrictMode mounts twice. The timer leaves the files alone until the mount that stays.
  useEffect(() => {
    const timer = window.setTimeout(() => void receive(), 0)
    return () => window.clearTimeout(timer)
  }, [])

  if (!source || !hasFiles) return null

  const tool = getActiveTools().find((entry) => entry.id === source.from)
  const origin = tool ? getLocalizedTool(tool, locale).shortName : pick('menu Bagikan', 'the Share menu')
  const content = source.names.length === 1 ? source.names[0] : pick(`${source.names.length} file`, `${source.names.length} files`)

  return (
    <p role="status" data-testid="incoming-files" className="flex min-w-0 items-center gap-1.5 text-xs text-zinc-400">
      <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" strokeWidth={1.6} aria-hidden="true" />
      <span className="shrink-0">{pick(`Dari ${origin}:`, `From ${origin}:`)}</span>
      <span className="truncate font-mono text-zinc-200" title={content}>{content}</span>
    </p>
  )
}
