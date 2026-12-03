import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Play,
  RefreshCw,
  Square,
  Zap,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { WakeLockNotice } from '../../components/ui/WakeLockNotice'
import { formatBytes } from '../../core/format'
import {
  benchmarkAllResolvers,
  DOH_TIMED_SAMPLES,
  pickFastestResolver,
  type DohResult,
} from '../../core/net/doh'
import { PUBLIC_RESOLVERS } from '../../core/net/resolvers'
import {
  createEmptySpeedtestResult,
  PING_SAMPLES,
  runSpeedtest,
  SpeedtestError,
  type SpeedtestPhase,
  type SpeedtestResult,
  type ThroughputSample,
} from '../../core/net/speedtest'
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

function formatMetric(value: number | null, digits: number = 1): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return value.toFixed(digits)
}

function ThroughputChart({
  samples,
  phase,
}: {
  samples: readonly ThroughputSample[]
  phase: SpeedtestPhase
}) {
  const width = 640
  const height = 160
  const padX = 12
  const padY = 16
  const innerW = width - padX * 2
  const innerH = height - padY * 2

  const dlSamples = samples.filter((s) => s.phase === 'download')
  const ulSamples = samples.filter((s) => s.phase === 'upload')
  const allMb = samples.map((s) => s.mbps)
  const rawMax = allMb.length ? Math.max(...allMb) : 10
  const yMax = Math.max(10, Math.ceil(rawMax * 1.15))

  const buildPath = (pts: readonly ThroughputSample[]): string => {
    if (!pts.length) return ''
    if (pts.length === 1) {
      const y = padY + innerH - (pts[0].mbps / yMax) * innerH
      return `M ${padX} ${y.toFixed(1)} L ${(padX + innerW).toFixed(1)} ${y.toFixed(1)}`
    }
    const maxT = Math.max(pts[pts.length - 1].t, 1)
    return pts
      .map((pt, idx) => {
        const x = padX + (pt.t / maxT) * innerW
        const y = padY + innerH - Math.min(1, pt.mbps / yMax) * innerH
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
      })
      .join(' ')
  }

  const dlPath = buildPath(dlSamples)
  const ulPath = buildPath(ulSamples)
  const latest = samples.length ? samples[samples.length - 1] : null

  return (
    <div
      data-testid="speedtest-graph"
      className="rounded-lg border border-white/[0.08] bg-[#111216] p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4">
          <span className="font-medium text-[#F4F4F5]">Grafik Throughput Real-Time</span>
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
            ? `${latest.phase === 'download' ? 'DL' : 'UL'} terkini: ${latest.mbps.toFixed(1)} Mbps · skala 0–${yMax} Mbps`
            : phase === 'latency'
              ? 'Mengukur latensi & jitter…'
              : 'Menunggu sampel pengukuran'}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Grafik throughput download dan upload dalam Mbps"
        className="h-40 w-full overflow-visible"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padY + innerH * ratio
          return (
            <line
              key={ratio}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="1"
            />
          )
        })}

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

function phaseLabel(phase: SpeedtestPhase, pingCount: number): string {
  switch (phase) {
    case 'latency':
      return `Mengukur ping & jitter (${pingCount}/${PING_SAMPLES})…`
    case 'download':
      return 'Mengukur kecepatan unduh (download)…'
    case 'upload':
      return 'Mengukur kecepatan unggah (upload)…'
    case 'done':
      return 'Pengujian selesai.'
    case 'stopped':
      return 'Pengujian dihentikan oleh pengguna.'
    case 'error':
      return 'Pengujian gagal.'
    default:
      return 'Siap menjalankan pengujian nyata ke Cloudflare Speed.'
  }
}

