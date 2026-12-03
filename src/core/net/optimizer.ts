import type { DeviceProfile } from './device-profile'
import type { DohResult } from './doh'
import { pickFastestResolver } from './doh'
import type { RegionCode } from './region'
import { getResolverById, PUBLIC_RESOLVERS, type ResolverId } from './resolvers'
import type { SpeedtestResult } from './speedtest'
import {
  getWifiRegDomain,
  type ChannelWidthMHz,
  type WifiBand,
} from './wifi-regdomain'

export type EnvironmentProfile = 'home' | 'dense' | 'public' | 'gaming'
export type ConnectionLinkType = 'wifi' | 'ethernet' | 'pppoe'

export interface EnvironmentMeta {
  id: EnvironmentProfile
  label: string
  shortLabel: string
  description: string
}

export const ENVIRONMENT_PROFILES: readonly EnvironmentMeta[] = [
  {
    id: 'home',
    label: 'Rumah / Sepi',
    shortLabel: 'Rumah',
    description: 'Sedikit router tetangga, kendali penuh atas AP/router sendiri.',
  },
  {
    id: 'dense',
    label: 'Kost / Apartemen Padat',
    shortLabel: 'Kost / Apt',
    description: 'Banyak SSID tetangga, interferensi 2.4 GHz tinggi, butuh kanal bersih.',
  },
  {
    id: 'public',
    label: 'Kampus / Kafe',
    shortLabel: 'Kampus / Kafe',
    description: 'Access Point dikelola pihak lain; optimasi fokus ke DNS terenkripsi & band 5 GHz.',
  },
  {
    id: 'gaming',
    label: 'Gaming / Low-Latency',
    shortLabel: 'Gaming',
    description: 'Prioritas kestabilan RTT/jitter minimal & resolusi DNS tercepat.',
  },
] as const

export interface OptimizerConfig {
  resolverId: ResolverId | 'custom'
  dnsPrimaryV4: string
  dnsSecondaryV4: string
  dnsPrimaryV6: string
  dnsSecondaryV6: string
  dotHostname: string
  dohTemplate: string
  band: WifiBand
  channel: number
  channelWidth: ChannelWidthMHz
  mtu: number
  applyMtu: boolean
  interfaceWindows: string
  interfaceMacOs: string
  interfaceLinux: string
}

export interface OptimizerPresetOutput {
  config: OptimizerConfig
  rationale: string[]
  usedMeasuredDoh: boolean
  usedMeasuredSpeedtest: boolean
  managedApNotice?: string
}

export interface TradeoffRating {
  interferenceResistance: 'Tinggi' | 'Sedang' | 'Rendah'
  throughputPotential: 'Tinggi' | 'Sedang' | 'Dasar'
  deviceCompatibility: 'Sangat Luas' | 'Modern (Wi-Fi 5+)' | 'Terbatas (Wi-Fi 6E/7)'
  notes: string[]
}

