import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Info,
  Play,
  RefreshCw,
  Square,
  Zap,
} from 'lucide-react'
import {
  type FocusEvent as ReactFocusEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Link } from 'react-router'
import { ToolHeader } from '../../components/layout/ToolHeader'
import { CompletedTimestampBadge } from '../../components/ui/CompletedTimestampBadge'
import { WakeLockNotice } from '../../components/ui/WakeLockNotice'
import { formatBytes } from '../../core/format'
import {
  benchmarkAllResolvers,
  COEP_RESTRICTED_MESSAGE,
  DOH_TIMED_SAMPLES,
  isCoepRestrictedDohResult,
  pickFastestResolver,
  type DohResult,
} from '../../core/net/doh'
import { PUBLIC_RESOLVERS } from '../../core/net/resolvers'
import {
  createEmptySpeedtestResult,
  PING_SAMPLES,
  runSpeedtest,
  SpeedtestError,
  SPEEDTEST_STAGE_BUDGET_MS,
  type SpeedMetricStats,
  type SpeedtestPhase,
  type SpeedtestResult,
  type ThroughputSample,
} from '../../core/net/speedtest'
import { useT } from '../../core/preferences'
import { useWakeLock } from '../../core/useWakeLock'
import {
  ConsentPanel,
  JunNetContextStrip,
  JunNetSubNav,
} from '../junnet/ConsentPanel'
import {
  saveDohMetrics,
  saveSpeedtestMetrics,
  useJunNetConsent,
  useJunNetMetrics,
} from '../junnet/consent-store'

function formatMetric(value: number | null | undefined, digits: number = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return value.toFixed(digits)
}

