import {
  Activity,
  Archive,
  ArrowRight,
  FileImage,
  Files,
  Film,
  Images,
  Maximize2,
  Minimize2,
  Network,
  RefreshCw,
  ScanLine,
  Scissors,
  Search,
  SlidersHorizontal,
  Video,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ComponentType, type MouseEvent } from 'react'
import { Link } from 'react-router'
import { PrivacyBadge } from '../components/layout/PrivacyBadge'
import { getLocalizedSuite, getLocalizedTool } from '../core/i18n'
import { useT } from '../core/preferences'
import {
  getToolsBySuite,
  TOOL_REGISTRY,
  TOOL_SUITES,
  type ToolIconId,
  type ToolRegistryEntry,
  type ToolSuiteId,
} from '../core/registry'

const ICON_MAP: Record<ToolIconId, ComponentType<{ className?: string; strokeWidth?: number }>> = {
  'file-image': FileImage,
  'scan-line': ScanLine,
  files: Files,
  scissors: Scissors,
  minimize: Minimize2,
  images: Images,
  'refresh-cw': RefreshCw,
  video: Video,
  archive: Archive,
  'maximize-2': Maximize2,
  film: Film,
  activity: Activity,
  sliders: SlidersHorizontal,
  network: Network,
}

type SuiteFilter = 'all' | ToolSuiteId

function handleTactileMouseMove(event: MouseEvent<HTMLAnchorElement>) {
  const rect = event.currentTarget.getBoundingClientRect()
  const x = event.clientX - rect.left
  const y = event.clientY - rect.top
  event.currentTarget.style.setProperty('--mouse-x', `${x}px`)
  event.currentTarget.style.setProperty('--mouse-y', `${y}px`)
}