export default function NetSpeedtestPage() {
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
  const [dohStopped, setDohStopped] = useState(false)

  const speedAbortRef = useRef<AbortController | null>(null)
  const dohAbortRef = useRef<AbortController | null>(null)

  const speedRunning = phase === 'latency' || phase === 'download' || phase === 'upload'
  const wakeLockActive = useWakeLock(speedRunning || dohRunning)

  useEffect(() => {
    document.title = 'Real Speedtest & DoH Benchmark — JunNet | JunTools'
  }, [])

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
            : 'Terjadi kesalahan saat menghubungi server pengujian.',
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

    try {
      const completed = await benchmarkAllResolvers(
        (entry) => {
          setDohResults((prev) => [...prev, entry])
        },
        controller.signal,
      )
      if (!controller.signal.aborted && completed.length > 0) {
        saveDohMetrics(completed)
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
      {/* Header */}
      <header className="animate-enter-up flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] text-[#38BDF8]">
            <span>JunNet</span>
            <span className="text-[#71717A]">/</span>
            <span className="text-[#A1A1AA]">Real Network Benchmark</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#F4F4F5] sm:text-2xl">
            Real Speedtest &amp; DoH Latency Benchmark
          </h1>
          <p className="max-w-2xl text-sm text-[#A1A1AA]">
            Pengukuran nyata ping, jitter, unduh, unggah via{' '}
            <span className="font-mono text-xs text-[#F4F4F5]">speed.cloudflare.com</span> serta
            benchmark latensi DNS-over-HTTPS (RFC 8484) langsung dari browser Anda.
          </p>
        </div>
        <JunNetSubNav />
      </header>

      {!consent.granted ? (
        <ConsentPanel toolPurpose="Uji kecepatan dan latensi DNS mengirim permintaan langsung dari browser Anda ke server pengujian publik (Cloudflare, Quad9, Google, AdGuard). Hasil dihitung lokal dan tidak dikirim ke server JunTools." />
      ) : (
        <div className="space-y-6">
          <JunNetContextStrip />
          <WakeLockNotice active={wakeLockActive} />

          {/* Section 1: Real Speedtest */}
          <section
            aria-labelledby="speedtest-section-heading"
            className="space-y-4 rounded-lg border border-white/[0.08] bg-[#111216]/70 p-4 sm:p-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2
                  id="speedtest-section-heading"
                  className="flex items-center gap-2 text-base font-semibold text-[#F4F4F5]"
                >
                  <Activity className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                  <span>Speedtest Jaringan Nyata</span>
                </h2>
                <p data-testid="speedtest-status-text" className="mt-0.5 text-xs text-[#A1A1AA]">
                  {phaseLabel(phase, pingCount)}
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
                        <span>Ulangi Speedtest</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Mulai Speedtest</span>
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
                    <span>Hentikan</span>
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
                  <p className="font-medium text-red-100">Pengujian tidak dapat diselesaikan</p>
                  <p className="mt-0.5 text-red-200/90">{speedError}</p>
                </div>
              </div>
            )}

            {/* 4 Metric Cards */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-4">
                <p className="font-mono text-[11px] uppercase tracking-wide text-[#71717A]">
                  Ping (Median RTT)
                </p>
                <p
                  data-testid="metric-ping"
                  className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F4F4F5]"
                >
                  {formatMetric(result.pingMs, 1)}
                  <span className="ml-1 text-xs font-normal text-[#71717A]">ms</span>
                </p>
              </div>

              <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-4">
                <p className="font-mono text-[11px] uppercase tracking-wide text-[#71717A]">
                  Jitter
                </p>
                <p
                  data-testid="metric-jitter"
                  className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F4F4F5]"
                >
                  {formatMetric(result.jitterMs, 1)}
                  <span className="ml-1 text-xs font-normal text-[#71717A]">ms</span>
                </p>
              </div>

              <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-4">
                <p className="font-mono text-[11px] uppercase tracking-wide text-[#38BDF8]">
                  Download (P90)
                </p>
                <p
                  data-testid="metric-download"
                  className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F4F4F5]"
                >
                  {formatMetric(result.downloadMbps, 2)}
                  <span className="ml-1 text-xs font-normal text-[#71717A]">Mbps</span>
                </p>
              </div>

              <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-4">
                <p className="font-mono text-[11px] uppercase tracking-wide text-emerald-400">
                  Upload (P90)
                </p>
                <p
                  data-testid="metric-upload"
                  className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F4F4F5]"
                >
                  {formatMetric(result.uploadMbps, 2)}
                  <span className="ml-1 text-xs font-normal text-[#71717A]">Mbps</span>
                </p>
              </div>
            </div>

            <ThroughputChart samples={samples} phase={phase} />

            {/* Server metadata + Methodology footnote */}
            <div className="flex flex-col justify-between gap-2 text-[11px] text-[#71717A] sm:flex-row sm:items-center">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono">
                <span>
                  Edge:{' '}
                  <span className="text-[#A1A1AA]">
                    {result.server.colo
                      ? `${result.server.colo}${result.server.city ? ` (${result.server.city}, ${result.server.country ?? ''})` : result.server.country ? ` (${result.server.country})` : ''}`
                      : '—'}
                  </span>
                </span>
                {result.downloadedBytes > 0 && (
                  <span>
                    Data terpakai:{' '}
                    <span className="text-[#A1A1AA]">
                      ↓ {formatBytes(result.downloadedBytes)} / ↑ {formatBytes(result.uploadedBytes)}
                    </span>
                  </span>
                )}
              </div>
              <span>
                Ping dikoreksi dengan header <span className="font-mono">Server-Timing</span>; payload dibatasi waktu &amp; kuota.
              </span>
            </div>
          </section>

          {/* Section 2: Real DoH DNS Latency Benchmark */}
          <section
            aria-labelledby="doh-section-heading"
            className="space-y-4 rounded-lg border border-white/[0.08] bg-[#111216]/70 p-4 sm:p-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2
                  id="doh-section-heading"
                  className="flex items-center gap-2 text-base font-semibold text-[#F4F4F5]"
                >
                  <Zap className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                  <span>Benchmark Latensi DNS-over-HTTPS (DoH)</span>
                </h2>
                <p className="mt-0.5 text-xs text-[#A1A1AA]">
                  Mengirim 1 pemanasan koneksi + {DOH_TIMED_SAMPLES} kueri DNS nyata (RFC 8484) berurutan ke tiap resolver menggunakan{' '}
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
                    <span>{dohResults.length ? 'Ulangi Uji DoH' : 'Uji Latensi DoH'}</span>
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
                    <span>Hentikan DoH</span>
                  </button>
                )}
              </div>
            </div>

            {dohStopped && (
              <p className="text-xs text-[#A1A1AA]">Benchmark DoH dihentikan sebelum semua resolver selesai.</p>
            )}

            <div className="divide-y divide-white/[0.06] overflow-hidden rounded-lg border border-white/[0.08] bg-[#111216]">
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
                            Tercepat
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-[11px] text-[#71717A]">
                        {resolver.ipv4[0]} / {resolver.ipv4[1]} · {resolver.policy}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:justify-end">
                      {entry ? (
                        entry.status === 'error' ? (
                          <span className="text-xs text-red-300">{entry.error}</span>
                        ) : (
                          <div className="text-right">
                            <p
                              data-testid={`doh-avg-${resolver.id}`}
                              className="font-mono text-sm font-semibold tabular-nums text-[#F4F4F5]"
                            >
                              {formatMetric(entry.averageMs, 1)}{' '}
                              <span className="text-xs font-normal text-[#71717A]">ms rata-rata</span>
                            </p>
                            <p className="font-mono text-[11px] tabular-nums text-[#71717A]">
                              min {formatMetric(entry.minMs, 1)} ms
                              {entry.status === 'opaque'
                                ? ' · opaque RTT (tanpa header CORS)'
                                : entry.rcode === 0
                                  ? ` · NOERROR (${entry.answerCount ?? 0} ans)`
                                  : ` · RCODE ${entry.rcode}`}
                            </p>
                          </div>
                        )
                      ) : (
                        <span className="font-mono text-xs text-[#71717A]">
                          {isPending ? 'Mengukur…' : 'Belum diuji'}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="flex flex-col justify-between gap-3 pt-1 text-xs text-[#A1A1AA] sm:flex-row sm:items-center">
              <p className="text-[11px] text-[#71717A]">
                Catatan kejujuran: AdGuard DNS tidak mengirim header{' '}
                <span className="font-mono">Access-Control-Allow-Origin</span>, dan frontend HTTP/3
                (QUIC) Quad9 juga tidak menyertakannya secara konsisten — sehingga keduanya diukur
                secara jujur lewat round-trip HTTPS (<span className="font-mono">no-cors</span>) tanpa
                memverifikasi isi jawaban DNS.
              </p>

              <Link
                to="/net-optimizer"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-md border border-white/[0.10] bg-[#17191F] px-3.5 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-[#38BDF8]/50 hover:text-[#38BDF8] sm:min-h-[34px]"
              >
                <span>Gunakan di Network Optimizer</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
