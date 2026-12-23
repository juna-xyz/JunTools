import { ArrowLeft, Moon, Sun } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { getLocalizedSuite, getLocalizedTool } from '../../core/i18n'
import { usePreferences, useT } from '../../core/preferences'
import { getSuiteById, getToolByRoute } from '../../core/registry'

export function Navbar() {
  const location = useLocation()
  const { theme, toggleTheme, toggleLocale } = usePreferences()
  const { locale, pick } = useT()

  const activeTool = getToolByRoute(location.pathname)
  const localizedTool = activeTool ? getLocalizedTool(activeTool, locale) : null
  const activeSuite = activeTool ? getLocalizedSuite(getSuiteById(activeTool.suite), locale) : null
  const isHome = location.pathname === '/'

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-white/[0.08] bg-[#0A0A0C]/92 backdrop-blur-sm">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <Link
            to="/"
            id="nav-brand-link"
            className="group inline-flex min-h-[44px] items-center gap-2 text-[15px] font-semibold tracking-tight text-[#F4F4F5] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] sm:min-h-0"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 shrink-0"
              aria-hidden="true"
            >
              <rect
                x="2"
                y="2"
                width="20"
                height="20"
                rx="5"
                fill="#111216"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="1.5"
              />
              <path
                d="M14.5 7v6.2a2.8 2.8 0 0 1-5.6 0v-.6"
                fill="none"
                stroke="#F4F4F5"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="14.5" cy="7" r="1.25" fill="#38BDF8" />
            </svg>
            <span>JunTools</span>
            <span className="rounded border border-white/[0.10] bg-[#111216] px-1.5 py-px font-mono text-[10px] font-medium text-[#A1A1AA]">
              v{import.meta.env.VITE_APP_VERSION.split('.').slice(0, 2).join('.')}
            </span>
          </Link>

          {localizedTool && activeSuite && (
            <div className="hidden min-w-0 items-center gap-2 md:flex">
              <span className="text-[#71717A]" aria-hidden="true">
                /
              </span>
              <span className="shrink-0 font-mono text-xs text-[#38BDF8]">{activeSuite.name}</span>
              <span className="text-[#71717A]" aria-hidden="true">
                /
              </span>
              <span className="truncate text-sm text-[#A1A1AA]">{localizedTool.shortName}</span>
            </div>
          )}
        </div>

        <nav
          aria-label={pick('Navigasi utama', 'Primary navigation')}
          className="flex shrink-0 items-center gap-1.5 sm:gap-2.5"
        >
          {!isHome && (
            <Link
              to="/"
              id="nav-back-catalog"
              aria-label={pick('Kembali ke Katalog', 'Back to Catalog')}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#F4F4F5] sm:min-h-[32px] sm:min-w-0 sm:px-2"
            >
              <ArrowLeft className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span className="hidden sm:inline">{pick('Katalog', 'Catalog')}</span>
            </Link>
          )}

          <span className="hidden items-center gap-1.5 font-mono text-xs text-[#71717A] lg:inline-flex">
            <span
              aria-hidden="true"
              className="status-dot-live h-1.5 w-1.5 rounded-full bg-emerald-400"
            />
            <span>{pick('100% lokal di browser', '100% client-side')}</span>
          </span>

          {/* Language Toggle: ID / EN */}
          <button
            type="button"
            id="lang-toggle-btn"
            data-testid="lang-toggle-btn"
            onClick={toggleLocale}
            aria-label={pick('ID / EN: ganti bahasa ke English', 'ID / EN: switch language to Indonesian')}
            title={pick('Bahasa: Indonesia / English', 'Language: Indonesian / English')}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.08] bg-[#111216] px-2.5 font-mono text-[11px] font-semibold transition-colors hover:border-white/[0.18] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] sm:min-h-[32px] sm:px-2"
          >
            <span className={locale === 'id' ? 'text-[#38BDF8]' : 'text-[#71717A]'}>ID</span>
            <span className="text-[#71717A]" aria-hidden="true">
              /
            </span>
            <span className={locale === 'en' ? 'text-[#38BDF8]' : 'text-[#71717A]'}>EN</span>
          </button>

          {/* Theme Toggle: Icon + color only */}
          <button
            type="button"
            id="theme-toggle-btn"
            data-testid="theme-toggle-btn"
            onClick={toggleTheme}
            aria-label={
              theme === 'dark'
                ? pick('Aktifkan Light Mode', 'Switch to Light Mode')
                : pick('Aktifkan Dark Mode', 'Switch to Dark Mode')
            }
            title={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] sm:h-8 sm:w-8 ${
              theme === 'dark'
                ? 'border-amber-500/25 bg-amber-500/10 text-amber-300 hover:border-amber-500/45 hover:bg-amber-500/20'
                : 'border-[#0284C7]/30 bg-[#0284C7]/10 text-[#0284C7] hover:bg-[#0284C7]/15'
            }`}
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
            )}
          </button>

          <a
            href="https://github.com/juna-xyz/JunTools"
            target="_blank"
            rel="noopener noreferrer"
            id="nav-github-link"
            aria-label={pick('Repositori GitHub JunTools', 'JunTools GitHub Repository')}
            className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#111216] px-2.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.18] hover:text-[#F4F4F5] sm:h-8 sm:min-w-0"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
              <path d="M12 .5C5.649.5.5 5.649.5 12c0 5.083 3.292 9.394 7.865 10.916.575.106.785-.249.785-.554 0-.273-.01-1-.015-1.963-3.199.695-3.874-1.542-3.874-1.542-.523-1.329-1.277-1.682-1.277-1.682-1.044-.714.079-.7.079-.7 1.154.081 1.762 1.185 1.762 1.185 1.026 1.758 2.692 1.25 3.348.956.104-.743.402-1.25.731-1.538-2.553-.291-5.238-1.276-5.238-5.683 0-1.256.449-2.282 1.184-3.087-.119-.291-.513-1.462.112-3.047 0 0 .966-.309 3.163 1.179a11.01 11.01 0 0 1 2.88-.387c.977.005 1.962.132 2.881.387 2.196-1.488 3.16-1.179 3.16-1.179.627 1.585.233 2.756.114 3.047.737.805 1.183 1.831 1.183 3.087 0 4.418-2.689 5.389-5.25 5.674.413.355.781 1.057.781 2.13 0 1.538-.014 2.778-.014 3.156 0 .308.207.666.791.553C20.213 21.389 23.5 17.08 23.5 12 23.5 5.649 18.351.5 12 .5Z" />
            </svg>
            <span className="hidden sm:inline">GitHub</span>
          </a>
        </nav>
      </div>
    </header>
  )
}

