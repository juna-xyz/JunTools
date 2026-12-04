/**
 * Real browser speed test against Cloudflare's public measurement endpoints
 * (`speed.cloudflare.com/__down` & `__up`, CORS `*`, Timing-Allow-Origin `*`).
 *
 * Methodology (v2 — extended sampling & Average / Max / Min telemetry):
 * - **Latency**: 1 warm-up + 20 `__down?bytes=0` requests on a warm HTTP/2 connection. Each
 *   sample is "fetch → response headers" minus the server processing time that Cloudflare
 *   reports in the `Server-Timing` header (largest `dur`, conservative). Result = median.
 * - **Jitter**: mean absolute difference between consecutive latency samples (RFC 3550 style).
 * - **Download**: progressively larger payloads (250 kB → 10 MB) streamed over a 14s sampling
 *   window (`LIVE_SAMPLE_INTERVAL_MS = 250ms` slices). Drops the initial TCP slow-start sample
 *   when ≥ 4 slices exist and reports arithmetic Average (primary), Max, and Min Mbps.
 * - **Upload**: progressively sized incompressible random payloads POSTed to `__up` across
 *   a 14s sampling window, computing per-chunk throughput corrected by 1 RTT and reporting
 *   Average (primary), Max, and Min Mbps.
 */

const ENDPOINT = 'https://speed.cloudflare.com'

export const PING_SAMPLES = 20
export const SPEEDTEST_STAGE_BUDGET_MS = 14_000
const DOWNLOAD_SIZES = [250_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000] as const
const UPLOAD_SIZES = [250_000, 1_000_000, 2_000_000, 4_000_000, 6_000_000] as const
const MAX_STAGE_CHUNKS = 32
const DOWNLOAD_DATA_CAP = 200_000_000
const UPLOAD_DATA_CAP = 60_000_000
const PING_TIMEOUT_MS = 4_000
const MIN_PING_SAMPLES = 3
const MAX_PING_FAILURES = 4
const MIN_PARTIAL_MS = 400
const LIVE_SAMPLE_INTERVAL_MS = 250

export type SpeedtestPhase = 'idle' | 'latency' | 'download' | 'upload' | 'done' | 'error' | 'stopped'

export interface ThroughputSample {
  phase: 'download' | 'upload'
  /** ms since phase start */
  t: number
  mbps: number
}

export interface SpeedMetricStats {
  averageMbps: number
  maxMbps: number
  minMbps: number
  sampleCount: number
}

export interface SpeedtestServerInfo {
  colo: string | null
  country: string | null
  city: string | null
  asn: string | null
}

export interface SpeedtestResult {
  pingMs: number | null
  jitterMs: number | null
  pingSamplesMs: number[]
  /** Primary download speed (equals `downloadStats.averageMbps`). */
  downloadMbps: number | null
  /** Primary upload speed (equals `uploadStats.averageMbps`). */
  uploadMbps: number | null
  downloadStats: SpeedMetricStats | null
  uploadStats: SpeedMetricStats | null
  downloadDurationMs: number
  uploadDurationMs: number
  downloadedBytes: number
  uploadedBytes: number
  server: SpeedtestServerInfo
  finishedAt: number | null
}

export interface SpeedtestCallbacks {
  onPhase?: (phase: SpeedtestPhase) => void
  onLatencySample?: (ms: number, index: number) => void
  onThroughput?: (sample: ThroughputSample) => void
  onPartial?: (partial: Partial<SpeedtestResult>) => void
}

export class SpeedtestError extends Error {
  readonly kind: 'blocked' | 'offline' | 'timeout' | 'http' | 'aborted'
  constructor(kind: SpeedtestError['kind'], message: string) {
    super(message)
    this.name = 'SpeedtestError'
    this.kind = kind
  }
}

