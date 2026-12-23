import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Info,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Wifi,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ToolHeader } from '../../components/layout/ToolHeader'
import { CompletedTimestampBadge } from '../../components/ui/CompletedTimestampBadge'
import { FilenameInput } from '../../components/ui/FilenameInput'
import { downloadGenericBlob } from '../../core/download'
import { sanitizeFilename } from '../../core/filename'
import { collectDeviceProfile, type DetectedOs } from '../../core/net/device-profile'
import {
  computeOptimalPreset,
  ENVIRONMENT_PROFILES,
  evaluateTradeoffs,
  type ConnectionLinkType,
  type EnvironmentProfile,
  type OptimizerConfig,
} from '../../core/net/optimizer'
import { getResolverById, PUBLIC_RESOLVERS, type ResolverId } from '../../core/net/resolvers'
import {
  generateOsScripts,
  type ScriptTargetOs,
} from '../../core/net/script-generator'
import {
  getAllowedWidthsForBand,
  getChannelsForBand,
  getWifiRegDomain,
  type ChannelWidthMHz,
  type WifiBand,
} from '../../core/net/wifi-regdomain'
import {
  ConsentPanel,
  JunNetContextStrip,
  JunNetSubNav,
} from '../junnet/ConsentPanel'
import { useJunNetConsent, useJunNetMetrics } from '../junnet/consent-store'
import { useAutoTimestamp, useT } from '../../core/preferences'

type DownloadableOsTab = 'windows' | 'macos' | 'linux' | 'ios'

const DEFAULT_OS_FILENAMES: Record<DownloadableOsTab, { fallbackBase: string; ext: string }> = {
  windows: { fallbackBase: 'junnet-optimize-windows', ext: 'ps1' },
  macos: { fallbackBase: 'junnet-optimize-macos', ext: 'sh' },
  linux: { fallbackBase: 'junnet-optimize-linux', ext: 'sh' },
  ios: { fallbackBase: 'junnet-dns-ios', ext: 'mobileconfig' },
}

function defaultTabForOs(os: DetectedOs): ScriptTargetOs {
  if (os === 'windows' || os === 'macos' || os === 'linux' || os === 'android' || os === 'ios') {
    return os
  }
  return 'windows'
}

const OS_TABS: ReadonlyArray<{ id: ScriptTargetOs; label: string }> = [
  { id: 'windows', label: 'Windows (.ps1)' },
  { id: 'macos', label: 'macOS (.sh)' },
  { id: 'linux', label: 'Linux (nmcli)' },
  { id: 'android', label: 'Android' },
  { id: 'ios', label: 'iOS / iPadOS' },
]

const LINK_TYPES: ReadonlyArray<{ id: ConnectionLinkType; label: string; hint: string }> = [
  { id: 'wifi', label: 'Wi-Fi', hint: 'MTU 1500' },
  { id: 'ethernet', label: 'Ethernet / LAN', hint: 'MTU 1500' },
  { id: 'pppoe', label: 'PPPoE (ISP Fiber)', hint: 'MTU 1492' },
]

