import { PUBLIC_RESOLVERS, type PublicResolver, type ResolverId } from './resolvers'

/**
 * Real DNS-over-HTTPS latency benchmark (RFC 8484 GET, `application/dns-message`).
 *
 * Each resolver receives 1 warm-up query (TLS/H2 connection setup is excluded from the score)
 * followed by N timed queries measured with `performance.now()`. Every query uses a random DNS
 * message ID so the URL is unique and cannot be served from an HTTP cache.
 */

export const DOH_TIMED_SAMPLES = 3
const DOH_QUERY_NAME = 'example.com'
const DOH_TIMEOUT_MS = 6_000

export const COEP_RESTRICTED_MESSAGE =
  'Resolver tidak menyertakan header CORS/CORP untuk mode crossOriginIsolated, namun tetap tersedia di Network Optimizer.'

export type DohStatus = 'ok' | 'opaque' | 'unsupported' | 'error'

function isCrossOriginIsolatedEnv(): boolean {
  return typeof self !== 'undefined' && self.crossOriginIsolated === true
}

export interface DohResult {
  resolverId: ResolverId
  status: DohStatus
  /** Individual timed samples in ms (excludes warm-up). */
  samplesMs: number[]
  averageMs: number | null
  minMs: number | null
  /** DNS RCODE from the parsed answer (only when CORS-readable). 0 = NOERROR. */
  rcode: number | null
  answerCount: number | null
  error?: string
}

export function isCoepRestrictedDohResult(result: DohResult): boolean {
  if (result.status === 'unsupported') return true
  if (result.status === 'error' && typeof result.error === 'string') {
    return /CORS\/CORP/i.test(result.error) && /crossOriginIsolated|COEP/i.test(result.error)
  }
  return false
}

/** Encodes a minimal DNS query message for `name` / type A (RFC 1035 §4). */
export function buildDnsQuery(name: string, id: number): Uint8Array {
  const labels = name.split('.').filter(Boolean)
  const qnameLength = labels.reduce((sum, label) => sum + 1 + label.length, 0) + 1
  const message = new Uint8Array(12 + qnameLength + 4)
  const view = new DataView(message.buffer)
  view.setUint16(0, id & 0xffff)
  view.setUint16(2, 0x0100) // RD = 1
  view.setUint16(4, 1) // QDCOUNT
  let offset = 12
  for (const label of labels) {
    message[offset] = label.length
    offset += 1
    for (let i = 0; i < label.length; i += 1) {
      message[offset] = label.charCodeAt(i) & 0x7f
      offset += 1
    }
  }
  message[offset] = 0
  offset += 1
  view.setUint16(offset, 1) // QTYPE A
  view.setUint16(offset + 2, 1) // QCLASS IN
  return message
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function parseDnsHeader(buffer: ArrayBuffer): { id: number; rcode: number; answerCount: number } | null {
  if (buffer.byteLength < 12) return null
  const view = new DataView(buffer)
  const flags = view.getUint16(2)
  const isResponse = (flags & 0x8000) !== 0
  if (!isResponse) return null
  return { id: view.getUint16(0), rcode: flags & 0x000f, answerCount: view.getUint16(6) }
}

function randomDnsId(): number {
  const buf = new Uint16Array(1)
  crypto.getRandomValues(buf)
  return buf[0]
}

function linkAbort(parent: AbortSignal | undefined, timeoutMs: number): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), timeoutMs)
  const onParentAbort = () => controller.abort(parent?.reason)
  if (parent) {
    if (parent.aborted) controller.abort(parent.reason)
    else parent.addEventListener('abort', onParentAbort, { once: true })
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer)
      parent?.removeEventListener('abort', onParentAbort)
    },
  }
}

