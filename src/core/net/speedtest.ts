/**
 * Real browser speed test against Cloudflare's public measurement endpoints
 * (`speed.cloudflare.com/__down` & `__up`, CORS `*`, Timing-Allow-Origin `*`).
 *
 * Methodology (kept intentionally transparent so the numbers can be audited):
 * - **Latency**: 1 warm-up + N `__down?bytes=0` requests on a warm HTTP/2 connection. Each
 *   sample is "fetch → response headers" minus the server processing time that Cloudflare
 *   reports in the `Server-Timing` header (largest `dur`, conservative). Result = median.
 * - **Jitter**: mean absolute difference between consecutive latency samples (RFC 3550 style).
 * - **Download**: progressively larger payloads (100 kB → 25 MB) streamed through a
 *   `ReadableStream` reader. Per-request throughput is `bytes × 8 / transfer time` (first
 *   byte → last byte). Final value = 90th percentile of requests ≥ 1 MB, like Cloudflare's own
 *   speed test. Bounded by a time budget and a data cap to protect mobile quotas.
 * - **Upload**: progressively larger random (incompressible) payloads POSTed to `__up`. Fetch
 *   exposes no upload progress, so throughput is `bytes × 8 / (elapsed − 1 RTT)`.
 */

const ENDPOINT = 'https://speed.cloudflare.com'

export const PING_SAMPLES = 12
const DOWNLOAD_SIZES = [100_000, 1_000_000, 2_000_000, 5_000_000] as const
const UPLOAD_SIZES = [100_000, 1_000_000, 2_000_000, 5_000_000] as const
const MAX_STAGE_CHUNKS = 6
const STAGE_BUDGET_MS = 8_000
const DOWNLOAD_DATA_CAP = 25_000_000
const UPLOAD_DATA_CAP = 15_000_000
const REQUEST_TIMEOUT_MS = 15_000
const MIN_PARTIAL_MS = 500
const LIVE_SAMPLE_INTERVAL_MS = 200

export type SpeedtestPhase = 'idle' | 'latency' | 'download' | 'upload' | 'done' | 'error' | 'stopped'