export function computeOptimalPreset(params: {
  environment: EnvironmentProfile
  linkType: ConnectionLinkType
  region: RegionCode
  device: DeviceProfile
  dohResults?: readonly DohResult[] | null
  speedtest?: SpeedtestResult | null
}): OptimizerPresetOutput {
  const { environment, linkType, region, device, dohResults, speedtest } = params
  const domain = getWifiRegDomain(region)
  const rationale: string[] = []

  // 1. Pick resolver: measured fastest DoH wins; otherwise sensible default per environment
  const fastest = dohResults?.length ? pickFastestResolver(dohResults) : null
  const usedMeasuredDoh = Boolean(fastest)
  let resolver = fastest ? getResolverById(fastest.resolverId) : undefined

  if (resolver && fastest && fastest.averageMs !== null) {
    rationale.push(
      `DNS memilih ${resolver.name} berdasarkan hasil benchmark DoH nyata (${fastest.averageMs.toFixed(1)} ms rata-rata${fastest.status === 'opaque' ? ', opaque RTT' : ''}).`,
    )
  } else if (environment === 'public') {
    resolver = getResolverById('cloudflare-security') ?? PUBLIC_RESOLVERS[0]
    rationale.push(
      `Belum ada hasil benchmark DoH lokal — memilih ${resolver.name} (DNS terenkripsi + blokir domain berbahaya) untuk jaringan publik.`,
    )
  } else {
    resolver = getResolverById('cloudflare') ?? PUBLIC_RESOLVERS[0]
    rationale.push(
      `Belum ada hasil benchmark DoH lokal — memilih ${resolver.name} sebagai baseline latensi rendah. Jalankan Speedtest & DoH untuk hasil paling akurat.`,
    )
  }

  // 2. Band, Channel, Channel Width
  let band: WifiBand = '5'
  let channel = domain.defaultChannel5
  let channelWidth: ChannelWidthMHz = 80
  let managedApNotice: string | undefined

  if (environment === 'home') {
    band = '5'
    channel = domain.defaultChannel5
    channelWidth = 80
    rationale.push(
      `Lingkungan sepi: gunakan 5 GHz kanal ${channel} (non-DFS untuk region ${region}) @ 80 MHz untuk throughput tinggi tanpa gangguan radar.`,
    )
  } else if (environment === 'dense') {
    band = '5'
    channel = domain.channels5NonDfs[0] ?? 149
    channelWidth = 40
    rationale.push(
      `Lingkungan padat: lebar kanal dibatasi 40 MHz di 5 GHz (kanal ${channel}) agar tidak tumpang tindih dengan AP tetangga. Jika terpaksa 2.4 GHz, kunci ke Ch 1/6/11 @ 20 MHz.`,
    )
  } else if (environment === 'public') {
    band = '5'
    channel = domain.defaultChannel5
    channelWidth = 40
    managedApNotice =
      'Di Wi-Fi kampus/kafe, Access Point dikelola administrator sehingga kanal & lebar kanal router tidak bisa Anda ubah. Pengaturan kanal di bawah hanya relevan jika Anda memakai hotspot pribadi; fokus utama adalah mengaktifkan DNS terenkripsi (DoH/DoT) dan memilih SSID 5 GHz.'
    rationale.push(
      'Jaringan publik: prioritaskan DNS terenkripsi (DoH/DoT) untuk mencegah DNS spoofing/snooping di jaringan bersama dan pilih SSID 5 GHz jika tersedia.',
    )
  } else {
    // gaming
    if (domain.band6Allowed && device.hardwareConcurrency !== null && device.hardwareConcurrency >= 8) {
      band = '5'
      channel = domain.defaultChannel5
      channelWidth = 80
      rationale.push(
        `Gaming: 5 GHz kanal ${channel} @ 80 MHz (atau 6 GHz LPI jika router & kartu Wi-Fi mendukung 6E/7). Kabel Ethernet tetap paling disarankan untuk jitter mendekati 0 ms.`,
      )
    } else {
      band = '5'
      channel = domain.defaultChannel5
      channelWidth = 80
      rationale.push(
        `Gaming: 5 GHz kanal ${channel} (non-DFS) @ 80 MHz untuk latensi konsisten; gunakan kabel Ethernet bila memungkinkan.`,
      )
    }
  }

  // 3. MTU & link type
  const mtu = linkType === 'pppoe' ? 1492 : 1500
  const applyMtu = linkType === 'pppoe'
  if (linkType === 'pppoe') {
    rationale.push(
      'Koneksi PPPoE memiliki overhead header 8 byte — MTU 1492 mencegah fragmentasi paket dan stall pada koneksi HTTPS/TLS.',
    )
  } else if (linkType === 'ethernet') {
    rationale.push('Koneksi Ethernet standar menggunakan MTU 1500 tanpa overhead PPPoE lokal.')
  } else {
    rationale.push('MTU Wi-Fi standar 1500 (biarkan default OS kecuali ISP/router Anda memakai PPPoE tanpa MSS clamping).')
  }

  // 4. Incorporate measured speedtest & device info honestly
  const usedMeasuredSpeedtest = Boolean(
    speedtest && (speedtest.pingMs !== null || speedtest.downloadMbps !== null),
  )
  if (speedtest && speedtest.pingMs !== null) {
    if (speedtest.jitterMs !== null && speedtest.jitterMs > 15) {
      rationale.push(
        `Speedtest mendeteksi jitter cukup tinggi (${speedtest.jitterMs.toFixed(1)} ms, ping ${speedtest.pingMs.toFixed(1)} ms) — hindari lebar kanal 160 MHz dan kurangi interferensi 2.4 GHz.`,
      )
      if (channelWidth > 40) channelWidth = 40
    } else {
      rationale.push(
        `Baseline speedtest lokal: ping ${speedtest.pingMs.toFixed(1)} ms${speedtest.downloadMbps ? `, unduh ${speedtest.downloadMbps.toFixed(1)} Mbps` : ''}.`,
      )
    }
  }

  if (device.connection.supported && device.connection.saveData) {
    rationale.push('Mode Hemat Data browser aktif — pertimbangkan DNS pemblokir pelacak (AdGuard / Cloudflare Security) untuk mengurangi beban request.')
  }

  const defaultWinIface = linkType === 'ethernet' ? 'Ethernet' : 'Wi-Fi'
  const defaultMacIface = linkType === 'ethernet' ? 'Ethernet' : 'Wi-Fi'
  const defaultLinuxIface = linkType === 'ethernet' ? 'Wired connection 1' : 'Wi-Fi'

  return {
    config: {
      resolverId: resolver.id,
      dnsPrimaryV4: resolver.ipv4[0],
      dnsSecondaryV4: resolver.ipv4[1],
      dnsPrimaryV6: resolver.ipv6[0],
      dnsSecondaryV6: resolver.ipv6[1],
      dotHostname: resolver.dot,
      dohTemplate: resolver.doh,
      band,
      channel,
      channelWidth,
      mtu,
      applyMtu,
      interfaceWindows: defaultWinIface,
      interfaceMacOs: defaultMacIface,
      interfaceLinux: defaultLinuxIface,
    },
    rationale,
    usedMeasuredDoh,
    usedMeasuredSpeedtest,
    managedApNotice,
  }
}