export function median(values: readonly number[]): number {
  if (!values.length) return NaN
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export function percentile(values: readonly number[], p: number): number {
  if (!values.length) return NaN
  const sorted = [...values].sort((a, b) => a - b)
  const rank = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[rank]
}

export function computeJitter(samples: readonly number[]): number {
  if (samples.length < 2) return 0
  let total = 0
  for (let i = 1; i < samples.length; i += 1) total += Math.abs(samples[i] - samples[i - 1])
  return total / (samples.length - 1)
}

/**
 * Computes Average, Max, and Min throughput statistics from raw Mbps samples.
 * Drops the single initial TCP slow-start sample whenever ≥ 4 samples exist.
 */
export function computeSpeedStats(samples: readonly number[]): SpeedMetricStats | null {
  const valid = samples.filter((value) => Number.isFinite(value) && value > 0)
  if (valid.length === 0) return null

  const scored = valid.length >= 4 ? valid.slice(1) : valid
  let sum = 0
  let maxMbps = -Infinity
  let minMbps = Infinity

  for (const v of scored) {
    sum += v
    if (v > maxMbps) maxMbps = v
    if (v < minMbps) minMbps = v
  }

  return {
    averageMbps: sum / scored.length,
    maxMbps,
    minMbps,
    sampleCount: scored.length,
  }
}

/** Parses `Server-Timing: name;dur=3, other;dur=25` and returns the largest duration (ms). */
export function parseServerTimingMs(header: string | null): number {
  if (!header) return 0
  let max = 0
  for (const match of header.matchAll(/dur=([\d.]+)/g)) {
    const value = Number(match[1])
    if (Number.isFinite(value) && value > max) max = value
  }
  return max
}

function abortError(): SpeedtestError {
  return new SpeedtestError('aborted', 'Pengujian dihentikan.')
}

function mapFetchError(error: unknown, signal: AbortSignal, timedOut: boolean = false): SpeedtestError {
  if (error instanceof SpeedtestError) return error
  if (signal.aborted) return abortError()
  if (timedOut || (error instanceof DOMException && error.name === 'TimeoutError')) {
    return new SpeedtestError(
      'timeout',
      'Server pengujian tidak merespons tepat waktu. Koneksi sangat lambat atau tidak stabil.',
    )
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return new SpeedtestError('offline', 'Perangkat sedang offline. Sambungkan ke jaringan lalu ulangi.')
  }
  return new SpeedtestError(
    'blocked',
    'Tidak dapat menghubungi speed.cloudflare.com. Permintaan kemungkinan diblokir oleh adblocker/ekstensi privasi, filter DNS/firewall jaringan (kantor, kampus, ISP), pembatasan sementara (rate-limit) Cloudflare, atau kebijakan CORS/COEP. Tidak ada angka yang ditampilkan karena JunTools tidak memalsukan hasil.',
  )
}

function withTimeout(
  parent: AbortSignal,
  timeoutMs: number,
): { signal: AbortSignal; isTimedOut: () => boolean; cleanup: () => void } {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort(new DOMException('Timeout', 'TimeoutError'))
  }, timeoutMs)
  const onAbort = () => controller.abort(parent.reason)
  if (parent.aborted) controller.abort(parent.reason)
  else parent.addEventListener('abort', onAbort, { once: true })
  return {
    signal: controller.signal,
    isTimedOut: () => timedOut,
    cleanup: () => {
      clearTimeout(timer)
      parent.removeEventListener('abort', onAbort)
    },
  }
}

function cacheBust(): string {
  const buf = new Uint32Array(2)
  crypto.getRandomValues(buf)
  return `${buf[0].toString(36)}${buf[1].toString(36)}`
}

function readServerInfo(headers: Headers, previous: SpeedtestServerInfo): SpeedtestServerInfo {
  return {
    colo: headers.get('cf-meta-colo') ?? previous.colo,
    country: headers.get('cf-meta-country') ?? previous.country,
    city: headers.get('cf-meta-city') ?? previous.city,
    asn: headers.get('cf-meta-asn') ?? previous.asn,
  }
}

