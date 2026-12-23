import type { LocalizedText } from './localized'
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

export const COEP_RESTRICTED_MESSAGE: LocalizedText = {
  id: 'Resolver ini tidak menyertakan header CORS/CORP untuk mode crossOriginIsolated, sehingga tidak diuji. Resolver tetap tersedia di Network Optimizer.',
  en: 'This resolver does not send CORS/CORP headers for crossOriginIsolated mode, so it is not tested. It stays available in Network Optimizer.',
}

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
  /** DNS RCODE from the parsed answers (only when CORS-readable). 0 = every answer was NOERROR. */
  rcode: number | null
  answerCount: number | null
  error?: LocalizedText
}

/** A resolver without CORS headers cannot be contacted at all from a cross-origin isolated page. */
function isTestable(resolver: PublicResolver): boolean {
  return resolver.corsReadable || !isCrossOriginIsolatedEnv()
}

/** Hosts that a DoH benchmark in this browser sends queries to, for the consent text. */
export function getBenchmarkedDohHosts(): string[] {
  return PUBLIC_RESOLVERS.filter(isTestable).map((resolver) => new URL(resolver.doh).host)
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

class DohResponseError extends Error {
  readonly text: LocalizedText
  constructor(text: LocalizedText) {
    super(text.en)
    this.text = text
  }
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
      if (!response.ok) {
        throw new DohResponseError({
          id: `Resolver membalas HTTP ${response.status}.`,
          en: `The resolver replied with HTTP ${response.status}.`,
        })
      }
      const header = parseDnsHeader(body)
      if (!header || header.id !== id) {
        throw new DohResponseError({ id: 'Respons DNS tidak valid.', en: 'Invalid DNS response.' })
      }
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
      }
      throw corsErr
    }
  } finally {
    cleanup()
  }
}

function describeFetchError(error: unknown): LocalizedText {
  if (error instanceof DohResponseError) return error.text
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return {
      id: 'Timeout: resolver tidak merespons dalam 6 detik.',
      en: 'Timeout: the resolver did not respond within 6 seconds.',
    }
  }
  if (error instanceof DOMException && error.name === 'AbortError') {
    return { id: 'Dihentikan.', en: 'Stopped.' }
  }
  return {
    id: 'Permintaan diblokir (CORS/CORP, adblocker, firewall, atau jaringan offline).',
    en: 'Request blocked (CORS/CORP, ad blocker, firewall, or offline network).',
  }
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
  if (!isTestable(resolver)) return { ...base, status: 'unsupported' }
  try {
    // Warm-up: establishes TLS + HTTP/2 connection so it is not counted against the resolver
    await timedQuery(resolver, signal)
    const replies: Array<Awaited<ReturnType<typeof timedQuery>>> = []
    for (let i = 0; i < samples; i += 1) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      const reply = await timedQuery(resolver, signal)
      replies.push(reply)
      base.samplesMs.push(reply.ms)
    }
    const total = base.samplesMs.reduce((sum, value) => sum + value, 0)
    // One refused or failed answer is enough to report the resolver as not answering correctly
    const reported = replies.find((reply) => reply.rcode) ?? replies[replies.length - 1]
    return {
      ...base,
      status: replies.some((reply) => reply.opaque) ? 'opaque' : 'ok',
      averageMs: total / base.samplesMs.length,
      minMs: Math.min(...base.samplesMs),
      rcode: reported.rcode,
      answerCount: reported.answerCount,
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
    // Stopped halfway through this resolver: it was not measured
    if (signal?.aborted) break
    results.push(result)
    onResult(result)
  }
  return results
}

/**
 * Fastest resolver that really answered the query. A round trip that cannot be read (opaque) only
 * counts when no readable answer exists.
 */
export function pickFastestResolver(results: readonly DohResult[]): DohResult | null {
  const verified = results.filter(
    (result) => result.status === 'ok' && result.rcode === 0 && (result.answerCount ?? 0) > 0,
  )
  const valid = verified.length ? verified : results.filter((result) => result.status === 'opaque')
  if (!valid.length) return null
  return valid.reduce((best, current) => ((current.averageMs ?? Infinity) < (best.averageMs ?? Infinity) ? current : best))
}
