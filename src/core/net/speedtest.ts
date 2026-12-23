import type { LocalizedText } from './localized'

/**
 * Real browser speed test against Cloudflare's public measurement endpoints
 * (`speed.cloudflare.com/__down` & `__up`, CORS `*`, Timing-Allow-Origin `*`).
 *
 * Methodology:
 * - **Latency**: 1 warm-up + 20 `__down?bytes=0` requests on a warm connection. Each sample is
 *   "fetch → response headers" minus the server processing time that Cloudflare reports in the
 *   `Server-Timing` header (largest `dur`, conservative). Result = median.
 * - **Jitter**: mean absolute difference between consecutive latency samples.
 * - **Download**: growing payloads (250 kB → 25 MB) streamed for at most 14 s and cut into slices of
 *   at least 250 ms. **Upload**: growing incompressible random payloads POSTed to `__up`, one slice
 *   per payload, with 1 RTT taken off because the answer has to travel back.
 * - **Average** = all scored bits divided by all scored time, so a stall weighs as much as it lasted.
 *   **Max / Min** = the fastest and slowest slice. The first slice (TCP slow start) is left out once
 *   there are at least 4. A payload that finishes in under 40 ms mostly measures latency, so it only
 *   counts when no payload took longer.
 */

const ENDPOINT = 'https://speed.cloudflare.com'

export const PING_SAMPLES = 20
export const SPEEDTEST_STAGE_BUDGET_MS = 14_000
const DOWNLOAD_SIZES = [250_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000] as const
const UPLOAD_SIZES = [250_000, 1_000_000, 2_000_000, 4_000_000, 6_000_000] as const
const MAX_STAGE_CHUNKS = 32
const DOWNLOAD_DATA_CAP = 200_000_000
const UPLOAD_DATA_CAP = 60_000_000
/** Most data one run can move, in MB. Shown to the user before the test starts. */
export const SPEEDTEST_MAX_DATA_MB = (DOWNLOAD_DATA_CAP + UPLOAD_DATA_CAP) / 1_000_000
const PING_TIMEOUT_MS = 4_000
const MIN_PING_SAMPLES = 3
const MAX_PING_FAILURES = 4
const MIN_SCORED_TRANSFER_MS = 40
const LIVE_SAMPLE_INTERVAL_MS = 250

export type SpeedtestPhase = 'idle' | 'latency' | 'download' | 'upload' | 'done' | 'error' | 'stopped'

export interface ThroughputSample {
  phase: 'download' | 'upload'
  /** ms since phase start */
  t: number
  mbps: number
}

/** Bytes moved during one measured stretch of time. */
export interface TransferSlice {
  bytes: number
  ms: number
}

export interface SpeedMetricStats {
  averageMbps: number
  maxMbps: number
  minMbps: number
  sampleCount: number
}

export interface SpeedtestServerInfo {
  colo: string | null
  city: string | null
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
  /** `count` = samples measured so far; a request that failed is not counted. */
  onLatencySample?: (ms: number, count: number) => void
  onThroughput?: (sample: ThroughputSample) => void
  onPartial?: (partial: Partial<SpeedtestResult>) => void
}

export class SpeedtestError extends Error {
  readonly kind: 'blocked' | 'offline' | 'timeout' | 'http' | 'aborted'
  readonly text: LocalizedText
  constructor(kind: SpeedtestError['kind'], text: LocalizedText) {
    super(text.en)
    this.name = 'SpeedtestError'
    this.kind = kind
    this.text = text
  }
}