async function measureLatency(
  signal: AbortSignal,
  result: SpeedtestResult,
  callbacks: SpeedtestCallbacks,
): Promise<void> {
  const samples: number[] = []
  let failures = 0
  let lastError: SpeedtestError | null = null
  // index -1 = warm-up (connection setup, not scored)
  for (let i = -1; i < PING_SAMPLES; i += 1) {
    if (signal.aborted) throw abortError()
    const { signal: linked, isTimedOut, cleanup } = withTimeout(signal, PING_TIMEOUT_MS)
    try {
      const start = performance.now()
      const response = await fetch(`${ENDPOINT}/__down?bytes=0&r=${cacheBust()}`, {
        mode: 'cors',
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: linked,
      })
      const headersAt = performance.now()
      await response.arrayBuffer()
      if (!response.ok) {
        throw new SpeedtestError('http', `Server pengujian membalas HTTP ${response.status}.`)
      }
      result.server = readServerInfo(response.headers, result.server)
      if (i < 0) continue
      const serverMs = parseServerTimingMs(response.headers.get('server-timing'))
      const raw = headersAt - start
      const rtt = Math.max(raw - serverMs, raw * 0.25)
      samples.push(rtt)
      callbacks.onLatencySample?.(rtt, i)
    } catch (error) {
      const mapped = mapFetchError(error, signal, isTimedOut())
      if (mapped.kind === 'aborted' || mapped.kind === 'offline' || mapped.kind === 'http') {
        throw mapped
      }
      failures += 1
      lastError = mapped
      if (failures >= MAX_PING_FAILURES || (samples.length === 0 && failures >= 2)) {
        throw mapped
      }
      continue
    } finally {
      cleanup()
    }
  }
  if (samples.length < MIN_PING_SAMPLES) {
    throw lastError ?? new SpeedtestError('timeout', 'Sampel ping tidak mencukupi untuk diukur.')
  }
  result.pingSamplesMs = samples
  result.pingMs = median(samples)
  result.jitterMs = computeJitter(samples)
  callbacks.onPartial?.({ pingMs: result.pingMs, jitterMs: result.jitterMs, server: result.server })
}

