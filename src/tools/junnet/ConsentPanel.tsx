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
import { collectDeviceProfile, formatDeviceMemory } from '../../core/net/device-profile'
import { getBenchmarkedDohHosts } from '../../core/net/doh'
import {
  getRegionOption,
  REGION_OPTIONS,
  type RegionCode,
} from '../../core/net/region'
import { useT } from '../../core/preferences'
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
  const { pick } = useT()
  return (
    <nav
      aria-label={pick('Navigasi suite JunNet', 'JunNet suite navigation')}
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
  const { pick } = useT()
  const consent = useJunNetConsent()
  const [requesting, setRequesting] = useState(false)
  const [dohHosts] = useState(() => getBenchmarkedDohHosts().join(', '))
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
            <span>{pick('Transparansi & Persetujuan JunNet', 'JunNet Transparency & Consent')}</span>
          </div>
          <h2
            id="junnet-consent-heading"
            className="text-lg font-semibold tracking-tight text-[#F4F4F5]"
          >
            {pick('Izinkan JunNet Menghubungi Server Uji Publik?', 'Allow JunNet to Contact Public Test Servers?')}
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-[#A1A1AA]">{toolPurpose}</p>
          <p className="max-w-2xl text-sm leading-relaxed text-[#A1A1AA]">
            {pick(
              'Izin ini berlaku untuk ketiga tool JunNet di tab ini. Sebelum diizinkan tidak ada permintaan yang dikirim; setelahnya permintaan hanya dikirim saat Anda menekan tombol uji. Izin bisa dicabut kapan saja lewat tombol Cabut Izin.',
              'This consent covers all three JunNet tools in this tab. Nothing is sent before you allow it; afterwards requests are only sent when you press a test button. You can withdraw it at any time with the Withdraw Consent button.',
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-md border border-white/[0.08] bg-[#17191F]/60 p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#F4F4F5]">
              <Cpu className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
              <span>{pick('Profil Perangkat 100% Lokal', '100% Local Device Profile')}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
              {pick(
                'OS, browser, jumlah core CPU, memori, layar, bahasa, zona waktu, dan navigator.connection hanya dibaca di perangkat Anda dan tidak dikirim.',
                'OS, browser, CPU core count, memory, screen, language, time zone and navigator.connection are only read on your device and are not sent.',
              )}
            </p>
          </div>

          <div className="rounded-md border border-white/[0.08] bg-[#17191F]/60 p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#F4F4F5]">
              <MapPin className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
              <span>{pick('Lokasi Opsional (1× Saja)', 'Optional Location (One-Time)')}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
              {pick(
                'Hanya untuk memilih aturan kanal Wi-Fi negara Anda. Untuk mencari posisi, browser atau sistem operasi dapat memakai layanan lokasi pembuatnya (misalnya Google atau Apple). JunNet mengubah koordinat menjadi kode region lalu langsung membuangnya. Tanpa lokasi, region diambil dari zona waktu atau pilihan Anda.',
                'Only used to pick the Wi-Fi channel rules of your country. To find the position, the browser or operating system may use its maker\'s location service (for example Google or Apple). JunNet turns the coordinates into a region code and discards them right away. Without location, the region comes from your time zone or your own choice.',
              )}
            </p>
          </div>

          <div className="rounded-md border border-white/[0.08] bg-[#17191F]/60 p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#F4F4F5]">
              <Globe className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
              <span>{pick('Server Uji Publik Langsung', 'Direct Public Test Endpoints')}</span>
            </div>
            <p
              data-testid="junnet-consent-hosts"
              className="mt-1.5 text-xs leading-relaxed break-words text-[#A1A1AA]"
            >
              {pick(
                `Speedtest dan cek TLS menghubungi speed.cloudflare.com; uji DoH menghubungi ${dohHosts}. Yang dikirim adalah data acak dan kueri DNS untuk example.com. Server itu dapat melihat alamat IP publik Anda (sehingga juga perkiraan lokasi dan ISP), jenis browser, dan bahwa permintaan datang dari JunTools. Hasil hanya disimpan di tab ini sampai ditutup atau izin dicabut.`,
                `The speed test and TLS check contact speed.cloudflare.com; the DoH test contacts ${dohHosts}. They receive random data and a DNS query for example.com. These servers can see your public IP address (and from it your approximate location and ISP), your browser type, and that the request comes from JunTools. Results stay in this tab until you close it or withdraw consent.`,
              )}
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
              <span>
                {requesting
                  ? pick('Menunggu izin lokasi…', 'Waiting for location…')
                  : pick('Izinkan & Deteksi Region dari Lokasi', 'Allow & Detect Region from Location')}
              </span>
            </button>

            <button
              type="button"
              id="junnet-consent-skip-btn"
              data-testid="junnet-consent-skip-btn"
              onClick={handleSkipLocation}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-white/[0.12] bg-[#17191F] px-4 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-white/[0.22] hover:bg-[#1E2028] disabled:opacity-60"
            >
              <span>
                {pick('Izinkan Tanpa Lokasi', 'Allow Without Location')}
              </span>
            </button>
          </div>

          <label className="flex flex-col gap-1 text-xs text-[#A1A1AA] sm:items-end">
            <span className="font-mono text-[11px] text-[#71717A]">
              {pick('Region Wi-Fi (jika tanpa lokasi)', 'Wi-Fi region (if no location)')}
            </span>
            <select
              aria-label={pick('Pilih region regulasi Wi-Fi manual', 'Select manual Wi-Fi regulation region')}
              data-testid="junnet-consent-region-select"
              value={selectedManualRegion}
              onChange={(event) => setSelectedManualRegion(event.target.value as RegionCode)}
              className="min-h-[44px] rounded-md border border-white/[0.10] bg-[#0A0A0C] px-3 text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[36px]"
            >
              {REGION_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {pick(opt.label.id, opt.label.en)}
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
  const { pick } = useT()
  const consent = useJunNetConsent()
  const [device] = useState(() => collectDeviceProfile())
  const regionMeta = getRegionOption(consent.regionCode)
  const regionSource =
    consent.locationMode === 'geolocation'
      ? pick('dari lokasi', 'from location')
      : consent.locationMode === 'manual'
        ? pick('dipilih manual', 'chosen manually')
        : consent.locationIssue === 'denied'
          ? pick('dari zona waktu, lokasi ditolak', 'from time zone, location denied')
          : consent.locationIssue
            ? pick('dari zona waktu, lokasi tidak tersedia', 'from time zone, location unavailable')
            : pick('dari zona waktu', 'from time zone')

  return (
    <div
      data-testid="junnet-context-strip"
      className="flex flex-col gap-2.5 rounded-lg border border-white/[0.08] bg-[#111216] px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[#A1A1AA]">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#F4F4F5]">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
          <span>{pick(device.osLabel.id, device.osLabel.en)}</span>
          <span className="text-[#71717A]">·</span>
          <span className="text-[#A1A1AA]">
            {device.browser ?? pick('Browser lain', 'Other browser')}
          </span>
        </span>

        {device.hardwareConcurrency !== null && (
          <span className="font-mono text-[11px] text-[#71717A]">
            {device.hardwareConcurrency} {pick('core', 'cores')}
            {device.deviceMemoryGb !== null ? ` · ${formatDeviceMemory(device.deviceMemoryGb)}` : ''}
          </span>
        )}

        <span className="font-mono text-[11px] text-[#71717A]">
          {pick('Regulasi:', 'Regulation:')}{' '}
          <span className="text-[#F4F4F5]">{regionMeta.code}</span>
          {regionMeta.authority && ` (${regionMeta.authority})`} · {regionSource}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1.5">
          <span className="sr-only">
            {pick('Ganti region regulasi Wi-Fi', 'Switch Wi-Fi regulation region')}
          </span>
          <select
            aria-label={pick('Ganti region regulasi Wi-Fi', 'Switch Wi-Fi regulation region')}
            data-testid="junnet-strip-region-select"
            value={consent.regionCode}
            onChange={(event) => setJunNetRegion(event.target.value as RegionCode)}
            className="min-h-[44px] rounded-md border border-white/[0.10] bg-[#0A0A0C] px-2.5 text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[30px]"
          >
            {REGION_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {pick(opt.label.id, opt.label.en)}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          data-testid="junnet-consent-reset-btn"
          onClick={resetJunNetConsent}
          title={pick(
            'Menghentikan pengujian yang berjalan dan menghapus hasil yang tersimpan di tab ini',
            'Stops running tests and deletes the results stored in this tab',
          )}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-[11px] font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.18] hover:text-[#F4F4F5] sm:min-h-[30px]"
        >
          <RotateCcw className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
          <span>{pick('Cabut Izin', 'Withdraw Consent')}</span>
        </button>
      </div>
    </div>
  )
}
