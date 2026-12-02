import {
  ArrowRight,
  FileImage,
  Files,
  Images,
  Minimize2,
  RefreshCw,
  Scissors,
} from 'lucide-react'
import { useEffect, useState, type ComponentType, type MouseEvent } from 'react'
import { Link } from 'react-router'
import { PrivacyBadge } from '../components/layout/PrivacyBadge'
import {
  TOOL_REGISTRY,
  type ToolCategory,
  type ToolIconId,
  type ToolRegistryEntry,
} from '../core/registry'

const ICON_MAP: Record<ToolIconId, ComponentType<{ className?: string; strokeWidth?: number }>> = {
  'file-image': FileImage,
  files: Files,
  scissors: Scissors,
  minimize: Minimize2,
  images: Images,
  'refresh-cw': RefreshCw,
}

type CategoryFilter = 'Semua' | ToolCategory
const CATEGORY_FILTERS: readonly CategoryFilter[] = ['Semua', 'PDF', 'Gambar']

function handleTactileMouseMove(event: MouseEvent<HTMLAnchorElement>) {
  const rect = event.currentTarget.getBoundingClientRect()
  const x = event.clientX - rect.left
  const y = event.clientY - rect.top
  event.currentTarget.style.setProperty('--mouse-x', `${x}px`)
  event.currentTarget.style.setProperty('--mouse-y', `${y}px`)
}

function ToolCard({ tool, index }: { tool: ToolRegistryEntry; index: number }) {
  const Icon = ICON_MAP[tool.icon]
  const isActive = tool.status === 'active'
  const delayMs = Math.min(index * 45, 240)

  const content = (
    <div className="relative z-10 flex h-full flex-col justify-between gap-4 p-4">
      <div className="flex items-start justify-between gap-3">
        <Icon
          className={`h-5 w-5 shrink-0 transition-colors duration-200 ${
            isActive ? 'text-[#D4D4D8] group-hover:text-[#F4F4F5]' : 'text-[#71717A]'
          }`}
          strokeWidth={1.5}
          aria-hidden="true"
        />

        <div className="flex items-center gap-1.5 font-mono text-[11px]">
          {isActive ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.10] bg-[#17191F] px-2 py-0.5 text-[#F4F4F5]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]" aria-hidden="true" />
              Active
            </span>
          ) : (
            <span className="rounded-md border border-white/[0.06] px-2 py-0.5 text-[#71717A]">
              Soon
            </span>
          )}
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h2
            className={`text-sm font-medium tracking-tight ${
              isActive ? 'text-[#F4F4F5]' : 'text-[#A1A1AA]'
            }`}
          >
            {tool.name}
          </h2>
          {isActive && (
            <ArrowRight
              className="h-4 w-4 shrink-0 text-[#71717A] transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-[#F4F4F5]"
              strokeWidth={1.5}
              aria-hidden="true"
            />
          )}
        </div>
        <p className="line-clamp-2 text-xs leading-relaxed text-[#A1A1AA]">{tool.tagline}</p>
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
        className="tactile-card animate-enter-up group block h-full rounded-lg border border-white/[0.08] bg-[#111216] transition-all duration-200 hover:-translate-y-0.5 hover:border-white/[0.18] hover:bg-[#14161C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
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
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('Semua')

  useEffect(() => {
    document.title = 'JunTools — Utilitas File 100% Lokal di Browser'
  }, [])

  const filteredTools =
    selectedCategory === 'Semua'
      ? TOOL_REGISTRY
      : TOOL_REGISTRY.filter((tool) => tool.category === selectedCategory)

  const activeCount = TOOL_REGISTRY.filter((tool) => tool.status === 'active').length
  const upcomingCount = TOOL_REGISTRY.length - activeCount

  return (
    <div className="space-y-8">
      {/* Compact Header — Catalog sits immediately above the fold */}
      <section className="animate-enter-up space-y-2.5">
        <h1 className="text-2xl font-semibold tracking-tight text-[#F4F4F5] sm:text-3xl">
          Utilitas file lokal di browser.
        </h1>
        <p className="max-w-2xl text-sm text-[#A1A1AA]">
          Konversi, kompres, gabungkan, dan pisahkan dokumen langsung di perangkat Anda tanpa iklan,
          tanpa batas file, dan tanpa unggah ke server.
        </p>
        <div className="pt-0.5">
          <PrivacyBadge />
        </div>
      </section>

      {/* Tool Catalog */}
      <section aria-label="Katalog Utilitas" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
          <div
            role="tablist"
            aria-label="Filter kategori tool"
            className="inline-flex items-center rounded-md border border-white/[0.08] bg-[#111216] p-0.5"
          >
            {CATEGORY_FILTERS.map((category) => {
              const active = selectedCategory === category
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(category)}
                  className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#17191F] text-[#F4F4F5]'
                      : 'text-[#71717A] hover:text-[#A1A1AA]'
                  }`}
                >
                  {category}
                </button>
              )
            })}
          </div>

          <p className="font-mono text-xs text-[#71717A]">
            {activeCount} active · {upcomingCount} soon
          </p>
        </div>

        <div
          data-testid="tool-catalog-grid"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {filteredTools.map((tool, index) => (
            <ToolCard key={tool.id} tool={tool} index={index} />
          ))}
        </div>
      </section>
    </div>
  )
}