export default function NetOptimizerPage() {
  const { locale, pick } = useT()
  const { autoTimestamp } = useAutoTimestamp()
  const [scriptGeneratedAt, setScriptGeneratedAt] = useState<number>(() => Date.now())
  const consent = useJunNetConsent()
  const metrics = useJunNetMetrics()
  const [device] = useState(() => collectDeviceProfile())

  const [environment, setEnvironment] = useState<EnvironmentProfile>('home')
  const [linkType, setLinkType] = useState<ConnectionLinkType>('wifi')
  const [activeOsTab, setActiveOsTab] = useState<ScriptTargetOs>(() => defaultTabForOs(device.os))
  const [mtuInput, setMtuInput] = useState<string>('1500')
  const [osFileNames, setOsFileNames] = useState<Record<DownloadableOsTab, string>>({
    windows: DEFAULT_OS_FILENAMES.windows.fallbackBase,
    macos: DEFAULT_OS_FILENAMES.macos.fallbackBase,
    linux: DEFAULT_OS_FILENAMES.linux.fallbackBase,
    ios: DEFAULT_OS_FILENAMES.ios.fallbackBase,
  })

  const initialInput: Parameters<typeof computeOptimalPreset>[0] = {
    environment: 'home',
    linkType: 'wifi',
    region: consent.regionCode,
    device,
    dohResults: metrics.dohResults,
    speedtest: metrics.speedtest,
  }

  const [config, setConfig] = useState<OptimizerConfig>(() => computeOptimalPreset(initialInput).config)
  const [presetInput, setPresetInput] = useState(initialInput)
  // Recomputed for the texts only, so they follow a language change
  const { rationale, managedApNotice } = useMemo(
    () => computeOptimalPreset(presetInput),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [presetInput, locale],
  )
  const [presetBadgeKey, setPresetBadgeKey] = useState<'doh' | 'profile' | null>(null)
  const [copiedTarget, setCopiedTarget] = useState<string | null>(null)

  useEffect(() => {
    document.title =
      locale === 'en'
        ? 'Network Optimizer & OS Script Generator — JunNet | JunTools'
        : 'Network Optimizer & OS Script Generator — JunNet | JunTools'
  }, [locale])

  const regDomain = useMemo(() => getWifiRegDomain(consent.regionCode), [consent.regionCode])
  const bandChannels = useMemo(
    () => getChannelsForBand(regDomain, config.band),
    [regDomain, config.band],
  )
  const allowedWidths = useMemo(() => getAllowedWidthsForBand(config.band), [config.band])

  const effectiveConfig: OptimizerConfig = useMemo(
    () => ({
      ...config,
      // Pass raw string parsed strictly inside validator via mtu field (NaN triggers strict error)
      mtu: /^\d+$/.test(mtuInput.trim()) ? Number(mtuInput.trim()) : Number.NaN,
    }),
    [config, mtuInput],
  )

  const scriptOutcome = useMemo(() => {
    // Also validate raw mtuInput string strictly so payloads like "1500; reboot" fail immediately
    if (!/^\d{3,4}$/.test(mtuInput.trim())) {
      const base = generateOsScripts({ ...effectiveConfig, mtu: 0 })
      if (!base.ok) return base
      return {
        ok: false as const,
        errors: {
          mtu: pick(
            'MTU harus bilangan bulat 576–9000 tanpa karakter lain (mis. 1500 atau 1492).',
            'MTU must be an integer between 576 and 9000 with no extra characters (e.g. 1500 or 1492).',
          ),
        },
      }
    }
    return generateOsScripts(effectiveConfig)
  }, [effectiveConfig, mtuInput, pick])

  const tradeoffs = useMemo(
    () => evaluateTradeoffs(config, environment),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config, environment, locale],
  )

  const handleApplyOptimalPreset = (
    nextEnv: EnvironmentProfile = environment,
    nextLink: ConnectionLinkType = linkType,
  ) => {
    const input: typeof initialInput = {
      environment: nextEnv,
      linkType: nextLink,
      region: consent.regionCode,
      device,
      dohResults: metrics.dohResults,
      speedtest: metrics.speedtest,
    }
    const out = computeOptimalPreset(input)
    setPresetInput(input)
    setConfig(out.config)
    setMtuInput(String(out.config.mtu))
    setPresetBadgeKey(out.usedMeasuredDoh ? 'doh' : 'profile')
    setScriptGeneratedAt(Date.now())
  }

  const presetBadge =
    presetBadgeKey === 'doh'
      ? pick(
          'Preset optimal diterapkan (memakai hasil benchmark DoH lokal Anda).',
          'Optimal preset applied (using your local DoH benchmark results).',
        )
      : presetBadgeKey === 'profile'
        ? pick(
            'Preset optimal diterapkan sesuai profil perangkat, lingkungan, & regulasi region.',
            'Optimal preset applied based on device profile, environment & region rules.',
          )
        : null

  const handleSelectResolver = (resolverValue: string) => {
    if (resolverValue === 'custom') {
      setConfig((prev) => ({ ...prev, resolverId: 'custom' }))
      setScriptGeneratedAt(Date.now())
      return
    }
    const found = getResolverById(resolverValue as ResolverId)
    if (!found) return
    setConfig((prev) => ({
      ...prev,
      resolverId: found.id,
      dnsPrimaryV4: found.ipv4[0],
      dnsSecondaryV4: found.ipv4[1],
      dnsPrimaryV6: found.ipv6[0],
      dnsSecondaryV6: found.ipv6[1],
      dotHostname: found.dot,
      dohTemplate: found.doh,
    }))
    setPresetBadgeKey(null)
    setScriptGeneratedAt(Date.now())
  }

  const handleBandChange = (nextBand: WifiBand) => {
    const nextChannels = getChannelsForBand(regDomain, nextBand)
    const nextWidths = getAllowedWidthsForBand(nextBand)
    const defaultWidth: ChannelWidthMHz =
      nextBand === '2.4' ? 20 : nextBand === '5' ? 80 : 80
    setConfig((prev) => ({
      ...prev,
      band: nextBand,
      channel: nextChannels.includes(prev.channel) ? prev.channel : nextChannels[0],
      channelWidth: nextWidths.includes(prev.channelWidth) ? prev.channelWidth : defaultWidth,
    }))
    setScriptGeneratedAt(Date.now())
  }

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedTarget(key)
      setTimeout(() => setCopiedTarget((curr) => (curr === key ? null : curr)), 2000)
    } catch {
      // Clipboard API may be unavailable on non-secure origins; ignore silently
    }
  }

  const downloadTextFile = (
    content: string,
    filename: string,
    mimeType: string,
    fallbackBase: string = 'junnet-script',
  ) => {
    const dotIdx = filename.lastIndexOf('.')
    const rawBase = dotIdx > 0 ? filename.slice(0, dotIdx) : filename
    const ext = dotIdx > 0 ? filename.slice(dotIdx + 1) : 'txt'
    const safeName = sanitizeFilename(rawBase, ext, {
      cliSafe: true,
      fallbackBase,
      includeTimestamp: autoTimestamp,
      timestampDate: new Date(scriptGeneratedAt),
    })
    const blob = new Blob([content], { type: mimeType })
    downloadGenericBlob(blob, safeName)
  }

  const validationErrors = scriptOutcome.ok ? {} : scriptOutcome.errors

  const activeInterfaceField =
    activeOsTab === 'windows'
      ? {
          label: pick('Nama Interface Windows (Alias)', 'Windows Interface Name (Alias)'),
          value: config.interfaceWindows,
          error: validationErrors.interfaceWindows,
          placeholder: 'Wi-Fi',
          onChange: (val: string) => setConfig((prev) => ({ ...prev, interfaceWindows: val })),
        }
      : activeOsTab === 'macos'
        ? {
            label: pick('Nama Layanan Jaringan macOS', 'macOS Network Service Name'),
            value: config.interfaceMacOs,
            error: validationErrors.interfaceMacOs,
            placeholder: 'Wi-Fi',
            onChange: (val: string) => setConfig((prev) => ({ ...prev, interfaceMacOs: val })),
          }
        : activeOsTab === 'linux'
          ? {
              label: pick('Nama Profil Koneksi Linux (nmcli)', 'Linux Connection Profile (nmcli)'),
              value: config.interfaceLinux,
              error: validationErrors.interfaceLinux,
              placeholder: 'Wi-Fi',
              onChange: (val: string) => setConfig((prev) => ({ ...prev, interfaceLinux: val })),
            }
          : null

  return (
    <div className="space-y-6">
      {/* Header */}
      <ToolHeader
        suiteName="JunNet"
        categoryLabel="Optimizer & OS Scripts"
        title="Network Optimizer & Real OS Script Generator"
        description={pick(
          'Rekomendasi DNS, band/kanal Wi-Fi, dan MTU yang jujur sesuai perangkat & regulasi region, lengkap dengan generator skrip OS tervalidasi anti-injeksi.',
          'Honest DNS, Wi-Fi band/channel, and MTU recommendations tuned to your device and regional rules, with injection-validated OS script generation.',
        )}
        rightSlot={<JunNetSubNav />}
      />

      {/* Honest Browser Sandbox Notice */}
      <aside
        data-testid="sandbox-honesty-note"
        className="flex items-start gap-3 rounded-lg border border-[#38BDF8]/25 bg-[#38BDF8]/[0.05] px-4 py-3 text-xs leading-relaxed text-[#A1A1AA]"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
        <p>
          <span className="font-semibold text-[#F4F4F5]">
            {pick('Transparansi Sandbox Browser:', 'Browser Sandbox Transparency:')}
          </span>{' '}
          {pick(
            'Aplikasi web tidak dapat dan tidak seharusnya mengubah konfigurasi DNS OS, MTU, atau kanal router secara otomatis dari browser. JunNet menyusun parameter optimal lalu menghasilkan skrip OS nyata (',
            'Web apps cannot and should not silently alter OS DNS, MTU, or router channels from the browser. JunNet computes optimal parameters and produces real OS scripts (',
          )}
          <span className="font-mono text-[#F4F4F5]">.ps1</span> /{' '}
          <span className="font-mono text-[#F4F4F5]">.sh</span> /{' '}
          {pick(
            'Private DNS) agar dapat Anda tinjau sebelum dijalankan.',
            'Private DNS) so you can inspect them before running.',
          )}
        </p>
      </aside>

      {!consent.granted ? (
        <ConsentPanel
          toolPurpose={pick(
            'Network Optimizer menggunakan profil OS/perangkat lokal dan kode region untuk menentukan kanal Wi-Fi legal serta template skrip OS yang tepat.',
            'Network Optimizer uses your local OS/device profile and region code to select legal Wi-Fi channels and matching OS script templates.',
          )}
        />
      ) : (
        <div className="space-y-6">
          <JunNetContextStrip />

          {/* Main 2-column layout */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            {/* Left column: Auto-Optimal Preset + Power User Manual Tuner */}
            <div className="space-y-6">
              {/* Step 1: Environment & 1-Click Auto-Optimal Preset */}
              <section
                aria-labelledby="optimizer-preset-heading"
                className="space-y-4 rounded-lg border border-white/[0.08] bg-[#111216] p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2
                      id="optimizer-preset-heading"
                      className="flex items-center gap-2 text-base font-semibold text-[#F4F4F5]"
                    >
                      <Sparkles className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                      <span>
                        {pick('1. Profil Lingkungan & Preset Optimal', '1. Environment Profile & Optimal Preset')}
                      </span>
                    </h2>
                    <p className="mt-0.5 text-xs text-[#A1A1AA]">
                      {pick(
                        'Pilih kondisi jaringan Anda lalu terapkan kombinasi DNS, kanal Wi-Fi, dan MTU terbaik secara otomatis.',
                        'Pick your network environment to apply the best DNS, Wi-Fi channel, and MTU combination automatically.',
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    id="optimizer-apply-preset-btn"
                    data-testid="optimizer-apply-preset-btn"
                    onClick={() => handleApplyOptimalPreset()}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[36px]"
                  >
                    <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{pick('Terapkan Preset Optimal', 'Apply Optimal Preset')}</span>
                  </button>
                </div>

                {/* Environment Cards */}
                <div
                  role="radiogroup"
                  aria-label={pick('Profil lingkungan jaringan', 'Network environment profile')}
                  className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                >
                  {ENVIRONMENT_PROFILES.map((prof) => {
                    const active = environment === prof.id
                    return (
                      <button
                        key={prof.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        data-testid={`env-profile-${prof.id}`}
                        onClick={() => {
                          setEnvironment(prof.id)
                          handleApplyOptimalPreset(prof.id, linkType)
                        }}
                        className={`min-h-[44px] rounded-md border p-3 text-left transition-colors ${
                          active
                            ? 'border-[#38BDF8]/60 bg-[#17191F] text-[#F4F4F5]'
                            : 'border-white/[0.08] bg-[#0A0A0C]/50 text-[#A1A1AA] hover:border-white/[0.16]'
                        }`}
                      >
                        <p className="text-xs font-semibold text-[#F4F4F5]">{pick(prof.label.id, prof.label.en)}</p>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#71717A]">
                          {pick(prof.description.id, prof.description.en)}
                        </p>
                      </button>
                    )
                  })}
                </div>

                {/* Connection Link Type */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] text-[#71717A]">
                    {pick('Jenis tautan:', 'Link type:')}
                  </span>
                  {LINK_TYPES.map((lt) => {
                    const active = linkType === lt.id
                    return (
                      <button
                        key={lt.id}
                        type="button"
                        data-testid={`link-type-${lt.id}`}
                        onClick={() => {
                          setLinkType(lt.id)
                          handleApplyOptimalPreset(environment, lt.id)
                        }}
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md border px-3 text-xs transition-colors sm:min-h-[32px] ${
                          active
                            ? 'border-[#38BDF8]/60 bg-[#17191F] font-medium text-[#F4F4F5]'
                            : 'border-white/[0.08] bg-[#0A0A0C]/50 text-[#A1A1AA] hover:border-white/[0.16]'
                        }`}
                      >
                        <span>{lt.label}</span>
                        <span className="font-mono text-[10px] text-[#71717A]">({lt.hint})</span>
                      </button>
                    )
                  })}
                </div>

                {presetBadge && (
                  <p
                    data-testid="optimizer-preset-status"
                    className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
                  >
                    {presetBadge}
                  </p>
                )}

                {managedApNotice && (
                  <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" strokeWidth={1.5} aria-hidden="true" />
                    <p>{managedApNotice}</p>
                  </div>
                )}

                {/* Rationale List */}
                <div className="space-y-1.5 rounded-md border border-white/[0.06] bg-[#0A0A0C]/60 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-[11px] font-medium uppercase tracking-wide text-[#71717A]">
                      {pick('Alasan Teknis Rekomendasi', 'Technical Rationale')}
                    </p>
                    {!metrics.dohResults && (
                      <Link
                        to="/net-speedtest"
                        className="inline-flex min-h-[44px] items-center font-mono text-[11px] text-[#38BDF8] hover:underline sm:min-h-0"
                      >
                        {pick(
                          'Jalankan Uji DoH untuk DNS tercepat →',
                          'Run DoH Benchmark for fastest DNS →',
                        )}
                      </Link>
                    )}
                  </div>
                  <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-[#A1A1AA]">
                    {rationale.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  <p className="pt-1 text-[11px] text-[#71717A]">{pick(regDomain.caveat.id, regDomain.caveat.en)}</p>
                </div>
              </section>

              {/* Step 2: Power User Manual Tuner */}
              <section
                aria-labelledby="power-tuner-heading"
                className="space-y-4 rounded-lg border border-white/[0.08] bg-[#111216] p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2
                      id="power-tuner-heading"
                      className="flex items-center gap-2 text-base font-semibold text-[#F4F4F5]"
                    >
                      <SlidersHorizontal
                        className="h-4 w-4 text-[#38BDF8]"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <span>{pick('2. Mode Power User (Manual Tuner)', '2. Power User Mode (Manual Tuner)')}</span>
                    </h2>
                    <p className="mt-0.5 text-xs text-[#A1A1AA]">
                      {pick(
                        'Seluruh kolom divalidasi ketat (IPv4/IPv6/hostname/MTU) untuk mencegah command injection pada skrip.',
                        'All fields are strictly validated (IPv4/IPv6/hostname/MTU) to prevent command injection in generated scripts.',
                      )}
                    </p>
                  </div>
                </div>

                {/* DNS Preset Picker */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-xs font-medium text-[#A1A1AA]">
                      {pick('Preset Resolver DNS', 'DNS Resolver Preset')}
                    </span>
                    <select
                      aria-label={pick('Preset Resolver DNS', 'DNS Resolver Preset')}
                      data-testid="select-dns-resolver"
                      value={config.resolverId}
                      onChange={(e) => handleSelectResolver(e.target.value)}
                      className="min-h-[44px] w-full rounded-md border border-white/[0.10] bg-[#0A0A0C] px-3 text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[38px]"
                    >
                      {PUBLIC_RESOLVERS.map((res) => (
                        <option key={res.id} value={res.id}>
                          {res.name} — {pick(res.policy.id, res.policy.en)}
                        </option>
                      ))}
                      <option value="custom">{pick('Kustom (Manual)', 'Custom (Manual)')}</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#A1A1AA]">
                      {pick('DNS Utama (IPv4) *', 'Primary DNS (IPv4) *')}
                    </span>
                    <input
                      type="text"
                      spellCheck={false}
                      data-testid="input-dns-primary-v4"
                      value={config.dnsPrimaryV4}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          resolverId: 'custom',
                          dnsPrimaryV4: e.target.value,
                        }))
                      }
                      className="min-h-[44px] w-full rounded-md border border-white/[0.10] bg-[#0A0A0C] px-3 font-mono text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[38px]"
                    />
                    {validationErrors.dnsPrimaryV4 && (
                      <p role="alert" className="text-[11px] text-red-400">
                        {validationErrors.dnsPrimaryV4}
                      </p>
                    )}
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#A1A1AA]">
                      {pick('DNS Sekunder (IPv4)', 'Secondary DNS (IPv4)')}
                    </span>
                    <input
                      type="text"
                      spellCheck={false}
                      data-testid="input-dns-secondary-v4"
                      value={config.dnsSecondaryV4}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          resolverId: 'custom',
                          dnsSecondaryV4: e.target.value,
                        }))
                      }
                      className="min-h-[44px] w-full rounded-md border border-white/[0.10] bg-[#0A0A0C] px-3 font-mono text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[38px]"
                    />
                    {validationErrors.dnsSecondaryV4 && (
                      <p role="alert" className="text-[11px] text-red-400">
                        {validationErrors.dnsSecondaryV4}
                      </p>
                    )}
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#A1A1AA]">
                      {pick('DNS Utama (IPv6, opsional)', 'Primary DNS (IPv6, optional)')}
                    </span>
                    <input
                      type="text"
                      spellCheck={false}
                      data-testid="input-dns-primary-v6"
                      value={config.dnsPrimaryV6}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          resolverId: 'custom',
                          dnsPrimaryV6: e.target.value,
                        }))
                      }
                      className="min-h-[44px] w-full rounded-md border border-white/[0.10] bg-[#0A0A0C] px-3 font-mono text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[38px]"
                    />
                    {validationErrors.dnsPrimaryV6 && (
                      <p role="alert" className="text-[11px] text-red-400">
                        {validationErrors.dnsPrimaryV6}
                      </p>
                    )}
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#A1A1AA]">
                      {pick('DNS Sekunder (IPv6, opsional)', 'Secondary DNS (IPv6, optional)')}
                    </span>
                    <input
                      type="text"
                      spellCheck={false}
                      data-testid="input-dns-secondary-v6"
                      value={config.dnsSecondaryV6}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          resolverId: 'custom',
                          dnsSecondaryV6: e.target.value,
                        }))
                      }
                      className="min-h-[44px] w-full rounded-md border border-white/[0.10] bg-[#0A0A0C] px-3 font-mono text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[38px]"
                    />
                    {validationErrors.dnsSecondaryV6 && (
                      <p role="alert" className="text-[11px] text-red-400">
                        {validationErrors.dnsSecondaryV6}
                      </p>
                    )}
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#A1A1AA]">
                      {pick('Hostname DoT / Private DNS', 'DoT / Private DNS Hostname')}
                    </span>
                    <input
                      type="text"
                      spellCheck={false}
                      data-testid="input-dot-hostname"
                      value={config.dotHostname}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          resolverId: 'custom',
                          dotHostname: e.target.value,
                        }))
                      }
                      className="min-h-[44px] w-full rounded-md border border-white/[0.10] bg-[#0A0A0C] px-3 font-mono text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[38px]"
                    />
                    {validationErrors.dotHostname && (
                      <p role="alert" className="text-[11px] text-red-400">
                        {validationErrors.dotHostname}
                      </p>
                    )}
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#A1A1AA]">
                      {pick('URL DoH Template (opsional)', 'DoH Template URL (optional)')}
                    </span>
                    <input
                      type="text"
                      spellCheck={false}
                      data-testid="input-doh-template"
                      value={config.dohTemplate}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          resolverId: 'custom',
                          dohTemplate: e.target.value,
                        }))
                      }
                      className="min-h-[44px] w-full rounded-md border border-white/[0.10] bg-[#0A0A0C] px-3 font-mono text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[38px]"
                    />
                    {validationErrors.dohTemplate && (
                      <p role="alert" className="text-[11px] text-red-400">
                        {validationErrors.dohTemplate}
                      </p>
                    )}
                  </label>
                </div>

                {/* Wi-Fi Band, Channel, Width & MTU */}
                <div className="grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-4 sm:grid-cols-4">
                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#A1A1AA]">
                      {pick('Band Wi-Fi', 'Wi-Fi Band')}
                    </span>
                    <select
                      aria-label={pick('Band Wi-Fi', 'Wi-Fi Band')}
                      data-testid="select-wifi-band"
                      value={config.band}
                      onChange={(e) => handleBandChange(e.target.value as WifiBand)}
                      className="min-h-[44px] w-full rounded-md border border-white/[0.10] bg-[#0A0A0C] px-2.5 text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[38px]"
                    >
                      <option value="2.4">2.4 GHz</option>
                      <option value="5">5 GHz</option>
                      <option value="6">
                        6 GHz{' '}
                        {!regDomain.band6Allowed
                          ? pick('(Cek regulasi)', '(Check regulations)')
                          : '(Wi-Fi 6E/7)'}
                      </option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#A1A1AA]">
                      {pick('Kanal', 'Channel')} ({consent.regionCode})
                    </span>
                    <select
                      aria-label={pick('Kanal Wi-Fi', 'Wi-Fi Channel')}
                      data-testid="select-wifi-channel"
                      value={config.channel}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, channel: Number(e.target.value) }))
                      }
                      className="min-h-[44px] w-full rounded-md border border-white/[0.10] bg-[#0A0A0C] px-2.5 font-mono text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[38px]"
                    >
                      {bandChannels.map((ch) => (
                        <option key={ch} value={ch}>
                          Ch {ch}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#A1A1AA]">
                      {pick('Lebar Kanal', 'Channel Width')}
                    </span>
                    <select
                      aria-label={pick('Lebar kanal Wi-Fi', 'Wi-Fi Channel Width')}
                      data-testid="select-wifi-width"
                      value={config.channelWidth}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          channelWidth: Number(e.target.value) as ChannelWidthMHz,
                        }))
                      }
                      className="min-h-[44px] w-full rounded-md border border-white/[0.10] bg-[#0A0A0C] px-2.5 font-mono text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[38px]"
                    >
                      {allowedWidths.map((w) => (
                        <option key={w} value={w}>
                          {w} MHz
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs font-medium text-[#A1A1AA]">MTU (576–9000)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      spellCheck={false}
                      data-testid="input-mtu"
                      value={mtuInput}
                      onChange={(e) => setMtuInput(e.target.value)}
                      className="min-h-[44px] w-full rounded-md border border-white/[0.10] bg-[#0A0A0C] px-2.5 font-mono text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[38px]"
                    />
                  </label>
                </div>

                {validationErrors.mtu && (
                  <p role="alert" className="text-[11px] text-red-400">
                    {validationErrors.mtu}
                  </p>
                )}

                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs text-[#A1A1AA] sm:min-h-0">
                  <input
                    type="checkbox"
                    checked={config.applyMtu}
                    onChange={(e) => setConfig((prev) => ({ ...prev, applyMtu: e.target.checked }))}
                    className="h-4 w-4 rounded border-white/20 bg-[#0A0A0C] accent-[#38BDF8]"
                  />
                  <span>
                    {pick(
                      'Sertakan perintah ubah MTU di skrip OS (aktif otomatis untuk PPPoE 1492)',
                      'Include MTU command in OS scripts (enabled automatically for PPPoE 1492)',
                    )}
                  </span>
                </label>
              </section>
            </div>

            {/* Right column: Trade-off Indicators */}
            <aside className="space-y-4">
              <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-4 sm:p-5">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F4F4F5]">
                  <Wifi className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                  <span>{pick('Indikator Trade-off', 'Trade-off Indicators')}</span>
                </h2>
                <p className="mt-1 text-xs text-[#71717A]">
                  {pick(
                    'Ringkasan karakter konfigurasi Wi-Fi & MTU yang sedang dipilih.',
                    'Summary of your selected Wi-Fi & MTU configuration characteristics.',
                  )}
                </p>

                <dl className="mt-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between rounded-md border border-white/[0.06] bg-[#0A0A0C]/60 px-3 py-2">
                    <dt className="text-[#A1A1AA]">
                      {pick('Ketahanan Interferensi', 'Interference Resilience')}
                    </dt>
                    <dd className="font-mono font-semibold text-[#F4F4F5]">
                      {tradeoffs.interferenceResistance}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-white/[0.06] bg-[#0A0A0C]/60 px-3 py-2">
                    <dt className="text-[#A1A1AA]">
                      {pick('Potensi Throughput', 'Throughput Potential')}
                    </dt>
                    <dd className="font-mono font-semibold text-[#F4F4F5]">
                      {tradeoffs.throughputPotential}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-white/[0.06] bg-[#0A0A0C]/60 px-3 py-2">
                    <dt className="text-[#A1A1AA]">
                      {pick('Kompatibilitas Klien', 'Client Compatibility')}
                    </dt>
                    <dd className="font-mono font-semibold text-[#F4F4F5]">
                      {tradeoffs.deviceCompatibility}
                    </dd>
                  </div>
                </dl>

                <ul className="mt-4 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#A1A1AA]">
                  {tradeoffs.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>

                <div className="mt-4 rounded-md border border-white/[0.06] bg-[#17191F]/60 p-3 font-mono text-[11px] text-[#A1A1AA]">
                  {pick('Target router:', 'Router target:')}{' '}
                  <span className="text-[#F4F4F5]">{config.band} GHz</span> · Ch{' '}
                  <span className="text-[#F4F4F5]">{config.channel}</span> ·{' '}
                  <span className="text-[#F4F4F5]">{config.channelWidth} MHz</span> · MTU{' '}
                  <span className="text-[#F4F4F5]">{mtuInput}</span>
                </div>
              </div>
            </aside>
          </div>

          {/* Step 3: Real OS Apply Script Generator */}
          <section
            aria-labelledby="script-generator-heading"
            className="space-y-4 rounded-lg border border-white/[0.08] bg-[#111216] p-4 sm:p-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="script-generator-heading"
                    className="flex items-center gap-2 text-base font-semibold text-[#F4F4F5]"
                  >
                    <Terminal className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                    <span>
                      {pick(
                        '3. Generator Skrip OS Nyata (Anti-Injection)',
                        '3. Real OS Script Generator (Anti-Injection)',
                      )}
                    </span>
                  </h2>
                  <CompletedTimestampBadge
                    timestamp={scriptGeneratedAt}
                    testId="script-completed-timestamp"
                  />
                </div>
                <p className="mt-0.5 text-xs text-[#A1A1AA]">
                  {pick(
                    'Tinjau perintah di bawah sebelum menyalin atau mengunduh. Seluruh argumen divalidasi ketat dan selalu disertai perintah untuk mengembalikan semua perubahan.',
                    'Review the commands below before copying or downloading. Every argument is strictly validated and always comes with the commands to undo every change.',
                  )}
                </p>
              </div>
            </div>

            {/* OS Tabs */}
            <div
              role="tablist"
              aria-label={pick('Pilih target sistem operasi', 'Select target operating system')}
              className="flex flex-wrap gap-1 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-1 sm:inline-flex sm:flex-nowrap sm:gap-0 sm:p-0.5"
            >
              {OS_TABS.map((tab) => {
                const active = activeOsTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`os-tab-${tab.id}`}
                    onClick={() => setActiveOsTab(tab.id)}
                    className={`min-h-[44px] shrink-0 rounded px-3 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-[32px] sm:px-3.5 ${
                      active
                        ? 'bg-[#17191F] text-[#F4F4F5] ring-1 ring-white/[0.10]'
                        : 'text-[#71717A] hover:text-[#A1A1AA]'
                    }`}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>

            {/* Interface input for Desktop OS tabs */}
            {activeInterfaceField && (
              <label className="block max-w-md space-y-1">
                <span className="text-xs font-medium text-[#A1A1AA]">
                  {activeInterfaceField.label}
                </span>
                <input
                  type="text"
                  spellCheck={false}
                  data-testid="input-interface-name"
                  placeholder={activeInterfaceField.placeholder}
                  value={activeInterfaceField.value}
                  onChange={(e) => activeInterfaceField.onChange(e.target.value)}
                  className="min-h-[44px] w-full rounded-md border border-white/[0.10] bg-[#0A0A0C] px-3 font-mono text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[38px]"
                />
                {activeInterfaceField.error && (
                  <p role="alert" className="text-[11px] text-red-400">
                    {activeInterfaceField.error}
                  </p>
                )}
              </label>
            )}

            {/* Strict anti-injection failure state */}
            {!scriptOutcome.ok ? (
              <div
                role="alert"
                data-testid="script-validation-error"
                className="flex items-start gap-3 rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-200"
              >
                <ShieldAlert
                  className="mt-0.5 h-5 w-5 shrink-0 text-red-400"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <div className="space-y-1.5">
                  <p className="font-semibold text-red-100">
                    {pick(
                      'Generator skrip diblokir — input tidak lolos validasi keamanan',
                      'Script generation blocked — input failed security validation',
                    )}
                  </p>
                  <p className="text-red-200/90">
                    {pick(
                      'Untuk mencegah command injection, skrip tidak akan dibuat selama ada karakter atau format ilegal pada kolom konfigurasi:',
                      'To prevent command injection, scripts cannot be generated while any configuration field contains invalid characters or formatting:',
                    )}
                  </p>
                  <ul className="list-disc space-y-0.5 pl-4">
                    {Object.values(scriptOutcome.errors).map((err) => (
                      <li key={err}>{err}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : activeOsTab === 'windows' || activeOsTab === 'macos' || activeOsTab === 'linux' ? (
              (() => {
                const activeScript = scriptOutcome.scripts[activeOsTab]
                const scriptMeta = DEFAULT_OS_FILENAMES[activeOsTab]
                const customBase = osFileNames[activeOsTab]
                const resolvedTimestamp = new Date(scriptGeneratedAt)
                const resolvedFilename = sanitizeFilename(customBase, scriptMeta.ext, {
                  cliSafe: true,
                  fallbackBase: scriptMeta.fallbackBase,
                  includeTimestamp: autoTimestamp,
                  timestampDate: resolvedTimestamp,
                })
                return (
                  <div className="space-y-3">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="w-full sm:max-w-sm">
                        <FilenameInput
                          id="net-script-filename-input"
                          testId="net-script-filename-input"
                          compact
                          cliSafe
                          value={customBase}
                          onChange={(val) =>
                            setOsFileNames((prev) => ({ ...prev, [activeOsTab]: val }))
                          }
                          extension={scriptMeta.ext}
                          fallbackBase={scriptMeta.fallbackBase}
                          timestampDate={resolvedTimestamp}
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:pt-4">
                        <button
                          type="button"
                          data-testid="script-copy-btn"
                          onClick={() => copyText(activeOsTab, activeScript.content)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#17191F] px-3.5 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-white/[0.24] sm:min-h-[34px]"
                        >
                          {copiedTarget === activeOsTab ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" strokeWidth={1.75} aria-hidden="true" />
                              <span>{pick('Tersalin', 'Copied')}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                              <span>{pick('Salin Skrip', 'Copy Script')}</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          data-testid="script-download-btn"
                          onClick={() =>
                            downloadTextFile(
                              activeScript.content,
                              resolvedFilename,
                              'text/plain;charset=utf-8',
                              scriptMeta.fallbackBase,
                            )
                          }
                          className="inline-flex min-h-[44px] max-w-full items-center gap-1.5 rounded-md bg-[#F4F4F5] px-3.5 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[34px]"
                        >
                          <Download className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span className="truncate">
                            {pick('Unduh', 'Download')} {resolvedFilename}
                          </span>
                        </button>
                      </div>
                    </div>

                    <pre
                      data-testid="generated-script-preview"
                      className="max-h-96 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#0A0A0C] p-4 font-mono text-xs leading-relaxed text-[#E4E4E7]"
                    >
                      <code>{activeScript.content}</code>
                    </pre>
                  </div>
                )
              })()
            ) : activeOsTab === 'android' ? (
              <div data-testid="android-guide-panel" className="space-y-4">
                <div className="flex flex-col gap-2 rounded-lg border border-white/[0.08] bg-[#0A0A0C] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wide text-[#71717A]">
                      Hostname Private DNS (DoT)
                    </p>
                    <p
                      data-testid="android-dot-value"
                      className="mt-1 font-mono text-base font-semibold text-[#F4F4F5]"
                    >
                      {scriptOutcome.scripts.android.dotHostname || pick('(Belum diisi)', '(Not set)')}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="android-dot-copy-btn"
                    disabled={!scriptOutcome.scripts.android.dotHostname}
                    onClick={() =>
                      copyText('android-dot', scriptOutcome.scripts.android.dotHostname)
                    }
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white disabled:opacity-40 sm:min-h-[36px]"
                  >
                    {copiedTarget === 'android-dot' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" strokeWidth={2} aria-hidden="true" />
                        <span>{pick('Tersalin', 'Copied')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>{pick('Salin Hostname DoT', 'Copy DoT Hostname')}</span>
                      </>
                    )}
                  </button>
                </div>

                <ol className="list-decimal space-y-2 pl-5 text-xs leading-relaxed text-[#A1A1AA]">
                  {scriptOutcome.scripts.android.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
            ) : (
              (() => {
                const iosMeta = DEFAULT_OS_FILENAMES.ios
                const resolvedTimestamp = new Date(scriptGeneratedAt)
                const resolvedIosFilename = sanitizeFilename(osFileNames.ios, iosMeta.ext, {
                  cliSafe: true,
                  fallbackBase: iosMeta.fallbackBase,
                  includeTimestamp: autoTimestamp,
                  timestampDate: resolvedTimestamp,
                })
                return (
                  <div data-testid="ios-guide-panel" className="space-y-4">
                    <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0A0A0C] p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-1">
                          <p className="font-mono text-[11px] uppercase tracking-wide text-[#71717A]">
                            DNS Server / Hostname DoT
                          </p>
                          <p className="font-mono text-sm font-semibold text-[#F4F4F5]">
                            {scriptOutcome.scripts.ios.dnsList.join(', ')}
                          </p>
                          {scriptOutcome.scripts.ios.dotHostname && (
                            <p className="font-mono text-xs text-[#38BDF8]">
                              DoT: {scriptOutcome.scripts.ios.dotHostname}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            data-testid="ios-dns-copy-btn"
                            onClick={() =>
                              copyText('ios-dns', scriptOutcome.scripts.ios.dnsList.join(', '))
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#17191F] px-3.5 text-xs font-medium text-[#F4F4F5] hover:border-white/[0.24] sm:min-h-[34px]"
                          >
                            {copiedTarget === 'ios-dns' ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-400" strokeWidth={1.75} aria-hidden="true" />
                                <span>{pick('Tersalin', 'Copied')}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                                <span>{pick('Salin IP DNS', 'Copy DNS IPs')}</span>
                              </>
                            )}
                          </button>

                          {scriptOutcome.scripts.ios.mobileconfigXml && (
                            <button
                              type="button"
                              data-testid="ios-mobileconfig-download-btn"
                              onClick={() =>
                                downloadTextFile(
                                  scriptOutcome.scripts.ios.mobileconfigXml!,
                                  resolvedIosFilename,
                                  'application/x-apple-aspen-config',
                                  iosMeta.fallbackBase,
                                )
                              }
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[#F4F4F5] px-3.5 text-xs font-semibold text-[#0A0A0C] hover:bg-white sm:min-h-[34px]"
                            >
                              <Download className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                              <span>{pick('Unduh .mobileconfig', 'Download .mobileconfig')}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {scriptOutcome.scripts.ios.mobileconfigXml && (
                        <div className="border-t border-white/[0.06] pt-3 sm:max-w-sm">
                          <FilenameInput
                            id="net-ios-filename-input"
                            testId="net-ios-filename-input"
                            compact
                            cliSafe
                            value={osFileNames.ios}
                            onChange={(val) =>
                              setOsFileNames((prev) => ({ ...prev, ios: val }))
                            }
                            extension={iosMeta.ext}
                            fallbackBase={iosMeta.fallbackBase}
                            timestampDate={resolvedTimestamp}
                          />
                        </div>
                      )}
                    </div>

                    <ol className="list-decimal space-y-2 pl-5 text-xs leading-relaxed text-[#A1A1AA]">
                      {scriptOutcome.scripts.ios.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>
                )
              })()
            )}
          </section>
        </div>
      )}
    </div>
  )
}