export function evaluateTradeoffs(config: OptimizerConfig, env: EnvironmentProfile): TradeoffRating {
  const notes: string[] = []
  let interferenceResistance: TradeoffRating['interferenceResistance'] = 'Sedang'
  let throughputPotential: TradeoffRating['throughputPotential'] = 'Sedang'
  let deviceCompatibility: TradeoffRating['deviceCompatibility'] = 'Modern (Wi-Fi 5+)'

  if (config.band === '2.4') {
    deviceCompatibility = 'Sangat Luas'
    if (config.channelWidth === 20) {
      interferenceResistance = [1, 6, 11].includes(config.channel) ? 'Sedang' : 'Rendah'
      throughputPotential = 'Dasar'
      if (![1, 6, 11].includes(config.channel)) {
        notes.push('Kanal 2.4 GHz selain 1, 6, atau 11 akan tumpang tindih dengan kanal tetangga dan memicu retransmisi.')
      } else {
        notes.push('2.4 GHz @ 20 MHz pada Ch 1/6/11 memberi jangkauan tembus tembok terbaik dengan interferensi paling terkendali.')
      }
    } else {
      interferenceResistance = 'Rendah'
      throughputPotential = 'Sedang'
      notes.push('40 MHz pada 2.4 GHz memakan hampir 2/3 spektrum — sangat rentan interferensi di lingkungan padat.')
    }
  } else if (config.band === '5') {
    deviceCompatibility = 'Modern (Wi-Fi 5+)'
    if (config.channelWidth === 20) {
      interferenceResistance = 'Tinggi'
      throughputPotential = 'Dasar'
      notes.push('5 GHz @ 20 MHz paling stabil di gedung ekstrem padat, namun kecepatan puncak terbatas.')
    } else if (config.channelWidth === 40) {
      interferenceResistance = 'Tinggi'
      throughputPotential = 'Sedang'
      notes.push('5 GHz @ 40 MHz adalah titik seimbang terbaik untuk kost/apartemen padat (stabil & responsif).')
    } else if (config.channelWidth === 80) {
      interferenceResistance = env === 'dense' ? 'Sedang' : 'Tinggi'
      throughputPotential = 'Tinggi'
      notes.push('5 GHz @ 80 MHz memberikan throughput gigabit-class yang ideal untuk rumah dan gaming.')
    } else {
      interferenceResistance = 'Rendah'
      throughputPotential = 'Tinggi'
      notes.push('5 GHz @ 160 MHz wajib menggunakan kanal DFS; rentan terputus sementara bila radar terdeteksi atau lingkungan padat.')
    }
  } else {
    deviceCompatibility = 'Terbatas (Wi-Fi 6E/7)'
    interferenceResistance = 'Tinggi'
    throughputPotential = 'Tinggi'
    notes.push('6 GHz sangat bersih dari perangkat lama, tetapi jangkauan menembus dinding paling pendek dan memerlukan klien Wi-Fi 6E/7.')
  }

  if (config.mtu < 1492) {
    notes.push(`MTU ${config.mtu} lebih kecil dari standar (1492/1500); hanya gunakan jika jaringan VPN/tunnel membutuhkannya.`)
  } else if (config.mtu > 1500) {
    notes.push(`MTU ${config.mtu} (Jumbo Frame) hanya bekerja di LAN Ethernet lokal yang seluruh switch & NIC-nya mendukung Jumbo Frame.`)
  }

  return {
    interferenceResistance,
    throughputPotential,
    deviceCompatibility,
    notes,
  }
}