function ToolCard({
  tool,
  index,
  categoryLabel,
}: {
  tool: ToolRegistryEntry
  index: number
  categoryLabel: string
}) {
  const Icon = ICON_MAP[tool.icon]
  const isActive = tool.status === 'active'
  const delayMs = Math.min(index * 30, 210)

  const content = (
    <div className="relative z-10 flex h-full flex-col justify-between gap-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <span
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border transition-colors duration-200 ${
            isActive
              ? 'border-white/[0.13] bg-[#1C202B] text-zinc-100 group-hover:border-[#38BDF8]/40 group-hover:text-white'
              : 'border-white/[0.06] bg-[#14161B] text-zinc-500'
          }`}
        >
          <Icon className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
        </span>

        <div className="flex items-center gap-1.5 font-mono text-[10px]">
          <span className="rounded border border-white/[0.10] bg-[#0D0F14] px-2 py-0.5 text-zinc-400">
            {categoryLabel}
          </span>
          {isActive ? (
            <span className="inline-flex items-center gap-1.5 rounded border border-white/[0.12] bg-[#1C202B] px-2 py-0.5 text-zinc-100">
              <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]" aria-hidden="true" />
              Active
            </span>
          ) : (
            <span className="rounded border border-white/[0.06] px-2 py-0.5 text-zinc-500">
              Soon
            </span>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <h3
            className={`text-base font-semibold tracking-tight sm:text-[17px] ${
              isActive ? 'text-zinc-50' : 'text-zinc-400'
            }`}
          >
            {tool.name}
          </h3>
          {isActive && (
            <ArrowRight
              className="h-4 w-4 shrink-0 text-zinc-500 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-[#38BDF8]"
              strokeWidth={1.5}
              aria-hidden="true"
            />
          )}
        </div>
        <p className="line-clamp-2 text-[13px] leading-relaxed text-zinc-400">{tool.tagline}</p>
      </div>

      <div className="flex flex-wrap gap-1.5 pt-0.5">
        {tool.highlights.map((tag) => (
          <span
            key={tag}
            className="rounded border border-white/[0.10] bg-[#0D0F14] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400"
          >
            {tag}
          </span>
        ))}
      </div>
    </div>
  )

  if (isActive) {
    return (
      <Link
        to={tool.route}
        id={`tool-card-${tool.id}`}
        data-testid={`tool-card-${tool.id}`}
        onMouseMove={handleTactileMouseMove}
        style={{ animationDelay: `${delayMs}ms` }}
        className="tool-card tactile-card animate-enter-up group block h-full rounded-lg transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
      >
        {content}
      </Link>
    )
  }

  return (
    <div
      data-testid={`tool-card-${tool.id}`}
      aria-disabled="true"
      style={{ animationDelay: `${delayMs}ms` }}
      className="animate-enter-up h-full rounded-lg border border-white/[0.06] bg-[#111216]/60 opacity-65"
    >
      {content}
    </div>
  )
}

export function LandingPage() {
  const { locale, pick } = useT()
  const [selectedSuite, setSelectedSuite] = useState<SuiteFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    document.title = pick(
      'JunTools v2.8 — Ekosistem Utilitas File, Media, Super Resolution & Jaringan',
      'JunTools v2.8 — Privacy-First File, Media, AI Super Resolution & Network Suite',
    )
  }, [pick])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const target = event.target as HTMLElement | null
        const tag = target?.tagName
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target?.isContentEditable
        ) {
          return
        }
        event.preventDefault()
        searchInputRef.current?.focus()
      } else if (event.key === 'Escape' && document.activeElement === searchInputRef.current) {
        setSearchQuery('')
        searchInputRef.current?.blur()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const suiteTabs: ReadonlyArray<{ id: SuiteFilter; label: string }> = [
    { id: 'all', label: pick('Semua', 'All') },
    { id: 'junfiles', label: 'JunFiles' },
    { id: 'junpicts', label: 'JunPicts / JunVids' },
    { id: 'junsr', label: 'JunSR' },
    { id: 'junnet', label: 'JunNet' },
  ]

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const visibleSuites = useMemo(() => {
    const baseSuites =
      selectedSuite === 'all'
        ? TOOL_SUITES
        : TOOL_SUITES.filter((suite) => suite.id === selectedSuite)

    if (!normalizedQuery) {
      return baseSuites.map((rawSuite, idx) => {
        const suite = getLocalizedSuite(rawSuite, locale)
        const tools = getToolsBySuite(rawSuite.id).map((t) => getLocalizedTool(t, locale))
        return {
          suite,
          indexNum: String(TOOL_SUITES.findIndex((s) => s.id === rawSuite.id) + 1 || idx + 1).padStart(
            2,
            '0',
          ),
          tools,
        }
      })
    }

    return baseSuites
      .map((rawSuite) => {
        const suite = getLocalizedSuite(rawSuite, locale)
        const matched = getToolsBySuite(rawSuite.id)
          .map((t) => getLocalizedTool(t, locale))
          .filter((tool) => {
            const haystack = `${tool.name} ${tool.shortName} ${tool.tagline} ${tool.categoryLabel} ${tool.keywords.join(' ')}`.toLowerCase()
            return haystack.includes(normalizedQuery)
          })
        return {
          suite,
          indexNum: String(TOOL_SUITES.findIndex((s) => s.id === rawSuite.id) + 1).padStart(2, '0'),
          tools: matched,
        }
      })
      .filter((group) => group.tools.length > 0)
  }, [locale, normalizedQuery, selectedSuite])

  const activeCount = TOOL_REGISTRY.filter((tool) => tool.status === 'active').length
  const totalMatching = visibleSuites.reduce((sum, g) => sum + g.tools.length, 0)

  return (
    <div className="space-y-8">
      {/* Compact Header — Catalog sits immediately above the fold */}
      <section className="animate-enter-up space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded border border-white/[0.10] bg-[#111216] px-2 py-0.5 font-mono text-[11px] font-medium text-[#38BDF8]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]" aria-hidden="true" />
            v2.8
          </span>
          <span className="font-mono text-[11px] text-zinc-400">
            {pick(
              'Scan Dokumen AI Hybrid + Ukuran Kertas & Auto-Timestamp di 14 Tools',
              'Hybrid AI Doc Scanner + Paper Presets & Auto-Timestamp Across All 14 Tools',
            )}
          </span>
        </div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-zinc-50 sm:text-3xl">
          {pick(
            'Ekosistem utilitas privacy-first di browser.',
            'Privacy-first browser utility ecosystem.',
          )}
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-zinc-400">
          {locale === 'en' ? (
            <>
              Four unified sub-suites — <span className="text-zinc-200">JunFiles</span> for PDF,
              projective camera scan &amp; archives,{' '}
              <span className="text-zinc-200">JunPicts / JunVids</span> for media conversion &amp;
              compression, <span className="text-zinc-200">JunSR</span> for 3-level DSP &amp;
              halo-free ONNX AI super resolution, and <span className="text-zinc-200">JunNet</span>{' '}
              for real speedtest, DoH benchmark &amp; OS scripts — all with locked-extension custom
              filename renaming before download.
            </>
          ) : (
            <>
              Empat sub-suite terpadu — <span className="text-zinc-200">JunFiles</span> untuk PDF,
              foto dokumen proyeksi &amp; arsip,{' '}
              <span className="text-zinc-200">JunPicts / JunVids</span> untuk konversi &amp; kompresi
              media, <span className="text-zinc-200">JunSR</span> untuk super resolution DSP &amp;
              AI ONNX 3-level alami anti-halo, serta <span className="text-zinc-200">JunNet</span>{' '}
              untuk speedtest, benchmark DoH &amp; skrip OS — lengkap dengan ubah nama file kustom
              sebelum unduh.
            </>
          )}
        </p>
        <div className="pt-0.5">
          <PrivacyBadge />
        </div>
      </section>

      {/* Suite Switcher, Search & Grouped Catalog */}
      <section aria-label={pick('Katalog Utilitas JunTools', 'JunTools Utility Catalog')} className="space-y-6">
        <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-3.5 lg:flex-row lg:items-center lg:justify-between">
          {/* Horizontally scrollable suite bar for mobile */}
          <div className="no-scrollbar -mx-1 overflow-x-auto px-1">
            <div
              role="tablist"
              aria-label={pick('Filter sub-suite JunTools', 'Filter JunTools sub-suites')}
              className="inline-flex min-w-max items-center rounded-md border border-white/[0.10] bg-[#111216] p-0.5"
            >
              {suiteTabs.map((tab) => {
                const active = selectedSuite === tab.id
                const count =
                  tab.id === 'all' ? TOOL_REGISTRY.length : getToolsBySuite(tab.id).length
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    data-testid={`suite-tab-${tab.id}`}
                    aria-selected={active}
                    onClick={() => setSelectedSuite(tab.id)}
                    className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded px-3.5 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-[32px] sm:px-3 ${
                      active
                        ? 'bg-[#17191F] text-zinc-50 ring-1 ring-white/[0.12]'
                        : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-[10px] ${
                        active ? 'text-[#38BDF8]' : 'text-zinc-600'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between lg:justify-end">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                id="catalog-search-input"
                aria-label={pick('Cari utilitas JunTools', 'Search JunTools utilities')}
                placeholder={pick('Cari tool (PDF, scan, AI, DNS)…', 'Search tools (PDF, scan, AI, DNS)…')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="min-h-[44px] w-full rounded-md border border-white/[0.10] bg-[#111216] pr-11 pl-8 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#38BDF8] focus:outline-none sm:min-h-[32px] sm:w-72 sm:pr-9"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label={pick('Hapus pencarian', 'Clear search')}
                  onClick={() => setSearchQuery('')}
                  className="absolute top-1/2 right-0 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded text-zinc-500 hover:text-zinc-200 sm:right-1 sm:h-6 sm:w-6"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded border border-white/[0.10] bg-[#17191F] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 sm:inline-flex"
                >
                  /
                </kbd>
              )}
            </div>

            <p className="font-mono text-xs whitespace-nowrap text-zinc-500">
              {normalizedQuery
                ? `${totalMatching} ${pick('hasil', 'results')}`
                : `${activeCount} tools active · ${TOOL_SUITES.length} suites`}
            </p>
          </div>
        </div>

        <div data-testid="tool-catalog-grid" className="space-y-9">
          {visibleSuites.length === 0 ? (
            <div className="surface-panel rounded-lg p-8 text-center">
              <p className="text-sm font-medium text-zinc-200">
                {pick(
                  `Tidak ada utilitas yang cocok dengan “${searchQuery.trim()}”`,
                  `No utilities matched “${searchQuery.trim()}”`,
                )}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {pick('Coba kata kunci lain seperti ', 'Try keywords like ')}
                <span className="font-mono">pdf</span>,{' '}
                <span className="font-mono">scan</span>,{' '}
                <span className="font-mono">upscale</span>,{' '}
                {pick('atau ', 'or ')}
                <span className="font-mono">speedtest</span>.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setSelectedSuite('all')
                }}
                className="mt-4 inline-flex min-h-[44px] items-center rounded-md border border-white/[0.12] bg-[#17191F] px-4 text-xs font-medium text-zinc-100 hover:border-white/[0.24] sm:min-h-[34px]"
              >
                {pick('Reset Filter', 'Reset Filters')}
              </button>
            </div>
          ) : (
            visibleSuites.map(({ suite, indexNum, tools }) => (
              <div
                key={suite.id}
                data-testid={`suite-section-${suite.id}`}
                className="space-y-3.5"
              >
                <div className="flex flex-col justify-between gap-1.5 border-l-2 border-white/[0.12] pl-3 sm:flex-row sm:items-end sm:gap-6">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-zinc-500">{indexNum}</span>
                      <h2 className="text-base font-semibold tracking-tight text-zinc-100">
                        {suite.name}
                      </h2>
                      <span className="font-mono text-[11px] text-[#38BDF8]">{suite.tagline}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-400">{suite.description}</p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-zinc-500 sm:text-right">
                    {tools.length} tools · {suite.privacyNote}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {tools.map((tool, index) => (
                    <ToolCard
                      key={tool.id}
                      tool={tool}
                      index={index}
                      categoryLabel={tool.categoryLabel}
                    />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  )
}
