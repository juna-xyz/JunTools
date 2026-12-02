import {
  ArrowRight,
  Cpu,
  FileImage,
  Files,
  Images,
  Minimize2,
  RefreshCw,
  Scissors,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useEffect, useState, type ComponentType } from 'react'
import { Link } from 'react-router'
import { PrivacyBadge } from '../components/layout/PrivacyBadge'
import { GlassCard } from '../components/ui/GlassCard'
import {
  TOOL_REGISTRY,
  type ToolCategory,
  type ToolIconId,
  type ToolRegistryEntry,
} from '../core/registry'

const ICON_MAP: Record<ToolIconId, ComponentType<{ className?: string }>> = {
  'file-image': FileImage,
  files: Files,
  scissors: Scissors,
  minimize: Minimize2,
  images: Images,
  'refresh-cw': RefreshCw,
}

type CategoryFilter = 'Semua' | ToolCategory
const CATEGORY_FILTERS: readonly CategoryFilter[] = ['Semua', 'PDF', 'Gambar']

function ToolCard({ tool }: { tool: ToolRegistryEntry }) {
  const Icon = ICON_MAP[tool.icon]
  const isActive = tool.status === 'active'

  const cardBody = (
    <div className="flex h-full flex-col justify-between gap-5 p-5">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
              isActive
                ? 'border-[#38BDF8]/35 bg-[#38BDF8]/12 text-[#38BDF8]'
                : 'border-slate-800 bg-slate-900/90 text-slate-400'
            }`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>

          <div className="flex items-center gap-1.5 font-mono text-[11px]">
            <span className="rounded-md border border-slate-800 bg-slate-900/80 px-2 py-0.5 text-slate-400">
              {tool.category}
            </span>
            {isActive ? (
              <span className="rounded-md border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 font-semibold text-emerald-300">
                Aktif
              </span>
            ) : (
              <span className="rounded-md border border-slate-800 bg-slate-900/60 px-2 py-0.5 text-slate-500">
                {tool.phase} · Segera
              </span>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <h3
            className={`text-base font-bold tracking-tight ${
              isActive
                ? 'text-slate-50 transition-colors group-hover:text-[#38BDF8]'
                : 'text-slate-300'
            }`}
          >
            {tool.name}
          </h3>
          <p className="text-sm leading-relaxed text-slate-400">{tool.tagline}</p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {tool.highlights.map((highlight) => (
            <span
              key={highlight}
              className="rounded-md bg-slate-900/90 px-2 py-1 font-mono text-[11px] text-slate-400"
            >
              {highlight}
            </span>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-slate-800/80 pt-3.5 text-xs font-semibold">
          {isActive ? (
            <>
              <span className="text-[#38BDF8]">Buka Utilitas</span>
              <ArrowRight
                className="h-4 w-4 text-[#38BDF8] transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </>
          ) : (
            <span className="text-slate-500">Dalam pengembangan ({tool.phase})</span>
          )}
        </div>
      </div>
    </div>
  )

  if (isActive) {
    return (
      <Link
        to={tool.route}
        id={`tool-card-${tool.id}`}
        data-testid={`tool-card-${tool.id}`}
        className="glass-panel group block h-full rounded-2xl transition-all duration-200 hover:-translate-y-0.5 hover:border-[#38BDF8]/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
      >
        {cardBody}
      </Link>
    )
  }

  return (
    <div
      data-testid={`tool-card-${tool.id}`}
      aria-disabled="true"
      className="slate-card h-full rounded-2xl opacity-75"
    >
      {cardBody}
    </div>
  )
}

export function LandingPage() {
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('Semua')

  useEffect(() => {
    document.title = 'JunTools — Utilitas Web 100% Lokal & Cepat'
  }, [])

  const filteredTools =
    selectedCategory === 'Semua'
      ? TOOL_REGISTRY
      : TOOL_REGISTRY.filter((tool) => tool.category === selectedCategory)

  const activeCount = TOOL_REGISTRY.filter((tool) => tool.status === 'active').length
  const upcomingCount = TOOL_REGISTRY.length - activeCount

  return (
    <div className="space-y-12 pb-6">
      {/* Hero Section */}
      <section className="pt-4 sm:pt-8">
        <div className="max-w-3xl space-y-5">
          <h1 className="text-3xl leading-[1.15] font-extrabold tracking-tight text-slate-50 sm:text-5xl">
            Utilitas file cepat yang berjalan 100% di browser Anda.
          </h1>

          <p className="max-w-2xl text-base leading-relaxed text-slate-400 sm:text-lg">
            Dirancang untuk mahasiswa dan pekerja teknis yang butuh konversi dokumen instan tanpa
            iklan, tanpa batas jumlah file, dan tanpa mengunggah data pribadi ke server pihak ketiga.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/jpg-to-pdf"
              id="hero-cta-jpg-to-pdf"
              className="inline-flex items-center gap-2 rounded-xl bg-[#38BDF8] px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-sky-500/15 transition-colors hover:bg-sky-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
            >
              <span>Mulai JPG/PNG to PDF</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <PrivacyBadge />
          </div>
        </div>
      </section>

      {/* Tool Registry Catalog */}
      <section aria-labelledby="catalog-heading" className="space-y-5">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-800/80 pb-4 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <h2 id="catalog-heading" className="text-xl font-bold tracking-tight text-slate-100">
              Katalog Utilitas
            </h2>
            <p className="font-mono text-xs text-slate-400">
              {activeCount} aktif siap pakai · {upcomingCount} rencana Fase 1–2
            </p>
          </div>

          <div role="tablist" aria-label="Filter kategori tool" className="flex items-center gap-1.5">
            {CATEGORY_FILTERS.map((category) => {
              const active = selectedCategory === category
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(category)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#38BDF8]/15 text-[#38BDF8] ring-1 ring-[#38BDF8]/35'
                      : 'bg-slate-900/70 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {category}
                </button>
              )
            })}
          </div>
        </div>

        <div
          data-testid="tool-catalog-grid"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {filteredTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      </section>

      {/* Engineering & Privacy Pillars */}
      <section aria-labelledby="principles-heading">
        <GlassCard variant="glass" className="p-6 sm:p-7">
          <h2 id="principles-heading" className="sr-only">
            Prinsip Arsitektur JunTools
          </h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <span>Privasi Mutlak</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Tidak ada backend penyimpanan. File Anda hanya dibaca di memori perangkat lalu
                dibersihkan otomatis saat dihapus atau tab ditutup.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                <Cpu className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
                <span>Pipeline Web Worker 60fps</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Pemrosesan gambar via{' '}
                <code className="font-mono text-slate-300">OffscreenCanvas</code> dan pembuatan PDF
                berjalan sekuensial di background thread tanpa membuat browser macet.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                <Sparkles className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
                <span>Tanpa Iklan &amp; Paywall</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Tidak ada batasan jumlah gambar, watermark, atau akun wajib. Dibangun terbuka
                sebagai bagian dari ekosistem{' '}
                <span className="font-mono text-slate-300">junspace.dev</span>.
              </p>
            </div>
          </div>
        </GlassCard>
      </section>
    </div>
  )
}