export function median(values: readonly number[]): number {
  if (!values.length) return NaN
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export function computeJitter(samples: readonly number[]): number {
  if (samples.length < 2) return NaN
  let total = 0
  for (let i = 1; i < samples.length; i += 1) total += Math.abs(samples[i] - samples[i - 1])
  return total / (samples.length - 1)
}

function toMbps(slice: TransferSlice): number {
  return (slice.bytes * 8) / (slice.ms * 1_000)
}

/**
 * Average (time-weighted), Max and Min of the measured slices. Slices without data are kept: they
 * are the time the connection stood still. Drops the first (TCP slow-start) slice when ≥ 4 exist.
 */
export function computeSpeedStats(slices: readonly TransferSlice[]): SpeedMetricStats | null {
  const scored = slices.length >= 4 ? slices.slice(1) : slices
  const totalBytes = scored.reduce((sum, slice) => sum + slice.bytes, 0)
  const totalMs = scored.reduce((sum, slice) => sum + slice.ms, 0)
  if (totalBytes <= 0 || totalMs <= 0) return null
  const rates = scored.map(toMbps)
  return {
    averageMbps: toMbps({ bytes: totalBytes, ms: totalMs }),
    maxMbps: Math.max(...rates),
    minMbps: Math.min(...rates),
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
  return new SpeedtestError('aborted', { id: 'Pengujian dihentikan.', en: 'Test stopped.' })
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw abortError()
}

function httpError(status: number): SpeedtestError {
  return new SpeedtestError(
    'http',
    status === 429
      ? {
          id: 'Cloudflare sedang membatasi jumlah permintaan dari jaringan ini (HTTP 429). Tunggu beberapa menit lalu ulangi.',
          en: 'Cloudflare is limiting requests from this network (HTTP 429). Wait a few minutes, then try again.',
        }
      : {
          id: `Server pengujian membalas HTTP ${status}.`,
          en: `The test server replied with HTTP ${status}.`,
        },
  )
}

function mapFetchError(error: unknown, signal: AbortSignal, timedOut: boolean = false): SpeedtestError {
  if (error instanceof SpeedtestError) return error
  if (signal.aborted) return abortError()
  if (timedOut || (error instanceof DOMException && error.name === 'TimeoutError')) {
    return new SpeedtestError('timeout', {
      id: 'Server pengujian tidak merespons tepat waktu. Koneksi sangat lambat atau tidak stabil.',
      en: 'The test server did not respond in time. The connection is very slow or unstable.',
    })
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return new SpeedtestError('offline', {
      id: 'Perangkat sedang offline. Sambungkan ke jaringan lalu ulangi.',
      en: 'This device is offline. Connect to a network, then try again.',
    })
  }
  return new SpeedtestError('blocked', {
    id: 'Tidak dapat menghubungi speed.cloudflare.com. Permintaan kemungkinan diblokir oleh adblocker/ekstensi privasi, filter DNS/firewall jaringan (kantor, kampus, ISP), atau pembatasan sementara (rate limit) Cloudflare. Angka yang tidak terukur tidak ditampilkan karena JunTools tidak memalsukan hasil.',
    en: 'Could not reach speed.cloudflare.com. An ad blocker/privacy extension, a DNS filter/firewall on the network (office, campus, ISP) or a temporary Cloudflare rate limit is probably blocking the request. Values that were not measured stay empty because JunTools never makes up results.',
  })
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
    city: headers.get('cf-meta-city') ?? previous.city,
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
    throwIfAborted(signal)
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
      if (!response.ok) throw httpError(response.status)
      result.server = readServerInfo(response.headers, result.server)
      if (i < 0) continue
      const serverMs = parseServerTimingMs(response.headers.get('server-timing'))
      const raw = headersAt - start
      // A server time longer than the whole round trip cannot be right, so it is not subtracted
      const rtt = serverMs < raw ? raw - serverMs : raw
      samples.push(rtt)
      callbacks.onLatencySample?.(rtt, samples.length)
    } catch (error) {
      const mapped = mapFetchError(error, signal, isTimedOut())
      if (mapped.kind === 'aborted' || mapped.kind === 'offline' || mapped.kind === 'http') {
        throw mapped
      }
      failures += 1
      lastError = mapped
      // Keep what a lossy connection did answer; too few samples are rejected below
      if (failures >= MAX_PING_FAILURES || (samples.length === 0 && failures >= 2)) break
    } finally {
      cleanup()
    }
  }
  if (samples.length < MIN_PING_SAMPLES) {
    throw (
      lastError ??
      new SpeedtestError('timeout', {
        id: 'Sampel ping tidak mencukupi untuk diukur.',
        en: 'Not enough ping samples to measure.',
      })
    )
  }
  result.pingSamplesMs = samples
  result.pingMs = median(samples)
  result.jitterMs = computeJitter(samples)
  callbacks.onPartial?.({
    pingMs: result.pingMs,
    jitterMs: result.jitterMs,
    pingSamplesMs: samples,
    server: result.server,
  })
}