async function measureDownload(
  signal: AbortSignal,
  result: SpeedtestResult,
  callbacks: SpeedtestCallbacks,
): Promise<void> {
  const phaseStart = performance.now()
  const sliceSamplesMbps: number[] = []
  const chunkSamplesMbps: number[] = []
  let sizeIndex = 0
  let chunks = 0

  while (
    chunks < MAX_STAGE_CHUNKS &&
    performance.now() - phaseStart < SPEEDTEST_STAGE_BUDGET_MS &&
    result.downloadedBytes < DOWNLOAD_DATA_CAP
  ) {
    if (signal.aborted) throw abortError()
    chunks += 1
    const size = DOWNLOAD_SIZES[sizeIndex]
    const remainingBudget = SPEEDTEST_STAGE_BUDGET_MS - (performance.now() - phaseStart)
    const { signal: linked, isTimedOut, cleanup } = withTimeout(
      signal,
      Math.max(remainingBudget, 1_500) + 2_500,
    )
    let received = 0
    let reqStart = 0
    let headersAt = 0
    let lastSampleAt = 0
    let lastSampleBytes = 0
    let emittedSliceForChunk = false
    let budgetExceeded = false
    try {
      reqStart = performance.now()
      const response = await fetch(`${ENDPOINT}/__down?bytes=${size}&r=${cacheBust()}`, {
        mode: 'cors',
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: linked,
      })
      if (!response.ok || !response.body) {
        throw new SpeedtestError('http', `Server pengujian membalas HTTP ${response.status}.`)
      }
      headersAt = performance.now()
      lastSampleAt = headersAt
      result.server = readServerInfo(response.headers, result.server)
      const reader = response.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        const now = performance.now()
        received += value.byteLength
        result.downloadedBytes += value.byteLength
        if (now - lastSampleAt >= LIVE_SAMPLE_INTERVAL_MS) {
          const sliceDeltaMs = now - lastSampleAt
          const sliceBytes = received - lastSampleBytes
          if (sliceBytes > 0) {
            const mbps = (sliceBytes * 8) / (sliceDeltaMs / 1000) / 1e6
            if (Number.isFinite(mbps) && mbps > 0) {
              emittedSliceForChunk = true
              sliceSamplesMbps.push(mbps)
              const liveStats = computeSpeedStats(sliceSamplesMbps)
              callbacks.onThroughput?.({ phase: 'download', t: now - phaseStart, mbps })
              callbacks.onPartial?.({
                downloadStats: liveStats,
                downloadMbps: liveStats?.averageMbps ?? null,
                downloadedBytes: result.downloadedBytes,
                downloadDurationMs: Math.round(now - phaseStart),
              })
            }
          }
          lastSampleAt = now
          lastSampleBytes = received
        }
        if (now - phaseStart > SPEEDTEST_STAGE_BUDGET_MS) {
          budgetExceeded = true
          await reader.cancel().catch(() => undefined)
          break
        }
      }
    } catch (error) {
      const mapped = mapFetchError(error, signal, isTimedOut())
      if (mapped.kind === 'aborted') throw mapped
      if (
        sliceSamplesMbps.length > 0 ||
        chunkSamplesMbps.length > 0 ||
        (mapped.kind === 'timeout' && received > 0)
      ) {
        budgetExceeded = true
      } else {
        throw mapped
      }
    } finally {
      cleanup()
    }

    const nowAfter = performance.now()
    const bodyTransferMs = headersAt > 0 ? Math.max(0, nowAfter - headersAt) : 0
    const totalMs = reqStart > 0 ? Math.max(0, nowAfter - reqStart) : 0
    const rttCorrectedMs =
      totalMs > 0 ? Math.max(totalMs - (result.pingMs ?? 0), totalMs * 0.5) : 0
    const effectiveTransferMs = bodyTransferMs >= 40 ? bodyTransferMs : rttCorrectedMs
    if (
      received > 0 &&
      effectiveTransferMs >= 15 &&
      (!budgetExceeded || effectiveTransferMs >= MIN_PARTIAL_MS)
    ) {
      const mbps = (received * 8) / (effectiveTransferMs / 1000) / 1e6
      if (Number.isFinite(mbps) && mbps > 0) {
        chunkSamplesMbps.push(mbps)
        if (!emittedSliceForChunk) {
          sliceSamplesMbps.push(mbps)
          const liveStats = computeSpeedStats(sliceSamplesMbps)
          callbacks.onThroughput?.({ phase: 'download', t: nowAfter - phaseStart, mbps })
          callbacks.onPartial?.({
            downloadStats: liveStats,
            downloadMbps: liveStats?.averageMbps ?? null,
            downloadedBytes: result.downloadedBytes,
            downloadDurationMs: Math.round(nowAfter - phaseStart),
          })
        }
      }
    }
    if (budgetExceeded) break
    if (effectiveTransferMs < 1_000 && sizeIndex < DOWNLOAD_SIZES.length - 1) sizeIndex += 1
  }

  const allSamples = sliceSamplesMbps.length >= 2 ? sliceSamplesMbps : chunkSamplesMbps
  const stats = computeSpeedStats(allSamples)
  if (!stats) {
    throw new SpeedtestError('timeout', 'Tidak ada data unduhan yang cukup untuk diukur.')
  }

  result.downloadDurationMs = Math.round(performance.now() - phaseStart)
  result.downloadStats = stats
  result.downloadMbps = stats.averageMbps
  callbacks.onPartial?.({
    downloadMbps: result.downloadMbps,
    downloadStats: result.downloadStats,
    downloadDurationMs: result.downloadDurationMs,
    downloadedBytes: result.downloadedBytes,
  })
}

function createRandomPayload(maxSize: number): Uint8Array {
  const payload = new Uint8Array(maxSize)
  const CHUNK = 65_536 // getRandomValues limit per call
  for (let offset = 0; offset < maxSize; offset += CHUNK) {
    crypto.getRandomValues(payload.subarray(offset, Math.min(offset + CHUNK, maxSize)))
  }
  return payload
}

