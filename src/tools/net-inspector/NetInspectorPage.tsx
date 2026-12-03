import {
  AlertTriangle,
  Binary,
  Check,
  Copy,
  Eye,
  Lock,
  Network,
  Radio,
  ShieldCheck,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { calculateIpv4Cidr } from '../../core/net/cidr'
import { collectDeviceProfile } from '../../core/net/device-profile'
import {
  fetchConnectionTrace,
  runLocalWebRtcCheck,
  type CloudflareTraceInfo,
  type WebRtcCheckResult,
} from '../../core/net/webrtc-check'
import {
  ConsentPanel,
  JunNetContextStrip,
  JunNetSubNav,
} from '../junnet/ConsentPanel'
import { useJunNetConsent } from '../junnet/consent-store'

const CIDR_EXAMPLES = [
  '192.168.1.10/24',
  '10.0.0.0/8',
  '172.16.42.5/20',
  '198.51.100.2/31',
  '203.0.113.9/32',
] as const

function formatInt(value: number): string {
  return value.toLocaleString('id-ID')
}

export default function NetInspectorPage() {
  const consent = useJunNetConsent()
  const [device] = useState(() => collectDeviceProfile())

  const [cidrInput, setCidrInput] = useState('192.168.1.10/24')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const [webrtcRunning, setWebrtcRunning] = useState(false)
  const [webrtcResult, setWebrtcResult] = useState<WebRtcCheckResult | null>(null)

  const [traceRunning, setTraceRunning] = useState(false)
  const [traceInfo, setTraceInfo] = useState<CloudflareTraceInfo | null>(null)
  const [traceError, setTraceError] = useState<string | null>(null)
  const traceAbortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    document.title = 'Subnet/CIDR & Client Privacy Inspector — JunNet | JunTools'
    return () => {
      traceAbortRef.current?.abort()
    }
  }, [])

  const cidrOutcome = useMemo(() => calculateIpv4Cidr(cidrInput), [cidrInput])

  const handleRunWebRtc = async () => {
    setWebrtcRunning(true)
    try {
      const res = await runLocalWebRtcCheck()
      setWebrtcResult(res)
    } finally {
      setWebrtcRunning(false)
    }
  }

  const handleRunTrace = async () => {
    traceAbortRef.current?.abort()
    const controller = new AbortController()
    traceAbortRef.current = controller
    setTraceRunning(true)
    setTraceError(null)
    try {
      const info = await fetchConnectionTrace(controller.signal)
      setTraceInfo(info)
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setTraceError(
          error instanceof Error
            ? `Gagal menghubungi endpoint trace (${error.message}). Kemungkinan diblokir adblocker/firewall atau offline.`
            : 'Gagal menghubungi endpoint trace.',
        )
      }
    } finally {
      setTraceRunning(false)
      if (traceAbortRef.current === controller) {
        traceAbortRef.current = null
      }
    }
  }

  const copySummary = async () => {
    if (!cidrOutcome.ok) return
    const d = cidrOutcome.data
    const text = [
      `CIDR: ${d.inputIp}/${d.prefix}`,
      `Network: ${d.networkAddress}`,
      `Broadcast: ${d.broadcastAddress}`,
      `Host Range: ${d.firstUsableHost} - ${d.lastUsableHost}`,
      `Usable Hosts: ${d.usableHosts} (Total: ${d.totalAddresses})`,
      `Subnet Mask: ${d.subnetMask}`,
      `Wildcard Mask: ${d.wildcardMask}`,
      `Scope: ${d.addressScope}`,
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey('cidr')
      setTimeout(() => setCopiedKey((c) => (c === 'cidr' ? null : c)), 2000)
    } catch {
      // ignore
    }
  }

  const privacyRows: ReadonlyArray<{ label: string; value: string; testId?: string }> = [
    {
      label: 'Secure Context (HTTPS/TLS)',
      value: device.isSecureContext
        ? `Aktif (${device.protocol.replace(':', '').toUpperCase()})`
        : `Tidak aman (${device.protocol.replace(':', '').toUpperCase()})`,
      testId: 'privacy-secure-context',
    },
    {
      label: 'Versi TLS / HTTP (Browser JS)',
      value: traceInfo
        ? `${traceInfo.tls ?? '—'} · ${traceInfo.http ?? '—'} (via Cloudflare Edge ${traceInfo.colo ?? '—'})`
        : 'Disembunyikan oleh sandbox browser (klik Verifikasi TLS di bawah jika ingin uji opt-in)',
    },
    {
      label: 'Network Information API',
      value: device.connection.supported
        ? [
            device.connection.effectiveType ? `effectiveType=${device.connection.effectiveType}` : null,
            device.connection.type ? `type=${device.connection.type}` : null,
            device.connection.downlinkMbps !== null ? `downlink≈${device.connection.downlinkMbps} Mbps` : null,
            device.connection.rttMs !== null ? `rtt≈${device.connection.rttMs} ms` : null,
            device.connection.saveData !== null ? `saveData=${device.connection.saveData ? 'on' : 'off'}` : null,
          ]
            .filter(Boolean)
            .join(' · ') || 'Didukung (nilai belum tersedia)'
        : 'Tidak diekspos browser (normal di Safari / Firefox)',
      testId: 'privacy-network-info',
    },
    {
      label: 'OS & Platform',
      value: `${device.osLabel} (${device.uaChPlatform ?? device.platform})`,
    },
    {
      label: 'Browser & Client Hints',
      value: device.uaChBrands ? `${device.browser} · ${device.uaChBrands}` : device.browser,
    },
    {
      label: 'User-Agent',
      value: device.userAgent || 'Tidak diekspos',
      testId: 'privacy-user-agent',
    },
    {
      label: 'Timezone & Bahasa',
      value: `${device.timeZone} · ${device.languages.length ? device.languages.join(', ') : device.language}`,
      testId: 'privacy-timezone',
    },
    {
      label: 'Hardware & Layar',
      value: [
        device.hardwareConcurrency !== null ? `${device.hardwareConcurrency} core` : 'core: tidak diekspos',
        device.deviceMemoryGb !== null ? `~${device.deviceMemoryGb} GB RAM` : 'RAM: tidak diekspos',
        `${device.screenWidth}×${device.screenHeight} @${device.devicePixelRatio}x`,
      ].join(' · '),
    },
    {
      label: 'Sinyal Privasi Browser',
      value: [
        `Cookies=${device.cookieEnabled ? 'aktif' : 'nonaktif'}`,
        `DNT=${device.doNotTrack ?? 'tidak diatur'}`,
        `GPC=${device.globalPrivacyControl === null ? 'tidak didukung' : device.globalPrivacyControl ? 'aktif' : 'nonaktif'}`,
      ].join(' · '),
    },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="animate-enter-up flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] text-[#38BDF8]">
            <span>JunNet</span>
            <span className="text-[#71717A]">/</span>
            <span className="text-[#A1A1AA]">Subnet &amp; Privacy Diagnostics</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#F4F4F5] sm:text-2xl">
            Subnet / CIDR Calculator &amp; Client Privacy Inspector
          </h1>
          <p className="max-w-2xl text-sm text-[#A1A1AA]">
            Kalkulator IPv4 CIDR real-time lengkap dengan representasi biner 32-bit, serta inspeksi
            transparan atas metadata koneksi &amp; jejak privasi yang diekspos browser Anda.
          </p>
        </div>
        <JunNetSubNav />
      </header>

      {!consent.granted ? (
        <ConsentPanel toolPurpose="Subnet/CIDR Calculator berjalan 100% offline di memori. Privacy Inspector membaca metadata lokal browser (UA, timezone, Network Info API) dan menyediakan uji opt-in WebRTC lokal serta verifikasi TLS." />
      ) : (
        <div className="space-y-6">
          <JunNetContextStrip />

          {/* Section 1: IPv4 CIDR / Subnet Calculator */}
          <section
            aria-labelledby="cidr-section-heading"
            className="space-y-4 rounded-lg border border-white/[0.08] bg-[#111216] p-4 sm:p-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2
                  id="cidr-section-heading"
                  className="flex items-center gap-2 text-base font-semibold text-[#F4F4F5]"
                >
                  <Network className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                  <span>Kalkulator Subnet / CIDR IPv4 Real-Time</span>
                </h2>
                <p className="mt-0.5 text-xs text-[#A1A1AA]">
                  Masukkan notasi IPv4 CIDR (mis. <span className="font-mono text-[#F4F4F5]">192.168.1.10/24</span>) untuk menghitung rentang host, mask, wildcard, dan bit biner.
                </p>
              </div>

              <button
                type="button"
                disabled={!cidrOutcome.ok}
                onClick={copySummary}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-md border border-white/[0.12] bg-[#17191F] px-3.5 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-white/[0.24] disabled:opacity-40 sm:min-h-[34px]"
              >
                {copiedKey === 'cidr' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" strokeWidth={1.75} aria-hidden="true" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>Salin Ringkasan</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <label className="flex-1">
                <span className="sr-only">Alamat IPv4 dan Prefix CIDR</span>
                <input
                  type="text"
                  id="cidr-input"
                  data-testid="cidr-input"
                  spellCheck={false}
                  placeholder="192.168.1.10/24"
                  value={cidrInput}
                  onChange={(e) => setCidrInput(e.target.value)}
                  className="min-h-[44px] w-full rounded-md border border-white/[0.12] bg-[#0A0A0C] px-3.5 font-mono text-sm text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none"
                />
              </label>

              <div className="flex flex-wrap items-center gap-1.5">
                {CIDR_EXAMPLES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => setCidrInput(example)}
                    className={`min-h-[44px] rounded-md border px-2.5 font-mono text-[11px] transition-colors sm:min-h-[34px] ${
                      cidrInput.trim() === example
                        ? 'border-[#38BDF8]/60 bg-[#17191F] text-[#F4F4F5]'
                        : 'border-white/[0.08] bg-[#0A0A0C] text-[#71717A] hover:text-[#A1A1AA]'
                    }`}
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>

            {!cidrOutcome.ok ? (
              <div
                role="alert"
                data-testid="cidr-error"
                className="flex items-start gap-2.5 rounded-md border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
                <span>{cidrOutcome.error}</span>
              </div>
            ) : (
              <div className="space-y-4">
                {cidrOutcome.data.note && (
                  <p className="rounded-md border border-[#38BDF8]/25 bg-[#38BDF8]/[0.06] px-3 py-2 text-xs text-[#A1A1AA]">
                    {cidrOutcome.data.note}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-md border border-white/[0.06] bg-[#0A0A0C]/70 p-3">
                    <p className="font-mono text-[11px] text-[#71717A]">Network Address</p>
                    <p
                      data-testid="cidr-network"
                      className="mt-1 font-mono text-sm font-semibold text-[#F4F4F5]"
                    >
                      {cidrOutcome.data.networkAddress}/{cidrOutcome.data.prefix}
                    </p>
                  </div>

                  <div className="rounded-md border border-white/[0.06] bg-[#0A0A0C]/70 p-3">
                    <p className="font-mono text-[11px] text-[#71717A]">Broadcast Address</p>
                    <p
                      data-testid="cidr-broadcast"
                      className="mt-1 font-mono text-sm font-semibold text-[#F4F4F5]"
                    >
                      {cidrOutcome.data.broadcastAddress}
                    </p>
                  </div>

                  <div className="rounded-md border border-white/[0.06] bg-[#0A0A0C]/70 p-3">
                    <p className="font-mono text-[11px] text-[#71717A]">Rentang Host Aktif</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-[#F4F4F5]">
                      <span data-testid="cidr-first-host">{cidrOutcome.data.firstUsableHost}</span>
                      <span className="mx-1 text-[#71717A]">–</span>
                      <span data-testid="cidr-last-host">{cidrOutcome.data.lastUsableHost}</span>
                    </p>
                  </div>

                  <div className="rounded-md border border-white/[0.06] bg-[#0A0A0C]/70 p-3">
                    <p className="font-mono text-[11px] text-[#71717A]">Usable / Total Alamat</p>
                    <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#F4F4F5]">
                      <span data-testid="cidr-usable-hosts">
                        {formatInt(cidrOutcome.data.usableHosts)}
                      </span>
                      <span className="ml-1.5 text-xs font-normal text-[#71717A]">
                        / {formatInt(cidrOutcome.data.totalAddresses)}
                      </span>
                    </p>
                  </div>

                  <div className="rounded-md border border-white/[0.06] bg-[#0A0A0C]/70 p-3">
                    <p className="font-mono text-[11px] text-[#71717A]">Subnet Mask</p>
                    <p
                      data-testid="cidr-mask"
                      className="mt-1 font-mono text-sm font-semibold text-[#F4F4F5]"
                    >
                      {cidrOutcome.data.subnetMask}
                    </p>
                  </div>

                  <div className="rounded-md border border-white/[0.06] bg-[#0A0A0C]/70 p-3">
                    <p className="font-mono text-[11px] text-[#71717A]">Wildcard Mask</p>
                    <p
                      data-testid="cidr-wildcard"
                      className="mt-1 font-mono text-sm font-semibold text-[#F4F4F5]"
                    >
                      {cidrOutcome.data.wildcardMask}
                    </p>
                  </div>

                  <div className="rounded-md border border-white/[0.06] bg-[#0A0A0C]/70 p-3 sm:col-span-2">
                    <p className="font-mono text-[11px] text-[#71717A]">Kelas &amp; Cakupan Alamat</p>
                    <p className="mt-1 font-mono text-xs font-medium text-[#F4F4F5]">
                      {cidrOutcome.data.ipClass} · {cidrOutcome.data.addressScope}
                    </p>
                  </div>
                </div>

                {/* Binary 32-bit view */}
                <div className="rounded-md border border-white/[0.06] bg-[#0A0A0C]/70 p-3.5">
                  <p className="mb-2 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wide text-[#71717A]">
                    <Binary className="h-3.5 w-3.5 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                    <span>Representasi Biner 32-Bit</span>
                  </p>
                  <div className="overflow-x-auto">
                    <dl className="min-w-[300px] space-y-1 font-mono text-[11px] tabular-nums">
                      <div className="flex justify-between gap-4">
                        <dt className="text-[#71717A]">Input IP</dt>
                        <dd data-testid="cidr-binary-ip" className="text-[#F4F4F5]">
                          {cidrOutcome.data.binaryIp}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-[#71717A]">Subnet Mask</dt>
                        <dd data-testid="cidr-binary-mask" className="text-[#38BDF8]">
                          {cidrOutcome.data.binaryMask}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-[#71717A]">Network</dt>
                        <dd className="text-[#A1A1AA]">{cidrOutcome.data.binaryNetwork}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-[#71717A]">Broadcast</dt>
                        <dd className="text-[#A1A1AA]">{cidrOutcome.data.binaryBroadcast}</dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Section 2: Client Connection & Privacy Inspector */}
          <section
            aria-labelledby="privacy-inspector-heading"
            className="space-y-4 rounded-lg border border-white/[0.08] bg-[#111216] p-4 sm:p-5"
          >
            <div>
              <h2
                id="privacy-inspector-heading"
                className="flex items-center gap-2 text-base font-semibold text-[#F4F4F5]"
              >
                <Eye className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                <span>Client Connection &amp; Privacy Inspector</span>
              </h2>
              <p className="mt-0.5 text-xs text-[#A1A1AA]">
                Menampilkan informasi koneksi &amp; sidik jari teknis yang benar-benar terlihat oleh
                skrip sisi-klien di browser Anda saat ini.
              </p>
            </div>

            <div className="divide-y divide-white/[0.06] overflow-hidden rounded-lg border border-white/[0.08] bg-[#0A0A0C]/70">
              {privacyRows.map((row) => (
                <div
                  key={row.label}
                  className="grid grid-cols-1 gap-1 px-4 py-2.5 sm:grid-cols-[220px_minmax(0,1fr)] sm:gap-4"
                >
                  <span className="font-mono text-[11px] text-[#71717A]">{row.label}</span>
                  <span
                    data-testid={row.testId}
                    className="break-words font-mono text-xs text-[#F4F4F5]"
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>

            {/* Opt-in Diagnostic Checks */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Opt-in WebRTC Local Candidate Check */}
              <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0A0A0C]/60 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F4F5]">
                      <Radio className="h-3.5 w-3.5 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                      <span>Uji Kebocoran Kandidat Lokal WebRTC (Opt-In)</span>
                    </h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#71717A]">
                      Menjalankan <span className="font-mono">RTCPeerConnection</span> tanpa server
                      STUN/TURN (0 trafik keluar) untuk mengecek apakah browser memakai proteksi mDNS{' '}
                      <span className="font-mono">.local</span>.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  id="inspector-webrtc-btn"
                  data-testid="inspector-webrtc-btn"
                  disabled={webrtcRunning}
                  onClick={handleRunWebRtc}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-white/[0.12] bg-[#17191F] px-3.5 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-white/[0.24] disabled:opacity-50 sm:min-h-[34px]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>{webrtcRunning ? 'Memeriksa kandidat WebRTC…' : 'Cek WebRTC Lokal'}</span>
                </button>

                {webrtcResult && (
                  <div
                    data-testid="inspector-webrtc-result"
                    className={`rounded-md border p-3 text-xs leading-relaxed ${
                      webrtcResult.status === 'local-ip-exposed'
                        ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                        : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
                    }`}
                  >
                    <p>{webrtcResult.summary}</p>
                    {webrtcResult.candidates.length > 0 && (
                      <ul className="mt-2 space-y-1 font-mono text-[11px]">
                        {webrtcResult.candidates.map((cand) => (
                          <li key={`${cand.protocol}:${cand.address}`} className="break-all">
                            [{cand.protocol}] {cand.address} ({cand.kind})
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* Opt-in TLS / Edge Trace Check */}
              <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0A0A0C]/60 p-4">
                <div>
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F4F5]">
                    <Lock className="h-3.5 w-3.5 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                    <span>Verifikasi Versi TLS &amp; HTTP (Opt-In)</span>
                  </h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#71717A]">
                    Menghubungi <span className="font-mono">speed.cloudflare.com/cdn-cgi/trace</span>{' '}
                    satu kali untuk membaca versi TLS &amp; HTTP nyata yang dinegosiasikan browser.
                  </p>
                </div>

                <button
                  type="button"
                  id="inspector-trace-btn"
                  data-testid="inspector-trace-btn"
                  disabled={traceRunning}
                  onClick={handleRunTrace}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-white/[0.12] bg-[#17191F] px-3.5 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-white/[0.24] disabled:opacity-50 sm:min-h-[34px]"
                >
                  <Lock className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>{traceRunning ? 'Menghubungi trace…' : 'Verifikasi TLS & Edge'}</span>
                </button>

                {traceError && (
                  <p role="alert" className="text-xs text-red-300">
                    {traceError}
                  </p>
                )}

                {traceInfo && (
                  <dl
                    data-testid="inspector-trace-result"
                    className="grid grid-cols-2 gap-2 rounded-md border border-white/[0.08] bg-[#111216] p-3 font-mono text-[11px]"
                  >
                    <div>
                      <dt className="text-[#71717A]">TLS</dt>
                      <dd className="text-[#F4F4F5]">{traceInfo.tls ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-[#71717A]">HTTP</dt>
                      <dd className="text-[#F4F4F5]">{traceInfo.http ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-[#71717A]">Edge Colo / Loc</dt>
                      <dd className="text-[#F4F4F5]">
                        {traceInfo.colo ?? '—'} {traceInfo.loc ? `(${traceInfo.loc})` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#71717A]">Key Exchange</dt>
                      <dd className="text-[#F4F4F5]">{traceInfo.kex ?? '—'}</dd>
                    </div>
                  </dl>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
