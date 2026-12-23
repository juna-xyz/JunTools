import { tr } from '../locale'

/**
 * Opt-in client connection diagnostics:
 * 1. Local WebRTC ICE candidate inspection (zero STUN/TURN servers — strictly local).
 *    Verifies whether the browser hides your LAN IP behind mDNS `.local` obfuscation or exposes
 *    an RFC 1918 local address to web scripts.
 * 2. Optional Cloudflare `/cdn-cgi/trace` probe (only when explicitly clicked by the user) to
 *    report the genuine TLS version, HTTP version, and edge PoP observed for this browser.
 */

export interface WebRtcCandidateEntry {
  address: string
  kind: 'mdns' | 'private-ipv4' | 'ipv6' | 'other'
  protocol: string
}

export interface WebRtcCheckResult {
  supported: boolean
  status: 'protected-mdns' | 'local-ip-exposed' | 'none-emitted' | 'unsupported' | 'error'
  candidates: WebRtcCandidateEntry[]
  summary: string
}

const IPV4_PATTERN = /^(?:\d{1,3}\.){3}\d{1,3}$/

function classifyCandidateAddress(address: string): WebRtcCandidateEntry['kind'] {
  if (address.endsWith('.local')) return 'mdns'
  if (IPV4_PATTERN.test(address)) return 'private-ipv4'
  if (address.includes(':')) return 'ipv6'
  return 'other'
}

export async function runLocalWebRtcCheck(timeoutMs: number = 2_500): Promise<WebRtcCheckResult> {
  if (typeof window === 'undefined' || typeof RTCPeerConnection === 'undefined') {
    return {
      supported: false,
      status: 'unsupported',
      candidates: [],
      summary: tr('RTCPeerConnection tidak tersedia atau dinonaktifkan oleh browser Anda.', 'RTCPeerConnection is unavailable or disabled in your browser.'),
    }
  }

  let pc: RTCPeerConnection | null = null
  try {
    // Intentionally empty iceServers: NO STUN/TURN traffic leaves the device.
    pc = new RTCPeerConnection({ iceServers: [] })
    const seen = new Map<string, WebRtcCandidateEntry>()

    const done = new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, timeoutMs)
      if (!pc) {
        clearTimeout(timer)
        resolve()
        return
      }
      pc.onicecandidate = (event) => {
        if (!event.candidate) {
          clearTimeout(timer)
          resolve()
          return
        }
        const raw = event.candidate.candidate || ''
        // SDP candidate format: candidate:<foundation> <component> <protocol> <priority> <address> <port> typ <type> ...
        const tokens = raw.split(/\s+/)
        const protocol = (tokens[2] || 'udp').toUpperCase()
        const address = event.candidate.address || tokens[4] || ''
        if (address && !seen.has(`${protocol}:${address}`)) {
          seen.set(`${protocol}:${address}`, {
            address,
            kind: classifyCandidateAddress(address),
            protocol,
          })
        }
      }
      pc.onicegatheringstatechange = () => {
        if (pc?.iceGatheringState === 'complete') {
          clearTimeout(timer)
          resolve()
        }
      }
    })

    pc.createDataChannel('junnet-local-check')
    const offer = await pc.createOffer()
    await pc.setLocalDescription(offer)
    await done

    const candidates = [...seen.values()]
    const hasExposedIp = candidates.some((c) => c.kind === 'private-ipv4' || c.kind === 'ipv6')
    const hasMdns = candidates.some((c) => c.kind === 'mdns')

    if (candidates.length === 0) {
      return {
        supported: true,
        status: 'none-emitted',
        candidates,
        summary:
          tr('Tidak ada kandidat lokal yang dibocorkan (browser/ekstensi membatasi enumerasi host WebRTC).', 'No local candidates were exposed (the browser or an extension limits WebRTC host enumeration).'),
      }
    }
    if (hasExposedIp) {
      return {
        supported: true,
        status: 'local-ip-exposed',
        candidates,
        summary:
          tr('Browser mengekspos alamat IP lokal (LAN) melalui kandidat WebRTC tanpa mDNS obfuscation.', 'The browser exposes your local (LAN) IP address through WebRTC candidates, without mDNS obfuscation.'),
      }
    }
    if (hasMdns) {
      return {
        supported: true,
        status: 'protected-mdns',
        candidates,
        summary:
          tr('Terlindungi: browser mengganti IP lokal dengan nama acak mDNS (.local) sehingga alamat LAN Anda tidak terbaca skrip web.', 'Protected: the browser replaces the local IP with a random mDNS name (.local), so web scripts cannot read your LAN address.'),
      }
    }
    return {
      supported: true,
      status: 'none-emitted',
      candidates,
      summary: tr('Kandidat host tidak menyertakan alamat IP LAN secara langsung.', 'The host candidates do not contain a LAN IP address.'),
    }
  } catch (error) {
    return {
      supported: true,
      status: 'error',
      candidates: [],
      summary:
        error instanceof Error
          ? tr(`Pemeriksaan WebRTC gagal: ${error.message}`, `The WebRTC check failed: ${error.message}`)
          : tr('Pemeriksaan WebRTC diblokir oleh pengaturan privasi browser.', 'The WebRTC check is blocked by the browser privacy settings.'),
    }
  } finally {
    try {
      pc?.close()
    } catch {
      // Ignore cleanup errors
    }
  }
}

export interface CloudflareTraceInfo {
  tls: string | null
  http: string | null
  colo: string | null
  loc: string | null
  warp: string | null
  kex: string | null
}

/**
 * Opt-in probe to Cloudflare's public `/cdn-cgi/trace` endpoint (CORS `*`) so the Privacy
 * Inspector can report the real negotiated TLS version & HTTP protocol (browsers intentionally
 * omit the TLS version from JavaScript APIs).
 */
export async function fetchConnectionTrace(signal?: AbortSignal): Promise<CloudflareTraceInfo> {
  const response = await fetch('https://speed.cloudflare.com/cdn-cgi/trace', {
    mode: 'cors',
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal,
  })
  if (!response.ok) {
    throw new Error(tr(`Endpoint trace membalas HTTP ${response.status}.`, `The trace endpoint replied with HTTP ${response.status}.`))
  }
  const text = await response.text()
  const map = new Map<string, string>()
  for (const line of text.split('\n')) {
    const idx = line.indexOf('=')
    if (idx > 0) {
      map.set(line.slice(0, idx).trim(), line.slice(idx + 1).trim())
    }
  }
  return {
    tls: map.get('tls') ?? null,
    http: map.get('http') ?? null,
    colo: map.get('colo') ?? null,
    loc: map.get('loc') ?? null,
    warp: map.get('warp') ?? null,
    kex: map.get('kex') ?? null,
  }
}