async function measureUpload(
  signal: AbortSignal,
  result: SpeedtestResult,
  callbacks: SpeedtestCallbacks,
): Promise<void> {
  const phaseStart = performance.now()
  const payload = createRandomPayload(UPLOAD_SIZES[UPLOAD_SIZES.length - 1])
  const rtt = result.pingMs ?? 0
  const uploadSamplesMbps: number[] = []
  let sizeIndex = 0
  let chunks = 0

  while (
    chunks < MAX_STAGE_CHUNKS &&
    performance.now() - phaseStart < SPEEDTEST_STAGE_BUDGET_MS &&
    result.uploadedBytes < UPLOAD_DATA_CAP
  ) {
    if (signal.aborted) throw abortError()
    chunks += 1
    const size = UPLOAD_SIZES[sizeIndex]
    const remainingBudget = SPEEDTEST_STAGE_BUDGET_MS - (performance.now() - phaseStart)
    const chunkTimeout = Math.min(Math.max(remainingBudget, 2_000) + 3_000, 10_000)
    const { signal: linked, isTimedOut, cleanup } = withTimeout(signal, chunkTimeout)
    let elapsed = 0
    try {
      const start = performance.now()
      const response = await fetch(`${ENDPOINT}/__up?r=${cacheBust()}`, {
        method: 'POST',
        mode: 'cors',
        headers: { 'Content-Type': 'text/plain' },
        body: payload.slice(0, size),
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: linked,
      })
      elapsed = performance.now() - start
      await response.arrayBuffer().catch(() => undefined)
      if (!response.ok) {
        throw new SpeedtestError('http', `Server pengujian membalas HTTP ${response.status}.`)
      }
      result.server = readServerInfo(response.headers, result.server)
      result.uploadedBytes += size
    } catch (error) {
      const mapped = mapFetchError(error, signal, isTimedOut())
      if (mapped.kind === 'aborted') throw mapped
      if (uploadSamplesMbps.length > 0) break
      throw mapped
    } finally {
      cleanup()
    }

    const transferMs = Math.max(elapsed - rtt, elapsed * 0.5)
    const mbps = (size * 8) / (transferMs / 1000) / 1e6
    if (Number.isFinite(mbps) && mbps > 0) {
      uploadSamplesMbps.push(mbps)
      const now = performance.now()
      const liveStats = computeSpeedStats(uploadSamplesMbps)
      callbacks.onThroughput?.({ phase: 'upload', t: now - phaseStart, mbps })
      callbacks.onPartial?.({
        uploadStats: liveStats,
        uploadMbps: liveStats?.averageMbps ?? null,
        uploadedBytes: result.uploadedBytes,
        uploadDurationMs: Math.round(now - phaseStart),
      })
    }

    if (elapsed < 900 && sizeIndex < UPLOAD_SIZES.length - 1) {
      sizeIndex += 1
    } else if (elapsed > 4_000 && sizeIndex > 0) {
      sizeIndex -= 1
    }
  }

  const stats = computeSpeedStats(uploadSamplesMbps)
  if (!stats) {
    throw new SpeedtestError('timeout', 'Tidak ada data unggahan yang cukup untuk diukur.')
  }

  result.uploadDurationMs = Math.round(performance.now() - phaseStart)
  result.uploadStats = stats
  result.uploadMbps = stats.averageMbps
  callbacks.onPartial?.({
    uploadMbps: result.uploadMbps,
    uploadStats: result.uploadStats,
    uploadDurationMs: result.uploadDurationMs,
    uploadedBytes: result.uploadedBytes,
  })
}

export function createEmptySpeedtestResult(): SpeedtestResult {
  return {
    pingMs: null,
    jitterMs: null,
    pingSamplesMs: [],
    downloadMbps: null,
    uploadMbps: null,
    downloadStats: null,
    uploadStats: null,
    downloadDurationMs: 0,
    uploadDurationMs: 0,
    downloadedBytes: 0,
    uploadedBytes: 0,
    server: { colo: null, country: null, city: null, asn: null },
    finishedAt: null,
  }
}

export async function runSpeedtest(
  signal: AbortSignal,
  callbacks: SpeedtestCallbacks = {},
): Promise<SpeedtestResult> {
  const result = createEmptySpeedtestResult()
  callbacks.onPhase?.('latency')
  await measureLatency(signal, result, callbacks)
  callbacks.onPhase?.('download')
  await measureDownload(signal, result, callbacks)
  callbacks.onPhase?.('upload')
  await measureUpload(signal, result, callbacks)
  result.finishedAt = Date.now()
  callbacks.onPhase?.('done')
  return result
}