async function timedQuery(
  resolver: PublicResolver,
  signal?: AbortSignal,
): Promise<{ ms: number; rcode: number | null; answerCount: number | null; opaque: boolean }> {
  const id = randomDnsId()
  const url = `${resolver.doh}?dns=${toBase64Url(buildDnsQuery(DOH_QUERY_NAME, id))}`
  const { signal: linked, cleanup } = linkAbort(signal, DOH_TIMEOUT_MS)
  try {
    const start = performance.now()
    try {
      const response = await fetch(url, {
        method: 'GET',
        mode: 'cors',
        headers: { Accept: 'application/dns-message' },
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: linked,
      })
      const body = await response.arrayBuffer()
      const ms = performance.now() - start
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const header = parseDnsHeader(body)
      if (!header || header.id !== id) throw new Error('Respons DNS tidak valid')
      return { ms, rcode: header.rcode, answerCount: header.answerCount, opaque: false }
    } catch (corsErr) {
      // Only fall back to no-cors opaque RTT timing when the resolver is known not to emit CORS
      // headers AND we are not failing under strict abort/timeout.
      if (
        !resolver.corsReadable &&
        !isCrossOriginIsolatedEnv() &&
        corsErr instanceof TypeError &&
        !linked.aborted
      ) {
        const opaqueStart = performance.now()
        try {
          await fetch(url, {
            method: 'GET',
            mode: 'no-cors',
            cache: 'no-store',
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            signal: linked,
          })
          const ms = performance.now() - opaqueStart
          return { ms, rcode: null, answerCount: null, opaque: true }
        } catch (opaqueErr) {
          if (isCrossOriginIsolatedEnv()) {
            throw new Error(COEP_RESTRICTED_MESSAGE)
          }
          throw opaqueErr
        }
      }
      throw corsErr
    }
  } finally {
    cleanup()
  }
}

export function describeFetchError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'TimeoutError') return 'Timeout — resolver tidak merespons dalam 6 detik.'
    if (error.name === 'AbortError') return 'Dihentikan.'
  }
  if (error instanceof TypeError) {
    return 'Permintaan diblokir (CORS/CORP, adblocker, firewall, atau jaringan offline).'
  }
  return error instanceof Error ? error.message : 'Kesalahan tidak dikenal.'
}

export async function benchmarkResolver(
  resolver: PublicResolver,
  signal?: AbortSignal,
  samples: number = DOH_TIMED_SAMPLES,
): Promise<DohResult> {
  const base: DohResult = {
    resolverId: resolver.id,
    status: 'error',
    samplesMs: [],
    averageMs: null,
    minMs: null,
    rcode: null,
    answerCount: null,
  }
  if (isCrossOriginIsolatedEnv() && !resolver.corsReadable) {
    return {
      ...base,
      status: 'unsupported',
      error: COEP_RESTRICTED_MESSAGE,
    }
  }
  try {
    // Warm-up: establishes TLS + HTTP/2 connection so it is not counted against the resolver
    await timedQuery(resolver, signal)
    let last: Awaited<ReturnType<typeof timedQuery>> | null = null
    for (let i = 0; i < samples; i += 1) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      last = await timedQuery(resolver, signal)
      base.samplesMs.push(last.ms)
    }
    const total = base.samplesMs.reduce((sum, value) => sum + value, 0)
    return {
      ...base,
      status: last?.opaque ? 'opaque' : 'ok',
      averageMs: total / base.samplesMs.length,
      minMs: Math.min(...base.samplesMs),
      rcode: last?.rcode ?? null,
      answerCount: last?.answerCount ?? null,
    }
  } catch (error) {
    return { ...base, status: 'error', error: describeFetchError(error) }
  }
}

/** Benchmarks resolvers sequentially (parallel runs would contend for bandwidth and skew RTT). */
export async function benchmarkAllResolvers(
  onResult: (result: DohResult) => void,
  signal?: AbortSignal,
  resolvers: readonly PublicResolver[] = PUBLIC_RESOLVERS,
): Promise<DohResult[]> {
  const results: DohResult[] = []
  for (const resolver of resolvers) {
    if (signal?.aborted) break
    const result = await benchmarkResolver(resolver, signal)
    results.push(result)
    onResult(result)
  }
  return results
}

/** Returns the fastest successful resolver (verified answers preferred, opaque allowed). */
export function pickFastestResolver(results: readonly DohResult[]): DohResult | null {
  const valid = results.filter(
    (result) => (result.status === 'ok' || result.status === 'opaque') && result.averageMs !== null,
  )
  if (!valid.length) return null
  return valid.reduce((best, current) => ((current.averageMs ?? Infinity) < (best.averageMs ?? Infinity) ? current : best))
}
