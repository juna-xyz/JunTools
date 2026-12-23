import type { LocalizedText } from './localized'

/**
 * Public DNS resolver catalog used by the DoH benchmark, the Network Optimizer presets, and the
 * OS script generator. Addresses and endpoints are the officially published values of each
 * provider.
 */

export type ResolverId = 'cloudflare' | 'cloudflare-security' | 'quad9' | 'google' | 'adguard'

export interface PublicResolver {
  id: ResolverId
  name: string
  /** Short note about the resolver's filtering policy. */
  policy: LocalizedText
  ipv4: readonly [string, string]
  ipv6: readonly [string, string]
  /** RFC 8484 DoH endpoint (GET `?dns=` wire-format). */
  doh: string
  /** DNS-over-TLS hostname — what Android "Private DNS" expects. */
  dot: string
  /**
   * Whether the DoH endpoint sends `Access-Control-Allow-Origin`. Without it the browser can
   * still time an opaque (`no-cors`) round-trip, but cannot read/verify the DNS answer.
   */
  corsReadable: boolean
}

export const PUBLIC_RESOLVERS: readonly PublicResolver[] = [
  {
    id: 'cloudflare',
    name: 'Cloudflare 1.1.1.1',
    policy: { id: 'Tanpa filter, fokus privasi', en: 'No filtering, privacy focused' },
    ipv4: ['1.1.1.1', '1.0.0.1'],
    ipv6: ['2606:4700:4700::1111', '2606:4700:4700::1001'],
    doh: 'https://cloudflare-dns.com/dns-query',
    dot: 'one.one.one.one',
    corsReadable: true,
  },
  {
    id: 'cloudflare-security',
    name: 'Cloudflare Security 1.1.1.2',
    policy: { id: 'Blokir malware', en: 'Blocks malware' },
    ipv4: ['1.1.1.2', '1.0.0.2'],
    ipv6: ['2606:4700:4700::1112', '2606:4700:4700::1002'],
    doh: 'https://security.cloudflare-dns.com/dns-query',
    dot: 'security.cloudflare-dns.com',
    corsReadable: true,
  },
  {
    id: 'quad9',
    name: 'Quad9 9.9.9.9',
    policy: { id: 'Blokir domain berbahaya', en: 'Blocks malicious domains' },
    ipv4: ['9.9.9.9', '149.112.112.112'],
    ipv6: ['2620:fe::fe', '2620:fe::9'],
    doh: 'https://dns.quad9.net/dns-query',
    dot: 'dns.quad9.net',
    // Quad9 sends ACAO on HTTP/2 but advertises `alt-svc: h3=":443"`, and its HTTP/3 (QUIC)
    // frontend omits `Access-Control-Allow-Origin`, breaking CORS fetch mid-benchmark in modern browsers.
    corsReadable: false,
  },
  {
    id: 'google',
    name: 'Google 8.8.8.8',
    policy: { id: 'Tanpa filter', en: 'No filtering' },
    ipv4: ['8.8.8.8', '8.8.4.4'],
    ipv6: ['2001:4860:4860::8888', '2001:4860:4860::8844'],
    doh: 'https://dns.google/dns-query',
    dot: 'dns.google',
    corsReadable: true,
  },
  {
    id: 'adguard',
    name: 'AdGuard DNS',
    policy: { id: 'Blokir iklan & pelacak', en: 'Blocks ads & trackers' },
    ipv4: ['94.140.14.14', '94.140.15.15'],
    ipv6: ['2a10:50c0::ad1:ff', '2a10:50c0::ad2:ff'],
    doh: 'https://dns.adguard-dns.com/dns-query',
    dot: 'dns.adguard-dns.com',
    corsReadable: false,
  },
] as const

export function getResolverById(id: string | null | undefined): PublicResolver | undefined {
  return PUBLIC_RESOLVERS.find((resolver) => resolver.id === id)
}
