import { Lock } from 'lucide-react'

export function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-800/70 bg-[#0B0F19]/90">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-4 py-6 text-xs text-slate-400 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <Lock className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-slate-200">JunTools</strong> — Bagian dari ekosistem{' '}
            <span className="font-mono text-slate-300">junspace.dev</span>. Nol pelacak, nol iklan, 100% client-side.
          </span>
        </div>

        <div className="flex items-center gap-4 font-mono text-[11px] text-slate-500">
          <span>Vite · React · Web Workers</span>
          <a
            href="https://github.com/juna-xyz/JunTools"
            target="_blank"
            rel="noreferrer"
            className="text-slate-400 transition-colors hover:text-[#38BDF8]"
          >
            Open Source
          </a>
        </div>
      </div>
    </footer>
  )
}
