import {
  Activity,
  Cpu,
  Globe,
  MapPin,
  Network,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { collectDeviceProfile } from '../../core/net/device-profile'
import {
  getRegionOption,
  REGION_OPTIONS,
  type RegionCode,
} from '../../core/net/region'
import {
  grantJunNetConsentManual,
  grantJunNetConsentWithLocation,
  resetJunNetConsent,
  setJunNetRegion,
  useJunNetConsent,
} from './consent-store'

const JUNNET_LINKS = [
  { route: '/net-speedtest', label: 'Speedtest & DoH', icon: Activity },
  { route: '/net-optimizer', label: 'Network Optimizer', icon: SlidersHorizontal },
  { route: '/net-inspector', label: 'CIDR & Privacy', icon: Network },
] as const

export function JunNetSubNav() {
  const location = useLocation()
  return (
    <nav
      aria-label="Navigasi suite JunNet"
      className="no-scrollbar -mx-1 overflow-x-auto px-1"
    >
      <div className="inline-flex min-w-max items-center rounded-md border border-white/[0.08] bg-[#111216] p-0.5">
        {JUNNET_LINKS.map((item) => {
          const active = location.pathname === item.route
          const Icon = item.icon
          return (
            <Link
              key={item.route}
              to={item.route}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded px-3 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-[32px] ${
                active
                  ? 'bg-[#17191F] text-[#F4F4F5] ring-1 ring-white/[0.10]'
                  : 'text-[#71717A] hover:text-[#A1A1AA]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

interface ConsentPanelProps {
  /** Short description of why this particular JunNet tool asks for consent. */
  toolPurpose: string
}

export function ConsentPanel({ toolPurpose }: ConsentPanelProps) {
  const consent = useJunNetConsent()
  const [requesting, setRequesting] = useState(false)
  const [selectedManualRegion, setSelectedManualRegion] = useState<RegionCode>(consent.regionCode)

  const handleGrantWithLocation = async () => {
    setRequesting(true)
    try {
      await grantJunNetConsentWithLocation()
    } finally {
      setRequesting(false)
    }
  }

  const handleSkipLocation = () => {
    grantJunNetConsentManual(selectedManualRegion)
  }

  return (
    <section
      data-testid="junnet-consent-panel"
      aria-labelledby="junnet-consent-heading"
      className="animate-enter-up rounded-lg border border-white/[0.10] bg-[#111216] p-5 sm:p-6"
    >
      <div className="flex flex-col gap-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 py-1 font-mono text-[11px] text-[#38BDF8]">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>Transparansi &amp; Persetujuan JunNet</span>
          </div>
          <h2
            id="junnet-consent-heading"
            className="text-lg font-semibold tracking-tight text-[#F4F4F5]"
          >
            Izinkan Analisis Lokal Sebelum Memulai
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-[#A1A1AA]">{toolPurpose}</p>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-md border border-white/[0.08] bg-[#17191F]/60 p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#F4F4F5]">
              <Cpu className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
              <span>Profil Perangkat 100% Lokal</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
              Membaca jumlah core CPU (<span className="font-mono text-[#F4F4F5]">hardwareConcurrency</span>),
              memori (<span className="font-mono text-[#F4F4F5]">deviceMemory</span>),{' '}
              <span className="font-mono text-[#F4F4F5]">navigator.connection</span>, OS, dan browser
              hanya di memori perangkat Anda.
            </p>
          </div>

          <div className="rounded-md border border-white/[0.08] bg-[#17191F]/60 p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#F4F4F5]">
              <MapPin className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
              <span>Lokasi Opsional (1× Saja)</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
              Hanya dipakai secara lokal untuk menentukan regulasi kanal Wi-Fi negara (mis. Indonesia
              vs US/EU). Koordinat mentah langsung dibuang; tersedia fallback zona waktu &amp; mode
              manual.
            </p>
          </div>

          <div className="rounded-md border border-white/[0.08] bg-[#17191F]/60 p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#F4F4F5]">
              <Globe className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
              <span>Server Uji Publik Langsung</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
              Speedtest &amp; DoH menghubungi endpoint publik (Cloudflare, Quad9, Google, AdGuard)
              langsung dari browser Anda. Tidak ada telemetri atau hasil yang disimpan di server
              JunTools.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-white/[0.08] pt-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <button
              type="button"
              id="junnet-consent-grant-btn"
              data-testid="junnet-consent-grant-btn"
              disabled={requesting}
              onClick={handleGrantWithLocation}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white disabled:cursor-wait disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{requesting ? 'Memeriksa lokasi…' : 'Izinkan & Analisis Lokal'}</span>
            </button>

            <button
              type="button"
              id="junnet-consent-skip-btn"
              data-testid="junnet-consent-skip-btn"
              disabled={requesting}
              onClick={handleSkipLocation}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-white/[0.12] bg-[#17191F] px-4 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-white/[0.22] hover:bg-[#1E2028] disabled:opacity-60"
            >
              <span>Lewati Izin Lokasi / Pakai Mode Manual</span>
            </button>
          </div>

          <label className="flex flex-col gap-1 text-xs text-[#A1A1AA] sm:items-end">
            <span className="font-mono text-[11px] text-[#71717A]">Region manual (jika lewati)</span>
            <select
              aria-label="Pilih region regulasi Wi-Fi manual"
              data-testid="junnet-consent-region-select"
              value={selectedManualRegion}
              onChange={(event) => setSelectedManualRegion(event.target.value as RegionCode)}
              className="min-h-[44px] rounded-md border border-white/[0.10] bg-[#0A0A0C] px-3 text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[36px]"
            >
              {REGION_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </section>
  )
}

/**
 * Compact status strip displayed inside JunNet tools once consent is granted, showing the local
 * OS/hardware snapshot, active Wi-Fi regulatory region (editable on the spot), and a reset control.
 */
export function JunNetContextStrip() {
  const consent = useJunNetConsent()
  const [device] = useState(() => collectDeviceProfile())
  const regionMeta = getRegionOption(consent.regionCode)

  return (
    <div
      data-testid="junnet-context-strip"
      className="flex flex-col gap-2.5 rounded-lg border border-white/[0.08] bg-[#111216] px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[#A1A1AA]">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#F4F4F5]">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
          <span>{device.osLabel}</span>
          <span className="text-[#71717A]">·</span>
          <span className="text-[#A1A1AA]">{device.browser}</span>
        </span>

        {device.hardwareConcurrency !== null && (
          <span className="font-mono text-[11px] text-[#71717A]">
            {device.hardwareConcurrency} core
            {device.deviceMemoryGb !== null ? ` · ~${device.deviceMemoryGb} GB RAM` : ''}
          </span>
        )}

        <span className="font-mono text-[11px] text-[#71717A]">
          Regulasi: <span className="text-[#F4F4F5]">{regionMeta.code}</span> ({regionMeta.authority})
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1.5">
          <span className="sr-only">Ganti region regulasi Wi-Fi</span>
          <select
            aria-label="Ganti region regulasi Wi-Fi"
            data-testid="junnet-strip-region-select"
            value={consent.regionCode}
            onChange={(event) => setJunNetRegion(event.target.value as RegionCode)}
            className="min-h-[44px] rounded-md border border-white/[0.10] bg-[#0A0A0C] px-2.5 text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[30px]"
          >
            {REGION_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={resetJunNetConsent}
          title="Tinjau ulang persetujuan JunNet"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-[11px] font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.18] hover:text-[#F4F4F5] sm:min-h-[30px]"
        >
          <RotateCcw className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
          <span>Ubah Izin</span>
        </button>
      </div>
    </div>
  )
}
