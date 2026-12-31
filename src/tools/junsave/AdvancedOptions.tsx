import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useT } from '../../core/preferences'

interface AdvancedOptionsProps {
  id: string
  /** What is inside, or what is set right now. */
  summary: string
  children: ReactNode
}

/** Keeps the rarely used controls of a JunSave tool out of sight until they are wanted. */
export function AdvancedOptions({ id, summary, children }: AdvancedOptionsProps) {
  const { pick } = useT()
  const [open, setOpen] = useState(false)
  return (
    <section className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#111216]">
      <button
        type="button"
        id={`${id}-toggle`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-h-[52px] w-full items-center gap-3 px-4 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#38BDF8]"
      >
        <SlidersHorizontal className="h-4 w-4 shrink-0 text-zinc-400" strokeWidth={1.5} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold text-zinc-100">{pick('Opsi Lanjutan', 'Advanced Options')}</span>
          <span className="block truncate text-[11px] text-zinc-400">{summary}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div id={id} className="space-y-5 border-t border-white/[0.08] p-4">
          {children}
        </div>
      )}
    </section>
  )
}