async function measureDownload(
  signal: AbortSignal,
  result: SpeedtestResult,
  callbacks: SpeedtestCallbacks,
): Promise<void> {
  const phaseStart = performance.now()
  const slices: TransferSlice[] = []
  /** Longest payload that was over too quickly to score. */
  let tooShort: TransferSlice | null = null
  let sizeIndex = 0

  const addSlice = (slice: TransferSlice) => {
    slices.push(slice)
    const t = performance.now() - phaseStart
    const stats = computeSpeedStats(slices)
    callbacks.onThroughput?.({ phase: 'download', t, mbps: toMbps(slice) })
    callbacks.onPartial?.({
      downloadStats: stats,
      downloadMbps: stats?.averageMbps ?? null,
      downloadedBytes: result.downloadedBytes,
      downloadDurationMs: Math.round(t),
    })
  }

  for (let chunks = 0; chunks < MAX_STAGE_CHUNKS; chunks += 1) {
    throwIfAborted(signal)
    const remainingMs = SPEEDTEST_STAGE_BUDGET_MS - (performance.now() - phaseStart)
    const size = Math.min(DOWNLOAD_SIZES[sizeIndex], DOWNLOAD_DATA_CAP - result.downloadedBytes)
    if (remainingMs <= 0 || size < DOWNLOAD_SIZES[0]) break
    // The request is cut off when the sampling window ends
    const { signal: linked, isTimedOut, cleanup } = withTimeout(signal, remainingMs)
    let received = 0
    let headersAt = 0
    let sliceStart = 0
    let sliceBytes = 0
    let endedEarly = false
    try {
      const response = await fetch(`${ENDPOINT}/__down?bytes=${size}&r=${cacheBust()}`, {
        mode: 'cors',
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: linked,
      })
      if (!response.ok || !response.body) throw httpError(response.status)
      headersAt = performance.now()
      sliceStart = headersAt
      result.server = readServerInfo(response.headers, result.server)
      const reader = response.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        received += value.byteLength
        sliceBytes += value.byteLength
        result.downloadedBytes += value.byteLength
        const now = performance.now()
        if (now - sliceStart >= LIVE_SAMPLE_INTERVAL_MS) {
          addSlice({ bytes: sliceBytes, ms: now - sliceStart })
          sliceStart = now
          sliceBytes = 0
        }
      }
    } catch (error) {
      const mapped = mapFetchError(error, signal, isTimedOut())
      if (mapped.kind === 'aborted') throw mapped
      if (slices.length === 0 && !(mapped.kind === 'timeout' && received > 0)) throw mapped
      endedEarly = true
    } finally {
      cleanup()
    }

    const endedAt = performance.now()
    const bodyMs = headersAt > 0 ? endedAt - headersAt : 0
    if (headersAt > 0) {
      const tailMs = endedAt - sliceStart
      if (sliceStart === headersAt && received > 0) {
        // Too short to be sliced above
        const whole = { bytes: received, ms: bodyMs }
        if (bodyMs >= MIN_SCORED_TRANSFER_MS) addSlice(whole)
        else if (!tooShort || bodyMs > tooShort.ms) tooShort = whole
      } else if (endedEarly && tailMs >= LIVE_SAMPLE_INTERVAL_MS) {
        // The connection stood still until the window ended
        addSlice({ bytes: sliceBytes, ms: tailMs })
      }
    }
    if (endedEarly) break
    if (bodyMs < 1_000 && sizeIndex < DOWNLOAD_SIZES.length - 1) sizeIndex += 1
  }
  throwIfAborted(signal)

  if (slices.length === 0 && tooShort && tooShort.ms > 0) addSlice(tooShort)
  const stats = computeSpeedStats(slices)
  if (!stats) {
    throw new SpeedtestError('timeout', {
      id: 'Tidak ada data unduhan yang cukup untuk diukur.',
      en: 'Not enough download data to measure.',
    })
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
  const slices: TransferSlice[] = []
  /** Longest payload that was over too quickly to score. */
  let tooShort: TransferSlice | null = null
  let sizeIndex = 0

  const addSlice = (slice: TransferSlice) => {
    slices.push(slice)
    const t = performance.now() - phaseStart
    const stats = computeSpeedStats(slices)
    callbacks.onThroughput?.({ phase: 'upload', t, mbps: toMbps(slice) })
    callbacks.onPartial?.({
      uploadStats: stats,
      uploadMbps: stats?.averageMbps ?? null,
      uploadedBytes: result.uploadedBytes,
      uploadDurationMs: Math.round(t),
    })
  }

  for (let chunks = 0; chunks < MAX_STAGE_CHUNKS; chunks += 1) {
    throwIfAborted(signal)
    const remainingMs = SPEEDTEST_STAGE_BUDGET_MS - (performance.now() - phaseStart)
    const size = Math.min(UPLOAD_SIZES[sizeIndex], UPLOAD_DATA_CAP - result.uploadedBytes)
    if (remainingMs <= 0 || size < UPLOAD_SIZES[0]) break
    const chunkTimeout = Math.min(Math.max(remainingMs, 2_000) + 3_000, 10_000)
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
      if (!response.ok) throw httpError(response.status)
      result.server = readServerInfo(response.headers, result.server)
      result.uploadedBytes += size
    } catch (error) {
      const mapped = mapFetchError(error, signal, isTimedOut())
      if (mapped.kind === 'aborted') throw mapped
      if (slices.length > 0) break
      throw mapped
    } finally {
      cleanup()
    }

    const slice = { bytes: size, ms: elapsed - rtt }
    if (slice.ms >= MIN_SCORED_TRANSFER_MS) addSlice(slice)
    else if (!tooShort || slice.ms > tooShort.ms) tooShort = slice

    if (elapsed < 900 && sizeIndex < UPLOAD_SIZES.length - 1) {
      sizeIndex += 1
    } else if (elapsed > 4_000 && sizeIndex > 0) {
      sizeIndex -= 1
    }
  }
  throwIfAborted(signal)

  if (slices.length === 0 && tooShort && tooShort.ms > 0) addSlice(tooShort)
  const stats = computeSpeedStats(slices)
  if (!stats) {
    throw new SpeedtestError('timeout', {
      id: 'Tidak ada data unggahan yang cukup untuk diukur.',
      en: 'Not enough upload data to measure.',
    })
  }

  result.uploadDurationMs = Math.round(performance.now() - phaseStart)
  result.uploadStats = stats
  result.uploadMbps = stats.averageMbps
  callbacks.onPartial?.({
    uploadMbps: result.uploadMbps,
    uploadStats: result.uploadStats,
    uploadDurationMs: result.uploadDurationMs,
    uploadedBytes: result.uploadedBytes,
    server: result.server,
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
    server: { colo: null, city: null },
    finishedAt: null,
  }
}

export async function runSpeedtest(
  signal: AbortSignal,
  callbacks: SpeedtestCallbacks = {},
): Promise<SpeedtestResult> {
  const result = createEmptySpeedtestResult()
  throwIfAborted(signal)
  callbacks.onPhase?.('latency')
  await measureLatency(signal, result, callbacks)
  throwIfAborted(signal)
  callbacks.onPhase?.('download')
  await measureDownload(signal, result, callbacks)
  callbacks.onPhase?.('upload')
  await measureUpload(signal, result, callbacks)
  result.finishedAt = Date.now()
  callbacks.onPhase?.('done')
  return result
}
