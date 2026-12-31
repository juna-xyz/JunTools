import { ArrowRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { packFiles, receiversOf, type FileKind } from '../../core/handoff'
import { getLocalizedTool } from '../../core/i18n'
import { useT } from '../../core/preferences'
import { getActiveTools, getToolByRoute } from '../../core/registry'
import { ToolIcon } from './ToolIcon'

const MAX_SUGGESTIONS = 3

interface SendToToolsProps {
  toolIds: readonly string[]
  /** Runs on the click, so a result that takes time is only made when it is wanted. An empty list means it failed. */
  files: () => File[] | Promise<File[]>
  disabled?: boolean
}

/** One button per tool. Each opens the tool with the files already in it. */
export function SendToTools({ toolIds, files, disabled = false }: SendToToolsProps) {
  const { locale } = useT()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [isPreparing, setIsPreparing] = useState(false)
  const isMountedRef = useRef(false)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const tools = toolIds.flatMap((id) => {
    const tool = getActiveTools().find((entry) => entry.id === id)
    return tool ? [getLocalizedTool(tool, locale)] : []
  })

  const send = async (route: string) => {
    setIsPreparing(true)
    try {
      const ready = await files()
      // The user may have gone elsewhere while the files were being made
      if (ready.length === 0 || !isMountedRef.current) return
      await navigate(route, { state: packFiles(ready, getToolByRoute(pathname)?.id ?? null) })
    } finally {
      setIsPreparing(false)
    }
  }

  return tools.map((tool) => (
    <button
      key={tool.id}
      type="button"
      data-testid={`send-to-${tool.id}`}
      disabled={disabled || isPreparing}
      onClick={() => void send(tool.route)}
      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.10] bg-[#17191F] px-3 text-xs font-medium text-zinc-100 transition-colors hover:border-[#38BDF8]/50 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[36px]"
    >
      <ToolIcon id={tool.icon} className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
      {tool.shortName}
    </button>
  ))
}

interface ContinueWithProps extends Pick<SendToToolsProps, 'files' | 'disabled'> {
  kind: FileKind
  /** How many files the result has. More than one only goes to tools that take several. */
  count?: number
  className?: string
}

/** "Lanjut ke …" under a result: the next tools for it, without downloading and choosing the file again. */
export function ContinueWith({ kind, count = 1, className = '', ...sending }: ContinueWithProps) {
  const { pick } = useT()
  const { pathname } = useLocation()
  const from = getToolByRoute(pathname)?.id
  const toolIds = receiversOf(kind, { count, from }).slice(0, MAX_SUGGESTIONS)

  if (toolIds.length === 0) return null

  return (
    <div
      role="group"
      aria-label={pick('Lanjutkan hasil ini ke tool lain', 'Continue with this result in another tool')}
      data-testid="continue-with"
      className={`flex flex-wrap items-center gap-2 border-t border-white/[0.08] pt-3 ${className}`}
    >
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400">
        {pick('Lanjut ke', 'Continue to')}
        <ArrowRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <SendToTools toolIds={toolIds} {...sending} />
    </div>
  )
}