function ThroughputChart({
  samples,
  phase,
  downloadAvg,
  uploadAvg,
}: {
  samples: readonly ThroughputSample[]
  phase: SpeedtestPhase
  downloadAvg: number | null
  uploadAvg: number | null
}) {
  const { pick } = useT()
  const width = 640
  const height = 180
  const padLeft = 36
  const padRight = 12
  const padY = 16
  const innerW = width - padLeft - padRight
  const innerH = height - padY * 2

  const dlSamples = samples.filter((s) => s.phase === 'download')
  const ulSamples = samples.filter((s) => s.phase === 'upload')
  const allMb = samples.map((s) => s.mbps)
  const rawMax = allMb.length ? Math.max(...allMb) : 10
  const yMax = Math.max(10, Math.ceil(rawMax * 1.15))

  const toCoords = (pts: readonly ThroughputSample[]): Array<{ x: number; y: number }> => {
    if (!pts.length) return []
    if (pts.length === 1) {
      const y = padY + innerH - Math.min(1, pts[0].mbps / yMax) * innerH
      return [
        { x: padLeft, y },
        { x: padLeft + innerW, y },
      ]
    }
    const maxT = Math.max(pts[pts.length - 1].t, 1)
    return pts.map((pt) => ({
      x: padLeft + (pt.t / maxT) * innerW,
      y: padY + innerH - Math.min(1, pt.mbps / yMax) * innerH,
    }))
  }

  const buildLinePath = (coords: ReadonlyArray<{ x: number; y: number }>): string => {
    if (!coords.length) return ''
    return coords
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ')
  }

  const buildAreaPath = (coords: ReadonlyArray<{ x: number; y: number }>): string => {
    if (coords.length < 2) return ''
    const baseY = (padY + innerH).toFixed(1)
    const first = coords[0]
    const last = coords[coords.length - 1]
    return `${buildLinePath(coords)} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`
  }

  const dlCoords = toCoords(dlSamples)
  const ulCoords = toCoords(ulSamples)
  const dlPath = buildLinePath(dlCoords)
  const ulPath = buildLinePath(ulCoords)
  const dlArea = buildAreaPath(dlCoords)
  const ulArea = buildAreaPath(ulCoords)
  const latest = samples.length ? samples[samples.length - 1] : null

  const dlAvgY =
    downloadAvg !== null && Number.isFinite(downloadAvg)
      ? padY + innerH - Math.min(1, downloadAvg / yMax) * innerH
      : null
  const ulAvgY =
    uploadAvg !== null && Number.isFinite(uploadAvg)
      ? padY + innerH - Math.min(1, uploadAvg / yMax) * innerH
      : null

  return (
    <div
      data-testid="speedtest-graph"
      className="surface-panel rounded-lg p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="font-medium text-[#F4F4F5]">
            {pick('Grafik Throughput Real-Time', 'Real-Time Throughput Graph')}
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#A1A1AA]">
            <span className="h-2 w-2 rounded-full bg-[#38BDF8]" aria-hidden="true" />
            Download
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#A1A1AA]">
            <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
            Upload
          </span>
        </div>

        <span className="font-mono text-[11px] tabular-nums text-[#71717A]">
          {latest
            ? pick(
                `${latest.phase === 'download' ? 'DL' : 'UL'} terkini: ${latest.mbps.toFixed(1)} Mbps · skala 0–${yMax} Mbps`,
                `Latest ${latest.phase === 'download' ? 'DL' : 'UL'}: ${latest.mbps.toFixed(1)} Mbps · 0–${yMax} Mbps`,
              )
            : phase === 'latency'
              ? pick(
                  `Mengukur latensi & jitter (${PING_SAMPLES} sampel)…`,
                  `Measuring latency & jitter (${PING_SAMPLES} samples)…`,
                )
              : pick(
                  `Jendela sampling ${Math.round(SPEEDTEST_STAGE_BUDGET_MS / 1000)} dtk/fase`,
                  `${Math.round(SPEEDTEST_STAGE_BUDGET_MS / 1000)}s sampling window/phase`,
                )}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={pick(
          'Grafik throughput download dan upload dalam Mbps',
          'Download and upload throughput chart in Mbps',
        )}
        className="h-44 w-full overflow-visible"
      >
        {[0, 0.5, 1].map((ratio) => {
          const y = padY + innerH * ratio
          const tickVal = Math.round(yMax * (1 - ratio))
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="1"
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                fill="#71717A"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {tickVal}
              </text>
            </g>
          )
        })}

        {[0.25, 0.75].map((ratio) => {
          const y = padY + innerH * ratio
          return (
            <line
              key={ratio}
              x1={padLeft}
              x2={width - padRight}
              y1={y}
              y2={y}
              stroke="rgba(255,255,255,0.035)"
              strokeWidth="1"
            />
          )
        })}

        {dlAvgY !== null && (
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={dlAvgY}
            y2={dlAvgY}
            stroke="rgba(56,189,248,0.45)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
        )}

        {ulAvgY !== null && (
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={ulAvgY}
            y2={ulAvgY}
            stroke="rgba(52,211,153,0.45)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
        )}

        {dlArea && <path d={dlArea} fill="rgba(56,189,248,0.08)" />}
        {ulArea && <path d={ulArea} fill="rgba(52,211,153,0.08)" />}

        {dlPath && (
          <path
            d={dlPath}
            fill="none"
            stroke="#38BDF8"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            data-testid="speedtest-graph-download-path"
          />
        )}

        {ulPath && (
          <path
            d={ulPath}
            fill="none"
            stroke="#34D399"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            data-testid="speedtest-graph-upload-path"
          />
        )}
      </svg>
    </div>
  )
}