export interface ThroughputSample {
  phase: 'download' | 'upload'
  /** ms since phase start */
  t: number
  mbps: number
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
  downloadMbps: number | null
  uploadMbps: number | null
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
    return new SpeedtestError('timeout', 'Server pengujian tidak merespons tepat waktu. Koneksi sangat lambat atau tidak stabil.')
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return new SpeedtestError('offline', 'Perangkat sedang offline. Sambungkan ke jaringan lalu ulangi.')
  }
  return new SpeedtestError(
    'blocked',
    'Tidak dapat menghubungi speed.cloudflare.com. Permintaan kemungkinan diblokir oleh adblocker/ekstensi privasi, filter DNS/firewall jaringan (kantor, kampus, ISP), pembatasan sementara (rate-limit) Cloudflare, atau kebijakan CORS. Tidak ada angka yang ditampilkan karena JunTools tidak memalsukan hasil.',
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
  // index -1 = warm-up (connection setup, not scored)
  for (let i = -1; i < PING_SAMPLES; i += 1) {
    if (signal.aborted) throw abortError()
    const { signal: linked, isTimedOut, cleanup } = withTimeout(signal, REQUEST_TIMEOUT_MS)
    try {
      const start = performance.now()
      const response = await fetch(`${ENDPOINT}/__down?bytes=0&r=${cacheBust()}`, {
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: linked,
      })
      const headersAt = performance.now()
      await response.arrayBuffer()
      if (!response.ok) throw new SpeedtestError('http', `Server pengujian membalas HTTP ${response.status}.`)
      result.server = readServerInfo(response.headers, result.server)
      if (i < 0) continue
      const serverMs = parseServerTimingMs(response.headers.get('server-timing'))
      const raw = headersAt - start
      const rtt = Math.max(raw - serverMs, raw * 0.25)
      samples.push(rtt)
      callbacks.onLatencySample?.(rtt, i)
    } catch (error) {
      throw mapFetchError(error, signal, isTimedOut())
    } finally {
      cleanup()
    }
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
  const measurements: { bytes: number; mbps: number }[] = []
  let sizeIndex = 0
  let chunks = 0

  while (
    chunks < MAX_STAGE_CHUNKS &&
    performance.now() - phaseStart < STAGE_BUDGET_MS &&
    result.downloadedBytes < DOWNLOAD_DATA_CAP
  ) {
    if (signal.aborted) throw abortError()
    chunks += 1
    const size = DOWNLOAD_SIZES[sizeIndex]
    const remainingBudget = STAGE_BUDGET_MS - (performance.now() - phaseStart)
    const { signal: linked, isTimedOut, cleanup } = withTimeout(signal, Math.max(remainingBudget, 1_000) + 2_000)
    let received = 0
    let firstByteAt = 0
    let lastSampleAt = 0
    let lastSampleBytes = 0
    let budgetExceeded = false
    try {
      const response = await fetch(`${ENDPOINT}/__down?bytes=${size}&r=${cacheBust()}`, {
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: linked,
      })
      if (!response.ok || !response.body) {
        throw new SpeedtestError('http', `Server pengujian membalas HTTP ${response.status}.`)
      }
      result.server = readServerInfo(response.headers, result.server)
      const reader = response.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        const now = performance.now()
        if (!firstByteAt) {
          firstByteAt = now
          lastSampleAt = now
        }
        received += value.byteLength
        result.downloadedBytes += value.byteLength
        if (now - lastSampleAt >= LIVE_SAMPLE_INTERVAL_MS) {
          const mbps = ((received - lastSampleBytes) * 8) / ((now - lastSampleAt) / 1000) / 1e6
          callbacks.onThroughput?.({ phase: 'download', t: now - phaseStart, mbps })
          lastSampleAt = now
          lastSampleBytes = received
        }
        if (now - phaseStart > STAGE_BUDGET_MS) {
          budgetExceeded = true
          await reader.cancel().catch(() => undefined)
          break
        }
      }
    } catch (error) {
      const mapped = mapFetchError(error, signal, isTimedOut())
      if (mapped.kind === 'aborted') throw mapped
      // If earlier chunks already produced valid measurements, gracefully finalize instead of discarding them
      if (measurements.length > 0 || (mapped.kind === 'timeout' && received > 0)) {
        budgetExceeded = true
      } else {
        throw mapped
      }
    } finally {
      cleanup()
    }

    const transferMs = performance.now() - (firstByteAt || performance.now())
    if (received > 0 && transferMs > 0 && (!budgetExceeded || transferMs >= MIN_PARTIAL_MS)) {
      const mbps = (received * 8) / (transferMs / 1000) / 1e6
      measurements.push({ bytes: received, mbps })
      callbacks.onThroughput?.({ phase: 'download', t: performance.now() - phaseStart, mbps })
    }
    if (budgetExceeded) break
    // Escalate payload size while transfers complete quickly (< 1 s)
    if (transferMs < 1_000 && sizeIndex < DOWNLOAD_SIZES.length - 1) sizeIndex += 1
  }

  if (!measurements.length) {
    throw new SpeedtestError('timeout', 'Tidak ada data unduhan yang cukup untuk diukur.')
  }
  const large = measurements.filter((m) => m.bytes >= 1_000_000)
  result.downloadMbps = percentile((large.length ? large : measurements).map((m) => m.mbps), 90)
  callbacks.onPartial?.({ downloadMbps: result.downloadMbps, downloadedBytes: result.downloadedBytes })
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
  const measurements: { bytes: number; mbps: number }[] = []
  let sizeIndex = 0
  let chunks = 0

  while (
    chunks < MAX_STAGE_CHUNKS &&
    performance.now() - phaseStart < STAGE_BUDGET_MS &&
    result.uploadedBytes < UPLOAD_DATA_CAP
  ) {
    if (signal.aborted) throw abortError()
    chunks += 1
    const size = UPLOAD_SIZES[sizeIndex]
    const remainingBudget = STAGE_BUDGET_MS - (performance.now() - phaseStart)
    const chunkTimeout = Math.min(Math.max(remainingBudget, 2_000) + 3_000, 10_000)
    const { signal: linked, isTimedOut, cleanup } = withTimeout(signal, chunkTimeout)
    let elapsed = 0
    try {
      const start = performance.now()
      const response = await fetch(`${ENDPOINT}/__up?r=${cacheBust()}`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: payload.slice(0, size),
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: linked,
      })
      elapsed = performance.now() - start
      await response.arrayBuffer().catch(() => undefined)
      if (!response.ok) throw new SpeedtestError('http', `Server pengujian membalas HTTP ${response.status}.`)
      result.server = readServerInfo(response.headers, result.server)
      result.uploadedBytes += size
    } catch (error) {
      const mapped = mapFetchError(error, signal, isTimedOut())
      if (mapped.kind === 'aborted') throw mapped
      if (measurements.length > 0) break
      throw mapped
    } finally {
      cleanup()
    }

    const transferMs = Math.max(elapsed - rtt, elapsed * 0.5)
    const mbps = (size * 8) / (transferMs / 1000) / 1e6
    measurements.push({ bytes: size, mbps })
    callbacks.onThroughput?.({ phase: 'upload', t: performance.now() - phaseStart, mbps })
    if (elapsed < 1_000 && sizeIndex < UPLOAD_SIZES.length - 1) sizeIndex += 1
  }

  if (!measurements.length) {
    throw new SpeedtestError('timeout', 'Tidak ada data unggahan yang cukup untuk diukur.')
  }
  const large = measurements.filter((m) => m.bytes >= 1_000_000)
  result.uploadMbps = percentile((large.length ? large : measurements).map((m) => m.mbps), 90)
  callbacks.onPartial?.({ uploadMbps: result.uploadMbps, uploadedBytes: result.uploadedBytes })
}

export function createEmptySpeedtestResult(): SpeedtestResult {
  return {
    pingMs: null,
    jitterMs: null,
    pingSamplesMs: [],
    downloadMbps: null,
    uploadMbps: null,
    downloadedBytes: 0,
    uploadedBytes: 0,
    server: { colo: null, country: null, city: null, asn: null },
    finishedAt: null,
  }
}

export async function runSpeedtest(signal: AbortSignal, callbacks: SpeedtestCallbacks = {}): Promise<SpeedtestResult> {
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
