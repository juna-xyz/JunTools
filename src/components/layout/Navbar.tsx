import { ArrowLeft } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { getToolByRoute } from '../../core/registry'

export function Navbar() {
  const location = useLocation()
  const activeTool = getToolByRoute(location.pathname)
  const isHome = location.pathname === '/'

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0B0F19]/82 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/"
            id="nav-brand-link"
            className="group flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
          >
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#38BDF8]/30 bg-[#111827] shadow-inner transition-colors group-hover:border-[#38BDF8]/60"
              aria-hidden="true"
            >
              <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
                <path
                  d="M9 7H23V11.5H17.5V20.5C17.5 23.5376 15.0376 26 12 26H7.5V21.5H11.5C12.6046 21.5 13.5 20.6046 13.5 19.5V11.5H9V7Z"
                  fill="#38BDF8"
                />
                <rect x="19.5" y="17.5" width="5.5" height="5.5" rx="1.5" fill="#E2E8F0" />
              </svg>
            </span>
            <div className="flex flex-col leading-none">
              <span className="text-base font-bold tracking-tight text-slate-50">JunTools</span>
              <span className="font-mono text-[11px] text-slate-400">tools.junspace.dev</span>
            </div>
          </Link>

          {activeTool && (
            <div className="hidden items-center gap-2 sm:flex">
              <span className="text-slate-700" aria-hidden="true">
                /
              </span>
              <span className="truncate rounded-md bg-slate-800/70 px-2.5 py-1 text-xs font-semibold text-[#38BDF8]">
                {activeTool.shortName}
              </span>
            </div>
          )}
        </div>

        <nav aria-label="Navigasi utama" className="flex items-center gap-2 sm:gap-3">
          {!isHome && (
            <Link
              to="/"
              id="nav-back-catalog"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-white sm:text-sm"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Semua Tool</span>
            </Link>
          )}

          <a
            href="https://github.com/juna-xyz/JunTools"
            target="_blank"
            rel="noreferrer"
            id="nav-github-link"
            aria-label="Repositori GitHub JunTools"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-white sm:text-sm"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
              <path d="M12 .5C5.649.5.5 5.649.5 12c0 5.083 3.292 9.394 7.865 10.916.575.106.785-.249.785-.554 0-.273-.01-1-.015-1.963-3.199.695-3.874-1.542-3.874-1.542-.523-1.329-1.277-1.682-1.277-1.682-1.044-.714.079-.7.079-.7 1.154.081 1.762 1.185 1.762 1.185 1.026 1.758 2.692 1.25 3.348.956.104-.743.402-1.25.731-1.538-2.553-.291-5.238-1.276-5.238-5.683 0-1.256.449-2.282 1.184-3.087-.119-.291-.513-1.462.112-3.047 0 0 .966-.309 3.163 1.179a11.01 11.01 0 0 1 2.88-.387c.977.005 1.962.132 2.881.387 2.196-1.488 3.16-1.179 3.16-1.179.627 1.585.233 2.756.114 3.047.737.805 1.183 1.831 1.183 3.087 0 4.418-2.689 5.389-5.25 5.674.413.355.781 1.057.781 2.13 0 1.538-.014 2.778-.014 3.156 0 .308.207.666.791.553C20.213 21.389 23.5 17.08 23.5 12 23.5 5.649 18.351.5 12 .5Z" />
            </svg>
            <span className="hidden sm:inline">GitHub</span>
          </a>
        </nav>
      </div>
    </header>
  )
}