function SpeedTelemetryCard({
  direction,
  stats,
  fallbackAvg,
  durationMs,
  isMeasuring,
}: {
  direction: 'download' | 'upload'
  stats: SpeedMetricStats | null
  fallbackAvg: number | null
  durationMs: number
  isMeasuring: boolean
}) {
  const { pick } = useT()
  const isDownload = direction === 'download'
  const averageValue = stats ? stats.averageMbps : fallbackAvg
  const maxValue = stats ? stats.maxMbps : null
  const minValue = stats ? stats.minMbps : null
  const sampleLabel =
    stats && stats.sampleCount > 0
      ? `${stats.sampleCount} ${pick('sampel', 'samples')}${durationMs > 0 ? ` · ${(durationMs / 1000).toFixed(1)} ${pick('dtk', 's')}` : ''}`
      : isMeasuring
        ? pick('Mengumpulkan sampel…', 'Collecting samples…')
        : pick('Menunggu uji', 'Waiting for test')

  return (
    <div
      data-testid={`speed-card-${direction}`}
      className="surface-panel flex flex-col justify-between rounded-lg p-5"
    >
      {/* Top label + sampling badge */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex h-6 w-6 items-center justify-center rounded-md border ${
              isDownload
                ? 'border-[#38BDF8]/25 bg-[#38BDF8]/10 text-[#38BDF8]'
                : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
            }`}
          >
            {isDownload ? (
              <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            )}
          </span>
          <span className="font-mono text-xs font-semibold tracking-wide text-[#F4F4F5] uppercase">
            {isDownload ? 'Download' : 'Upload'}
          </span>
        </div>

        <span className="rounded border border-white/[0.06] bg-[#0A0A0C] px-2 py-0.5 font-mono text-[10px] tabular-nums text-[#71717A]">
          {sampleLabel}
        </span>
      </div>

      {/* Hero Center Metric: Average */}
      <div className="my-5 text-center">
        <p className="font-mono text-[10px] tracking-[0.14em] text-[#71717A] uppercase">
          Average Speed
        </p>
        <p
          data-testid={`metric-${direction}`}
          className="mt-1.5 font-mono text-4xl font-semibold tracking-tight tabular-nums text-[#F4F4F5] sm:text-5xl"
        >
          {formatMetric(averageValue, 2)}
          <span className="ml-1.5 text-sm font-normal text-[#71717A] sm:text-base">Mbps</span>
        </p>
      </div>

      {/* Secondary Row Below: Max & Min */}
      <div className="grid grid-cols-2 divide-x divide-white/[0.06] rounded-md border border-white/[0.06] bg-[#0A0A0C] py-2.5">
        <div className="px-3 text-center">
          <p className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">Max</p>
          <p
            data-testid={`metric-${direction}-max`}
            className="mt-0.5 font-mono text-sm font-medium tabular-nums text-[#E4E4E7] sm:text-base"
          >
            {formatMetric(maxValue, 2)}
            <span className="ml-1 text-[11px] font-normal text-[#71717A]">Mbps</span>
          </p>
        </div>

        <div className="px-3 text-center">
          <p className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">Min</p>
          <p
            data-testid={`metric-${direction}-min`}
            className="mt-0.5 font-mono text-sm font-medium tabular-nums text-[#A1A1AA] sm:text-base"
          >
            {formatMetric(minValue, 2)}
            <span className="ml-1 text-[11px] font-normal text-[#71717A]">Mbps</span>
          </p>
        </div>
      </div>
    </div>
  )
}

function CoepStatusBadge({
  resolverId,
  resolverName,
  explanation,
}: {
  resolverId: string
  resolverName: string
  explanation: string
}) {
  const { locale, pick } = useT()
  const [pinned, setPinned] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const pointerDownInsideRef = useRef(false)
  const popoverId = `doh-coep-popover-${resolverId}`
  const isOpen = pinned || hovered || focused

  useEffect(() => {
    if (!isOpen) return

    const handleDocumentPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node | null)) {
        setPinned(false)
        setHovered(false)
        setFocused(false)
      }
    }

    const handleDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPinned(false)
        setHovered(false)
        setFocused(false)
      }
    }

    document.addEventListener('pointerdown', handleDocumentPointerDown)
    document.addEventListener('keydown', handleDocumentKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handleDocumentPointerDown)
      document.removeEventListener('keydown', handleDocumentKeyDown)
    }
  }, [isOpen])

  const handlePointerEnter = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') {
      setHovered(true)
    }
  }

  const handlePointerLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') {
      setHovered(false)
    }
  }

  const handleButtonPointerDown = () => {
    pointerDownInsideRef.current = true
  }

  const handleButtonPointerCancel = () => {
    pointerDownInsideRef.current = false
  }

  const handleButtonFocus = () => {
    if (!pointerDownInsideRef.current) {
      setFocused(true)
    }
  }

  const handleWrapperBlur = (event: ReactFocusEvent<HTMLDivElement>) => {
    pointerDownInsideRef.current = false
    if (!containerRef.current?.contains(event.relatedTarget as Node | null)) {
      setFocused(false)
      setPinned(false)
    }
  }

  const handleToggleClick = () => {
    pointerDownInsideRef.current = false
    if (pinned) {
      setPinned(false)
      setHovered(false)
      setFocused(false)
    } else {
      setPinned(true)
    }
  }

  const badgeLabel = pick('CORS Terbatas', 'Limited CORS')
  const localizedExplanation =
    locale === 'en' && explanation === COEP_RESTRICTED_MESSAGE
      ? 'This resolver does not include CORS/CORP headers for crossOriginIsolated mode, but remains available in Network Optimizer.'
      : explanation

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center gap-1"
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onBlur={handleWrapperBlur}
    >
      <span
        data-testid={`doh-coep-badge-${resolverId}`}
        className="inline-flex items-center rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap text-amber-300"
      >
        {badgeLabel}
      </span>
      <button
        type="button"
        id={`doh-coep-info-${resolverId}`}
        data-testid={`doh-coep-info-${resolverId}`}
        aria-label={pick(
          `Penjelasan status ${resolverName}: CORS Terbatas`,
          `Details for ${resolverName}: Limited CORS`,
        )}
        aria-expanded={isOpen}
        aria-describedby={isOpen ? popoverId : undefined}
        onPointerDown={handleButtonPointerDown}
        onPointerCancel={handleButtonPointerCancel}
        onFocus={handleButtonFocus}
        onClick={handleToggleClick}
        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]/60 sm:h-7 sm:w-7 ${
          isOpen
            ? 'bg-amber-500/15 text-amber-200'
            : 'text-[#A1A1AA] hover:bg-white/[0.06] hover:text-amber-200'
        }`}
      >
        <Info className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          id={popoverId}
          role="tooltip"
          data-testid={`doh-coep-popover-${resolverId}`}
          className="absolute bottom-full left-0 z-30 w-72 max-w-[calc(100vw-5rem)] pb-2 sm:left-auto sm:right-0"
        >
          <div className="rounded-lg border border-white/[0.12] bg-[#17191F] p-3 text-left shadow-xl shadow-black/60">
            <p className="font-mono text-[10px] font-semibold tracking-wide text-amber-300 uppercase">
              {pick('CORS Terbatas (COEP)', 'Limited CORS (COEP)')}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#E4E4E7]">
              {localizedExplanation}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

function getPhaseLabel(
  phase: SpeedtestPhase,
  pingCount: number,
  pick: (id: string, en: string) => string,
): string {
  switch (phase) {
    case 'latency':
      return pick(
        `Mengukur ping & jitter (${pingCount}/${PING_SAMPLES} sampel)…`,
        `Measuring ping & jitter (${pingCount}/${PING_SAMPLES} samples)…`,
      )
    case 'download':
      return pick(
        `Mengukur download (sampling hingga ${Math.round(SPEEDTEST_STAGE_BUDGET_MS / 1000)} detik)…`,
        `Measuring download (sampling up to ${Math.round(SPEEDTEST_STAGE_BUDGET_MS / 1000)}s)…`,
      )
    case 'upload':
      return pick(
        `Mengukur upload (sampling hingga ${Math.round(SPEEDTEST_STAGE_BUDGET_MS / 1000)} detik)…`,
        `Measuring upload (sampling up to ${Math.round(SPEEDTEST_STAGE_BUDGET_MS / 1000)}s)…`,
      )
    case 'done':
      return pick('Pengujian selesai.', 'Test complete.')
    case 'stopped':
      return pick('Pengujian dihentikan oleh pengguna.', 'Test stopped by user.')
    case 'error':
      return pick('Pengujian gagal.', 'Test failed.')
    default:
      return pick(
        `Siap mengukur ping (${PING_SAMPLES}×), download, dan upload nyata ke Cloudflare Speed.`,
        `Ready to measure real ping (${PING_SAMPLES}×), download, and upload to Cloudflare Speed.`,
      )
  }
}

export default function NetSpeedtestPage() {
  const { locale, pick } = useT()
  const consent = useJunNetConsent()
  const savedMetrics = useJunNetMetrics()

  const [phase, setPhase] = useState<SpeedtestPhase>(() =>
    savedMetrics.speedtest?.finishedAt ? 'done' : 'idle',
  )
  const [result, setResult] = useState<SpeedtestResult>(
    () => savedMetrics.speedtest ?? createEmptySpeedtestResult(),
  )
  const [samples, setSamples] = useState<ThroughputSample[]>([])
  const [pingCount, setPingCount] = useState(0)
  const [speedError, setSpeedError] = useState<string | null>(null)

  const [dohRunning, setDohRunning] = useState(false)
  const [dohResults, setDohResults] = useState<DohResult[]>(() => savedMetrics.dohResults ?? [])
  const [dohCompletedAt, setDohCompletedAt] = useState<number | null>(null)
  const [dohStopped, setDohStopped] = useState(false)

  const speedAbortRef = useRef<AbortController | null>(null)
  const dohAbortRef = useRef<AbortController | null>(null)

  const speedRunning = phase === 'latency' || phase === 'download' || phase === 'upload'
  const wakeLockActive = useWakeLock(speedRunning || dohRunning)

  useEffect(() => {
    document.title =
      locale === 'en'
        ? 'Real Speedtest & DoH Benchmark — JunNet | JunTools'
        : 'Real Speedtest & DoH Benchmark — JunNet | JunTools'
  }, [locale])

  useEffect(() => {
    return () => {
      speedAbortRef.current?.abort()
      dohAbortRef.current?.abort()
    }
  }, [])

  const handleStopSpeedtest = () => {
    speedAbortRef.current?.abort()
    speedAbortRef.current = null
    setPhase('stopped')
  }

  const handleStartSpeedtest = async () => {
    speedAbortRef.current?.abort()
    const controller = new AbortController()
    speedAbortRef.current = controller

    setSpeedError(null)
    setSamples([])
    setPingCount(0)
    setResult(createEmptySpeedtestResult())
    setPhase('latency')

    try {
      const finalResult = await runSpeedtest(controller.signal, {
        onPhase: (nextPhase) => setPhase(nextPhase),
        onLatencySample: (_ms, idx) => setPingCount(idx + 1),
        onThroughput: (sample) => setSamples((prev) => [...prev, sample]),
        onPartial: (partial) => setResult((prev) => ({ ...prev, ...partial })),
      })
      setResult(finalResult)
      saveSpeedtestMetrics(finalResult)
    } catch (error) {
      if (error instanceof SpeedtestError && error.kind === 'aborted') {
        setPhase('stopped')
      } else {
        setPhase('error')
        setSpeedError(
          error instanceof Error
            ? error.message
            : pick(
                'Terjadi kesalahan saat menghubungi server pengujian.',
                'An error occurred while contacting the test server.',
              ),
        )
      }
    } finally {
      if (speedAbortRef.current === controller) {
        speedAbortRef.current = null
      }
    }
  }

  const handleStopDoh = () => {
    dohAbortRef.current?.abort()
    dohAbortRef.current = null
    setDohRunning(false)
    setDohStopped(true)
  }

  const handleStartDoh = async () => {
    dohAbortRef.current?.abort()
    const controller = new AbortController()
    dohAbortRef.current = controller

    setDohRunning(true)
    setDohStopped(false)
    setDohResults([])
    setDohCompletedAt(null)

    try {
      const completed = await benchmarkAllResolvers(
        (entry) => {
          setDohResults((prev) => [...prev, entry])
        },
        controller.signal,
      )
      if (!controller.signal.aborted && completed.length > 0) {
        saveDohMetrics(completed)
        setDohCompletedAt(Date.now())
      }
    } finally {
      setDohRunning(false)
      if (dohAbortRef.current === controller) {
        dohAbortRef.current = null
      }
    }
  }

  const fastestDoh = pickFastestResolver(dohResults)

  return (
    <div className="space-y-6">
      <ToolHeader
        suiteName="JunNet"
        categoryLabel="Real Network Benchmark"
        title="Real Speedtest & DoH Latency Benchmark"
        description={pick(
          'Pengukuran nyata ping, jitter, unduh, unggah (Average, Max, & Min) via speed.cloudflare.com dengan durasi sampling diperpanjang serta benchmark latensi DNS-over-HTTPS (RFC 8484).',
          'Real ping, jitter, download, and upload measurements (Average, Max & Min) via speed.cloudflare.com with extended sampling plus DNS-over-HTTPS (RFC 8484) latency benchmarking.',
        )}
        rightSlot={<JunNetSubNav />}
      />

      {!consent.granted ? (
        <ConsentPanel
          toolPurpose={pick(
            'Uji kecepatan dan latensi DNS mengirim permintaan langsung dari browser Anda ke server pengujian publik (Cloudflare, Quad9, Google, AdGuard). Hasil dihitung lokal dan tidak dikirim ke server JunTools.',
            'Speed and DNS latency benchmarks send requests directly from your browser to public test servers (Cloudflare, Quad9, Google, AdGuard). Results stay local and are never sent to JunTools.',
          )}
        />
      ) : (
        <div className="space-y-6">
          <JunNetContextStrip />
          <WakeLockNotice active={wakeLockActive} />

          {/* Section 1: Real Speedtest */}
          <section
            aria-labelledby="speedtest-section-heading"
            className="surface-panel space-y-4 rounded-lg p-4 sm:p-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="speedtest-section-heading"
                    className="flex items-center gap-2 text-base font-semibold text-[#F4F4F5]"
                  >
                    <Activity className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                    <span>{pick('Speedtest Jaringan Nyata', 'Real Network Speedtest')}</span>
                  </h2>
                  <CompletedTimestampBadge
                    timestamp={result.finishedAt}
                    testId="speedtest-completed-timestamp"
                  />
                </div>
                <p data-testid="speedtest-status-text" className="mt-0.5 text-xs text-[#A1A1AA]">
                  {getPhaseLabel(phase, pingCount, pick)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!speedRunning ? (
                  <button
                    type="button"
                    id="speedtest-start-btn"
                    data-testid="speedtest-start-btn"
                    onClick={handleStartSpeedtest}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[36px]"
                  >
                    {phase === 'done' || phase === 'stopped' || phase === 'error' ? (
                      <>
                        <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>{pick('Ulangi Speedtest', 'Run Again')}</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>{pick('Mulai Speedtest', 'Start Speedtest')}</span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    id="speedtest-stop-btn"
                    data-testid="speedtest-stop-btn"
                    onClick={handleStopSpeedtest}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-red-500/40 bg-red-500/10 px-4 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20 sm:min-h-[36px]"
                  >
                    <Square className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{pick('Hentikan', 'Stop')}</span>
                  </button>
                )}
              </div>
            </div>

            {speedError && (
              <div
                role="alert"
                data-testid="speedtest-error-banner"
                className="flex items-start gap-2.5 rounded-md border border-red-500/30 bg-red-500/10 p-3.5 text-xs leading-relaxed text-red-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
                <div>
                  <p className="font-medium text-red-100">
                    {pick('Pengujian tidak dapat diselesaikan', 'Test could not be completed')}
                  </p>
                  <p className="mt-0.5 text-red-200/90">{speedError}</p>
                </div>
              </div>
            )}

            {/* Tier 1: Primary Download & Upload Hero Telemetry Cards (Average hero + Max / Min below) */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SpeedTelemetryCard
                direction="download"
                stats={result.downloadStats}
                fallbackAvg={result.downloadMbps}
                durationMs={result.downloadDurationMs}
                isMeasuring={phase === 'download'}
              />
              <SpeedTelemetryCard
                direction="upload"
                stats={result.uploadStats}
                fallbackAvg={result.uploadMbps}
                durationMs={result.uploadDurationMs}
                isMeasuring={phase === 'upload'}
              />
            </div>

            {/* Tier 2: Secondary Latency & Connection Strip */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-white/[0.08] bg-[#0A0A0C] px-4 py-3">
                <p className="font-mono text-[10px] tracking-wide text-[#71717A] uppercase">
                  {pick(`Ping (Median · ${PING_SAMPLES} sampel)`, `Ping (Median · ${PING_SAMPLES} samples)`)}
                </p>
                <p
                  data-testid="metric-ping"
                  className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#F4F4F5]"
                >
                  {formatMetric(result.pingMs, 1)}
                  <span className="ml-1 text-xs font-normal text-[#71717A]">ms</span>
                </p>
              </div>

              <div className="rounded-lg border border-white/[0.08] bg-[#0A0A0C] px-4 py-3">
                <p className="font-mono text-[10px] tracking-wide text-[#71717A] uppercase">
                  {pick('Jitter (Variasi RTT)', 'Jitter (RTT Variance)')}
                </p>
                <p
                  data-testid="metric-jitter"
                  className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#F4F4F5]"
                >
                  {formatMetric(result.jitterMs, 1)}
                  <span className="ml-1 text-xs font-normal text-[#71717A]">ms</span>
                </p>
              </div>

              <div className="col-span-2 rounded-lg border border-white/[0.08] bg-[#0A0A0C] px-4 py-3 sm:col-span-1">
                <p className="font-mono text-[10px] tracking-wide text-[#71717A] uppercase">
                  {pick('Edge & Payload Uji', 'Edge & Test Payload')}
                </p>
                <p className="mt-1 truncate font-mono text-sm font-medium text-[#F4F4F5]">
                  {result.server.colo
                    ? `${result.server.colo}${result.server.city ? ` (${result.server.city})` : ''}`
                    : '—'}
                </p>
                <p className="mt-0.5 font-mono text-[10px] tabular-nums text-[#71717A]">
                  {result.downloadedBytes > 0
                    ? `↓ ${formatBytes(result.downloadedBytes)} / ↑ ${formatBytes(result.uploadedBytes)}`
                    : pick('Menunggu pengukuran', 'Waiting for measurement')}
                </p>
              </div>
            </div>

            <ThroughputChart
              samples={samples}
              phase={phase}
              downloadAvg={result.downloadStats?.averageMbps ?? result.downloadMbps}
              uploadAvg={result.uploadStats?.averageMbps ?? result.uploadMbps}
            />

            <p className="text-[11px] text-[#71717A]">
              {pick(
                'Metodologi: Ping dikoreksi header Server-Timing; Download & Upload dihitung dari jendela sampling hingga ',
                'Methodology: Ping is Server-Timing adjusted; Download & Upload are sampled over up to ',
              )}
              {Math.round(SPEEDTEST_STAGE_BUDGET_MS / 1000)}
              {pick(
                ' detik/fase (membuang sampel TCP slow-start pertama saat ≥ 4 sampel tersedia) untuk menampilkan Average, Max, dan Min Mbps.',
                's/phase (trimming the initial TCP slow-start sample when ≥ 4 samples exist) to compute Average, Max, and Min Mbps.',
              )}
            </p>
          </section>

          {/* Section 2: Real DoH DNS Latency Benchmark */}
          <section
            aria-labelledby="doh-section-heading"
            className="surface-panel space-y-4 rounded-lg p-4 sm:p-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="doh-section-heading"
                    className="flex items-center gap-2 text-base font-semibold text-[#F4F4F5]"
                  >
                    <Zap className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                    <span>{pick('Benchmark Latensi DNS-over-HTTPS (DoH)', 'DNS-over-HTTPS (DoH) Latency Benchmark')}</span>
                  </h2>
                  <CompletedTimestampBadge
                    timestamp={dohCompletedAt}
                    testId="doh-completed-timestamp"
                  />
                </div>
                <p className="mt-0.5 text-xs text-[#A1A1AA]">
                  {pick(
                    `Mengirim 1 pemanasan koneksi + ${DOH_TIMED_SAMPLES} kueri DNS nyata (RFC 8484) berurutan ke tiap resolver menggunakan `,
                    `Sends 1 connection warmup + ${DOH_TIMED_SAMPLES} real sequential DNS queries (RFC 8484) to each resolver timed with `,
                  )}
                  <span className="font-mono text-[#F4F4F5]">performance.now()</span>.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {!dohRunning ? (
                  <button
                    type="button"
                    id="doh-start-btn"
                    data-testid="doh-start-btn"
                    onClick={handleStartDoh}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-white/[0.14] bg-[#17191F] px-4 text-xs font-semibold text-[#F4F4F5] transition-colors hover:border-white/[0.24] hover:bg-[#1E2028] sm:min-h-[36px]"
                  >
                    <Play className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {dohResults.length
                        ? pick('Ulangi Uji DoH', 'Re-run DoH Test')
                        : pick('Uji Latensi DoH', 'Test DoH Latency')}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    id="doh-stop-btn"
                    data-testid="doh-stop-btn"
                    onClick={handleStopDoh}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-red-500/40 bg-red-500/10 px-4 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20 sm:min-h-[36px]"
                  >
                    <Square className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{pick('Hentikan DoH', 'Stop DoH')}</span>
                  </button>
                )}
              </div>
            </div>

            {dohStopped && (
              <p className="text-xs text-[#A1A1AA]">
                {pick(
                  'Benchmark DoH dihentikan sebelum semua resolver selesai.',
                  'DoH benchmark stopped before all resolvers completed.',
                )}
              </p>
            )}

            <div className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.08] bg-[#0A0A0C]">
              {PUBLIC_RESOLVERS.map((resolver) => {
                const entry = dohResults.find((r) => r.resolverId === resolver.id)
                const isFastest = fastestDoh?.resolverId === resolver.id
                const isPending = dohRunning && !entry

                return (
                  <div
                    key={resolver.id}
                    data-testid={`doh-row-${resolver.id}`}
                    className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-[#F4F4F5]">{resolver.name}</span>
                        {isFastest && (
                          <span
                            data-testid="doh-fastest-badge"
                            className="inline-flex items-center gap-1 rounded border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#38BDF8]"
                          >
                            <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                            {pick('Tercepat', 'Fastest')}
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-[11px] text-[#71717A]">
                        {resolver.ipv4[0]} / {resolver.ipv4[1]} · {resolver.policy}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:justify-end">
                      {entry ? (
                        isCoepRestrictedDohResult(entry) ? (
                          <CoepStatusBadge
                            resolverId={resolver.id}
                            resolverName={resolver.name}
                            explanation={COEP_RESTRICTED_MESSAGE}
                          />
                        ) : entry.status === 'error' ? (
                          <span className="text-xs text-red-300">{entry.error}</span>
                        ) : (
                          <div className="text-right">
                            <p
                              data-testid={`doh-avg-${resolver.id}`}
                              className="font-mono text-sm font-semibold tabular-nums text-[#F4F4F5]"
                            >
                              {formatMetric(entry.averageMs, 1)}{' '}
                              <span className="text-xs font-normal text-[#71717A]">
                                {pick('ms rata-rata', 'ms avg')}
                              </span>
                            </p>
                            <p className="font-mono text-[11px] tabular-nums text-[#71717A]">
                              min {formatMetric(entry.minMs, 1)} ms
                              {entry.status === 'opaque'
                                ? pick(' · opaque RTT (tanpa header CORS)', ' · opaque RTT (no CORS headers)')
                                : entry.rcode === 0
                                  ? ` · NOERROR (${entry.answerCount ?? 0} ans)`
                                  : ` · RCODE ${entry.rcode}`}
                            </p>
                          </div>
                        )
                      ) : (
                        <span className="font-mono text-xs text-[#71717A]">
                          {isPending ? pick('Mengukur…', 'Measuring…') : pick('Belum diuji', 'Not tested')}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="flex flex-col justify-between gap-3 pt-1 text-xs text-[#A1A1AA] sm:flex-row sm:items-center">
              <p className="text-[11px] text-[#71717A]">
                {pick(
                  'Catatan kejujuran: Semua kueri DoH diuji langsung melalui mode CORS. Di lingkungan COEP: require-corp, resolver tanpa header CORS/CORP konsisten (AdGuard / Quad9 HTTP/3) dilewati agar tidak memicu blokir COEP — sementara seluruh IP/DoT tetap dapat dipilih di Network Optimizer.',
                  'Transparency note: All DoH queries run directly in CORS mode. Under COEP: require-corp, resolvers without consistent CORS/CORP headers (AdGuard / Quad9 HTTP/3) are skipped to avoid COEP blocking — all resolver IPs/DoT remain available in Network Optimizer.',
                )}
              </p>

              <Link
                to="/net-optimizer"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-md border border-white/[0.10] bg-[#17191F] px-3.5 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-[#38BDF8]/50 hover:text-[#38BDF8] sm:min-h-[34px]"
              >
                <span>{pick('Gunakan di Network Optimizer', 'Use in Network Optimizer')}</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
