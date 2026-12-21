import {
  Activity,
  Archive,
  ArrowRight,
  BriefcaseBusiness,
  ChevronDown,
  FileDown,
  FileImage,
  Files,
  Film,
  History,
  IdCard,
  Images,
  Maximize2,
  MessageCircle,
  Minimize2,
  Network,
  RefreshCw,
  ScanLine,
  Scissors,
  Search,
  Signature,
  SlidersHorizontal,
  Sparkles,
  Stamp,
  Star,
  Video,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { Link } from 'react-router'
import { PrivacyBadge } from '../components/layout/PrivacyBadge'
import { getLocalizedSuite, getLocalizedTool } from '../core/i18n'
import {
  clearRecentTools,
  MAX_PINNED_TOOLS,
  PINNED_TOOLS_STORAGE_KEY,
  readPinnedTools,
  readRecentTools,
  RECENT_TOOLS_STORAGE_KEY,
  useT,
  writePinnedTools,
} from '../core/preferences'
import {
  getActiveTools,
  getToolsBySuite,
  TOOL_REGISTRY,
  TOOL_SUITES,
  type ToolIconId,
  type ToolRegistryEntry,
  type ToolSuiteId,
} from '../core/registry'

const ICON_MAP: Record<ToolIconId, LucideIcon> = {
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
  'file-down': FileDown,
  signature: Signature,
  stamp: Stamp,
  'id-card': IdCard,
}

/** Shown above the fold: the everyday paperwork jobs people look for most. */
const POPULAR_TOOL_IDS = ['jpg-to-pdf', 'doc-scanner', 'compress-pdf', 'watermark-doc', 'sign-pdf', 'id-photo-sheet'] as const

type UseCaseId = 'job' | 'chat' | 'print' | 'enhance'
const USE_CASES: ReadonlyArray<{ id: UseCaseId; icon: LucideIcon; tools: readonly string[] }> = [
  { id: 'job', icon: BriefcaseBusiness, tools: ['jpg-to-pdf', 'compress-pdf', 'id-photo-sheet', 'sign-pdf', 'watermark-doc', 'merge-pdf'] },
  { id: 'chat', icon: MessageCircle, tools: ['image-compressor', 'video-compressor', 'image-converter', 'compress-pdf'] },
  { id: 'print', icon: IdCard, tools: ['id-photo-sheet', 'doc-scanner', 'watermark-doc', 'jpg-to-pdf'] },
  { id: 'enhance', icon: Sparkles, tools: ['sr-image', 'sr-video', 'image-converter'] },
]

type SuiteFilter = 'all' | ToolSuiteId
type LocalizedTool = ToolRegistryEntry & { categoryLabel: string }
type Pick = (id: string, en: string) => string

const ACTIVE_TOOL_IDS = new Set(getActiveTools().map((tool) => tool.id))

/** Filler words people type ("jpg ke pdf", "foto jadi pdf", "image to pdf") that shouldn't have to match. */
const SEARCH_STOP_WORDS = new Set(['ke', 'jadi', 'dan', 'di', 'untuk', 'buat', 'yang', 'mau', 'cara', 'to', 'and', 'the', 'a', 'an', 'for', 'into', 'of', 'how'])

/** Name hits outrank keyword hits, which outrank tagline hits; every term must hit somewhere. */
function scoreTool(tool: LocalizedTool, terms: readonly string[]): number {
  const fields = [
    { text: `${tool.name} ${tool.shortName}`.toLowerCase(), weight: 3 },
    { text: tool.keywords.join(' | ').toLowerCase(), weight: 2 },
    { text: `${tool.tagline} ${tool.categoryLabel}`.toLowerCase(), weight: 1 },
  ]
  let score = 0
  for (const term of terms) {
    // Short terms ("wa", "ai") must be a whole word, or "wa" would match "watermark"
    const hits = (text: string) =>
      term.length <= 2 ? text.split(/[^a-z0-9]+/).includes(term) : text.includes(term)
    const best = fields.find((field) => hits(field.text))
    if (!best) return 0
    score += best.weight
  }
  return score
}

function handleTactileMouseMove(event: MouseEvent<HTMLElement>) {
  const rect = event.currentTarget.getBoundingClientRect()
  event.currentTarget.style.setProperty('--mouse-x', `${event.clientX - rect.left}px`)
  event.currentTarget.style.setProperty('--mouse-y', `${event.clientY - rect.top}px`)
}

/** Whole card is clickable through a stretched link; the pin button sits above it (no button inside a link). */
function ToolCard({
  tool,
  pinned,
  onTogglePin,
  pick,
  compact = false,
}: {
  tool: LocalizedTool
  pinned: boolean
  onTogglePin: (id: string) => void
  pick: Pick
  compact?: boolean
}) {
  const Icon = ICON_MAP[tool.icon]
  return (
    <div
      data-testid={`tool-card-${tool.id}`}
      onMouseMove={handleTactileMouseMove}
      className="tool-card tactile-card group relative h-full rounded-lg transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-[#38BDF8]"
    >
      <div className={`relative flex h-full flex-col gap-2.5 ${compact ? 'p-3.5' : 'p-5'}`}>
        <div className="flex items-start justify-between gap-2">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/[0.13] bg-[#1C202B] text-zinc-100 transition-colors duration-200 group-hover:border-[#38BDF8]/40">
            <Icon className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
          </span>
          <button
            type="button"
            aria-pressed={pinned}
            data-testid={`pin-${tool.id}`}
            aria-label={pinned ? pick(`Lepas ${tool.name} dari Favorit`, `Unpin ${tool.name}`) : pick(`Sematkan ${tool.name} ke Favorit`, `Pin ${tool.name} to Favourites`)}
            title={pinned ? pick('Lepas dari Favorit', 'Unpin') : pick('Sematkan ke Favorit', 'Pin to Favourites')}
            onClick={() => onTogglePin(tool.id)}
            className={`relative z-20 -mt-1.5 -mr-1.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-[#38BDF8] ${
              pinned ? 'text-amber-300' : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Star className={`h-4 w-4 ${pinned ? 'fill-current' : ''}`} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </div>
        <div className="min-w-0 space-y-1">
          <h3 className={`flex items-center gap-1.5 font-semibold tracking-tight text-zinc-50 ${compact ? 'text-sm' : 'text-base sm:text-[17px]'}`}>
            <Link
              to={tool.route}
              className="min-w-0 after:absolute after:inset-0 after:z-10 after:rounded-lg after:content-[''] focus-visible:outline-none"
            >
              {compact ? tool.shortName : tool.name}
            </Link>
            {!compact && (
              <ArrowRight className="h-4 w-4 shrink-0 text-zinc-500 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
            )}
          </h3>
          <p className={`line-clamp-2 text-zinc-400 ${compact ? 'text-xs leading-snug' : 'text-[13px] leading-relaxed'}`}>{tool.tagline}</p>
        </div>
        {!compact && (
          <div className="mt-auto flex flex-wrap gap-1.5 pt-0.5">
            <span className="rounded border border-white/[0.10] bg-[#0D0F14] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">{tool.categoryLabel}</span>
            {tool.highlights.slice(0, 2).map((tag) => (
              <span key={tag} className="rounded border border-white/[0.10] bg-[#0D0F14] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function ShortcutChip({ tool, testId }: { tool: LocalizedTool; testId: string }) {
  const Icon = ICON_MAP[tool.icon]
  return (
    <Link
      to={tool.route}
      data-testid={testId}
      className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-md border border-white/[0.10] bg-[#111216] px-3 text-xs font-medium text-zinc-100 transition-colors hover:border-white/[0.22] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] sm:min-h-[36px]"
    >
      <Icon className="h-3.5 w-3.5 shrink-0 text-zinc-400" strokeWidth={1.6} aria-hidden="true" />
      {tool.shortName}
    </Link>
  )
}

const FAQ_ITEMS: ReadonlyArray<{
  q: readonly [string, string]
  a: readonly [string, string]
  link?: { to: string; label: readonly [string, string] }
}> = [
  {
    q: ['Apakah file saya di-upload ke server?', 'Are my files uploaded to a server?'],
    a: [
      'Tidak. PDF, foto, video, sampai AI-nya diproses di browser perangkatmu sendiri, dan JunTools tidak punya server penyimpan file. Internet hanya dipakai untuk memuat halaman, font, dan model AI dari situs JunTools sendiri, serta tool JunNet (speedtest & DNS) setelah kamu setuju. Tidak ada layanan pihak ketiga lain, dan isi filemu tidak pernah ikut terkirim.',
      'No. PDFs, photos, videos and even the AI run inside your own browser, and JunTools has no file-storage server. The internet is only used to load the page, fonts and AI models from the JunTools site itself, plus the JunNet tools (speedtest & DNS) after you agree. There are no other third-party services, and your file contents are never sent.',
    ],
  },
  {
    q: ['Kenapa bisa dipakai offline?', 'Why does it work offline?'],
    a: [
      'JunTools adalah web app (PWA). Setelah dibuka sekali, tampilan dan tool-nya tersimpan di browser. Mesin berat seperti model AI & kompresor video diunduh saat pertama dipakai, lalu disimpan di perangkat.',
      'JunTools is a web app (PWA). After one visit, the interface and tools are stored in your browser. Heavy engines like AI models and the video encoder download on first use, then stay on your device.',
    ],
  },
  {
    q: ['Aman untuk KTP & dokumen pribadi?', 'Is it safe for IDs and private documents?'],
    a: [
      'File tidak pernah keluar dari perangkatmu, jadi jauh lebih aman daripada situs upload. Tetap biasakan memberi watermark "HANYA UNTUK VERIFIKASI" sebelum mengirim foto KTP ke siapa pun.',
      'Files never leave your device, which is far safer than upload sites. Still, stamp ID photos "FOR VERIFICATION ONLY" before sending them to anyone.',
    ],
    link: { to: '/watermark-doc', label: ['Buka Watermark KTP', 'Open ID Watermark'] },
  },
  {
    q: ['Benar-benar gratis? Ada watermark atau batas?', 'Really free? Any watermark or limits?'],
    a: [
      'Gratis, tanpa daftar, tanpa iklan, dan hasilnya tanpa watermark JunTools. Batasnya hanya kemampuan perangkatmu (RAM & prosesor) saat memproses file yang sangat besar.',
      'Free, no sign-up, no ads, and no JunTools watermark on your results. The only limit is your device (RAM & CPU) with very large files.',
    ],
  },
]

export function LandingPage() {
  const { locale, pick } = useT()
  const [selectedSuite, setSelectedSuite] = useState<SuiteFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [useCase, setUseCase] = useState<UseCaseId | null>(null)
  const [pinned, setPinned] = useState<string[]>(() => readPinnedTools().filter((id) => ACTIVE_TOOL_IDS.has(id)))
  const [recent, setRecent] = useState<string[]>(() => readRecentTools().filter((id) => ACTIVE_TOOL_IDS.has(id)))
  const [pinNotice, setPinNotice] = useState<string | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    document.title = pick(
      'JunTools v3.0 — Urus PDF, Foto, KTP & Video di HP (Gratis, Tanpa Upload)',
      'JunTools v3.0 — PDFs, Photos, IDs & Videos on Your Phone (Free, No Uploads)',
    )
  }, [pick])

  // Keep Favourites / Recent in sync with other open tabs
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === PINNED_TOOLS_STORAGE_KEY) setPinned(readPinnedTools().filter((id) => ACTIVE_TOOL_IDS.has(id)))
      if (event.key === RECENT_TOOLS_STORAGE_KEY) setRecent(readRecentTools().filter((id) => ACTIVE_TOOL_IDS.has(id)))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    if (!pinNotice) return
    const timer = setTimeout(() => setPinNotice(null), 3500)
    return () => clearTimeout(timer)
  }, [pinNotice])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const target = event.target as HTMLElement | null
        const tag = target?.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return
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

  const localizedById = useMemo(() => {
    const map = new Map<string, LocalizedTool>()
    for (const tool of TOOL_REGISTRY) {
      if (ACTIVE_TOOL_IDS.has(tool.id)) map.set(tool.id, getLocalizedTool(tool, locale))
    }
    return map
  }, [locale])

  const toolsFor = (ids: readonly string[]): LocalizedTool[] =>
    ids.flatMap((id) => {
      const tool = localizedById.get(id)
      return tool ? [tool] : []
    })

  const togglePin = (id: string) => {
    setPinNotice(null)
    if (pinned.includes(id)) {
      const next = pinned.filter((x) => x !== id)
      setPinned(next)
      writePinnedTools(next)
      return
    }
    if (pinned.length >= MAX_PINNED_TOOLS) {
      setPinNotice(pick(`Favorit maksimal ${MAX_PINNED_TOOLS}. Lepas salah satu dulu ya.`, `Up to ${MAX_PINNED_TOOLS} favourites. Unpin one first.`))
      return
    }
    const next = [...pinned, id]
    setPinned(next)
    writePinnedTools(next)
  }

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const searchResults = useMemo(() => {
    if (!normalizedQuery) return []
    const words = normalizedQuery.split(/\s+/)
    const meaningful = words.filter((word) => !SEARCH_STOP_WORDS.has(word))
    const terms = meaningful.length > 0 ? meaningful : words
    return [...localizedById.values()]
      .map((tool) => ({ tool, score: scoreTool(tool, terms) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.tool)
  }, [localizedById, normalizedQuery])

  const useCaseLabels: Record<UseCaseId, string> = {
    job: pick('Lamaran Kerja', 'Job Application'),
    chat: pick('Kirim WA', 'Send on WhatsApp'),
    print: pick('Cetak KTP / Pas Foto', 'Print ID / Photos'),
    enhance: pick('Perjelas Foto', 'Sharpen Photos'),
  }
  const activeUseCase = USE_CASES.find((u) => u.id === useCase)
  const pinnedTools = toolsFor(pinned)
  const recentTools = toolsFor(recent.filter((id) => !pinned.includes(id)))
  const activeCount = ACTIVE_TOOL_IDS.size

  const suiteTabs: ReadonlyArray<{ id: SuiteFilter; label: string }> = [
    { id: 'all', label: pick('Semua', 'All') },
    { id: 'junfiles', label: 'JunFiles' },
    { id: 'junpicts', label: 'JunPicts / JunVids' },
    { id: 'junsr', label: 'JunSR' },
    { id: 'junnet', label: 'JunNet' },
  ]
  const visibleSuites = (selectedSuite === 'all' ? TOOL_SUITES : TOOL_SUITES.filter((s) => s.id === selectedSuite)).map((rawSuite) => ({
    suite: getLocalizedSuite(rawSuite, locale),
    tools: toolsFor(getToolsBySuite(rawSuite.id).map((t) => t.id)),
  }))

  const cardGrid = (tools: LocalizedTool[], compact: boolean, testId: string) => (
    <div data-testid={testId} className={compact ? 'grid grid-cols-2 gap-2.5 md:grid-cols-3' : 'grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3'}>
      {tools.map((tool) => (
        <ToolCard key={tool.id} tool={tool} compact={compact} pinned={pinned.includes(tool.id)} onTogglePin={togglePin} pick={pick} />
      ))}
    </div>
  )

  return (
    <div className="space-y-10">
      <section aria-labelledby="hero-title" className="animate-enter-up space-y-5">
        <div className="max-w-2xl space-y-2">
          <h1 id="hero-title" className="text-[26px] leading-tight font-semibold tracking-[-0.02em] text-balance text-zinc-50 sm:text-4xl">
            {pick('Urus PDF, foto, KTP & video langsung di HP.', 'Handle PDFs, photos, IDs & videos right on your phone.')}
          </h1>
          <p className="text-sm leading-relaxed text-zinc-400 sm:text-base">
            {pick(
              'Gratis, tanpa daftar, tanpa upload — filemu diproses di perangkatmu sendiri.',
              'Free, no sign-up, no uploads — your files are processed on your own device.',
            )}
          </p>
        </div>

        <div className="space-y-3">
          <div className="relative max-w-2xl">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500" strokeWidth={1.6} aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="search"
              id="catalog-search-input"
              data-testid="catalog-search-input"
              aria-label={pick('Cari tool', 'Search tools')}
              placeholder={pick('Cari: kompres pdf, pas foto, ttd…', 'Search: compress pdf, id photo, sign…')}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setUseCase(null)
              }}
              className="min-h-[48px] w-full rounded-lg border border-white/[0.12] bg-[#111216] pr-12 pl-10 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#38BDF8] focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label={pick('Hapus pencarian', 'Clear search')}
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 right-1 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-zinc-500 hover:text-zinc-200"
              >
                <X className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
              </button>
            ) : (
              <kbd aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border border-white/[0.10] bg-[#17191F] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 sm:inline-flex">
                /
              </kbd>
            )}
          </div>

          <div role="group" aria-label={pick('Pilih kebutuhan', 'Pick a task')} className="flex flex-wrap gap-1.5">
            {USE_CASES.map(({ id, icon: Icon }) => {
              const active = useCase === id
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  data-testid={`usecase-${id}`}
                  onClick={() => {
                    setUseCase(active ? null : id)
                    setSearchQuery('')
                  }}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors sm:min-h-[34px] ${
                    active ? 'border-[#38BDF8] bg-[#38BDF8]/10 text-[#38BDF8]' : 'border-white/[0.12] bg-[#111216] text-zinc-200 hover:border-white/[0.24]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                  {useCaseLabels[id]}
                </button>
              )
            })}
          </div>
        </div>

        {(pinnedTools.length > 0 || recentTools.length > 0) && !normalizedQuery && !activeUseCase && (
          <div data-testid="quick-access" className="space-y-1.5">
            {pinnedTools.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="inline-flex w-[84px] shrink-0 items-center gap-1.5 text-[11px] font-medium text-zinc-400">
                  <Star className="h-3.5 w-3.5 fill-current text-amber-300" strokeWidth={1.6} aria-hidden="true" />
                  {pick('Favorit', 'Pinned')}
                </span>
                <div className="no-scrollbar -my-1 flex min-w-0 gap-1.5 overflow-x-auto py-1">
                  {pinnedTools.map((tool) => <ShortcutChip key={tool.id} tool={tool} testId={`pinned-${tool.id}`} />)}
                </div>
              </div>
            )}
            {recentTools.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="inline-flex w-[84px] shrink-0 items-center gap-1.5 text-[11px] font-medium text-zinc-400">
                  <History className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                  {pick('Terakhir', 'Recent')}
                </span>
                <div className="no-scrollbar -my-1 flex min-w-0 gap-1.5 overflow-x-auto py-1">
                  {recentTools.map((tool) => <ShortcutChip key={tool.id} tool={tool} testId={`recent-${tool.id}`} />)}
                  <button
                    type="button"
                    onClick={() => {
                      clearRecentTools()
                      setRecent([])
                    }}
                    className="inline-flex min-h-[44px] shrink-0 items-center px-2 text-[11px] text-zinc-500 underline-offset-2 hover:text-zinc-300 hover:underline sm:min-h-[36px]"
                  >
                    {pick('Hapus riwayat', 'Clear history')}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {normalizedQuery ? (
          <div className="space-y-3" aria-live="polite">
            <p className="text-xs text-zinc-400">
              {searchResults.length > 0
                ? pick(`${searchResults.length} tool cocok`, `${searchResults.length} matching tools`)
                : pick(`Belum ada tool untuk “${searchQuery.trim()}”. Coba kata lain: pdf, foto, ktp, video.`, `No tools for “${searchQuery.trim()}”. Try: pdf, photo, id, video.`)}
            </p>
            {searchResults.length > 0 && cardGrid(searchResults, true, 'search-results')}
          </div>
        ) : activeUseCase ? (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-zinc-100">{pick(`Untuk ${useCaseLabels[activeUseCase.id]}`, `For ${useCaseLabels[activeUseCase.id]}`)}</h2>
            {cardGrid(toolsFor(activeUseCase.tools), true, 'usecase-results')}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-sm font-semibold text-zinc-100">{pick('Paling sering dipakai', 'Most used')}</h2>
              <a href="#semua-tool" className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[#38BDF8] hover:underline sm:min-h-0">
                {pick(`Semua ${activeCount} tool`, `All ${activeCount} tools`)}
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
              </a>
            </div>
            {cardGrid(toolsFor(POPULAR_TOOL_IDS), true, 'popular-tools')}
          </div>
        )}
        <PrivacyBadge />
      </section>

      {!normalizedQuery && (
        <section id="semua-tool" aria-labelledby="catalog-title" className="scroll-mt-20 space-y-6">
          <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-3.5 sm:flex-row sm:items-center sm:justify-between">
            <h2 id="catalog-title" className="text-lg font-semibold tracking-tight text-zinc-50">{pick('Semua tool', 'All tools')}</h2>
            <div className="no-scrollbar -mx-1 overflow-x-auto px-1">
              <div role="tablist" aria-label={pick('Filter kelompok tool', 'Filter tool groups')} className="inline-flex min-w-max items-center rounded-md border border-white/[0.10] bg-[#111216] p-0.5">
                {suiteTabs.map((tab) => {
                  const active = selectedSuite === tab.id
                  const count = tab.id === 'all' ? activeCount : getToolsBySuite(tab.id).length
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      data-testid={`suite-tab-${tab.id}`}
                      aria-selected={active}
                      onClick={() => setSelectedSuite(tab.id)}
                      className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded px-3.5 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-[32px] sm:px-3 ${
                        active ? 'bg-[#17191F] text-zinc-50 ring-1 ring-white/[0.12]' : 'text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className={`font-mono text-[10px] ${active ? 'text-[#38BDF8]' : 'text-zinc-600'}`}>{count}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <div data-testid="tool-catalog-grid" className="space-y-9">
            {visibleSuites.map(({ suite, tools }) => (
              <div key={suite.id} data-testid={`suite-section-${suite.id}`} className="space-y-3.5">
                <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-end sm:gap-6">
                  <div>
                    <div className="flex flex-wrap items-baseline gap-2">
                      <h3 className="text-base font-semibold tracking-tight text-zinc-100">{suite.name}</h3>
                      <span className="text-xs text-[#38BDF8]">{suite.tagline}</span>
                    </div>
                    <p className="mt-0.5 max-w-3xl text-xs leading-relaxed text-zinc-400">{suite.description}</p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-zinc-500 sm:text-right">
                    {tools.length} tools · {suite.privacyNote}
                  </span>
                </div>
                {cardGrid(tools, false, `suite-grid-${suite.id}`)}
              </div>
            ))}
          </div>
        </section>
      )}

      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex justify-center">
        {pinNotice && (
          <p data-testid="pin-notice" className="surface-elevated animate-enter-up rounded-lg px-4 py-3 text-xs font-medium text-amber-300 shadow-lg">
            {pinNotice}
          </p>
        )}
      </div>

      <section aria-labelledby="faq-title" className="space-y-3">
        <h2 id="faq-title" className="text-lg font-semibold tracking-tight text-zinc-50">{pick('Soal privasi, singkatnya', 'Privacy, in short')}</h2>
        <div className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.08] bg-[#111216]">
          {FAQ_ITEMS.map((item) => (
            <details key={item.q[0]} className="group" data-testid="privacy-faq-item">
              <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-zinc-100 [&::-webkit-details-marker]:hidden">
                {pick(item.q[0], item.q[1])}
                <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-200 group-open:rotate-180" strokeWidth={1.6} aria-hidden="true" />
              </summary>
              <div className="space-y-2 px-4 pb-4 text-[13px] leading-relaxed text-zinc-400">
                <p>{pick(item.a[0], item.a[1])}</p>
                {item.link && (
                  <Link to={item.link.to} className="inline-flex min-h-[44px] items-center gap-1 font-medium text-[#38BDF8] hover:underline sm:min-h-0">
                    {pick(item.link.label[0], item.link.label[1])}
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                  </Link>
                )}
              </div>
            </details>
          ))}
        </div>
      </section>
    </div>
  )
}
