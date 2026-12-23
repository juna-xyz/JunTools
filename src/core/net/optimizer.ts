import { tr } from '../locale'
import type { DeviceProfile } from './device-profile'
import type { DohResult } from './doh'
import { pickFastestResolver } from './doh'
import type { LocalizedText } from './localized'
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
  label: LocalizedText
  description: LocalizedText
}

export const ENVIRONMENT_PROFILES: readonly EnvironmentMeta[] = [
  {
    id: 'home',
    label: { id: 'Rumah / Sepi', en: 'Home / Quiet' },
    description: {
      id: 'Sedikit router tetangga, kendali penuh atas AP/router sendiri.',
      en: 'Few neighbouring routers, full control of your own router.',
    },
  },
  {
    id: 'dense',
    label: { id: 'Kost / Apartemen Padat', en: 'Dorm / Dense Apartments' },
    description: {
      id: 'Banyak SSID tetangga, interferensi 2.4 GHz tinggi, butuh kanal bersih.',
      en: 'Many neighbouring networks, high 2.4 GHz interference, needs clean channels.',
    },
  },
  {
    id: 'public',
    label: { id: 'Kampus / Kafe', en: 'Campus / Café' },
    description: {
      id: 'Access Point dikelola pihak lain; optimasi fokus ke DNS terenkripsi & band 5 GHz.',
      en: 'Someone else runs the access point; focus on encrypted DNS and the 5 GHz band.',
    },
  },
  {
    id: 'gaming',
    label: { id: 'Gaming / Latensi Rendah', en: 'Gaming / Low Latency' },
    description: {
      id: 'Prioritas kestabilan RTT/jitter minimal & resolusi DNS tercepat.',
      en: 'Puts stable round trips, minimal jitter and fast DNS first.',
    },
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
  interferenceResistance: string
  throughputPotential: string
  deviceCompatibility: string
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
      tr(`DNS memilih ${resolver.name} berdasarkan hasil benchmark DoH nyata (${fastest.averageMs.toFixed(1)} ms rata-rata${fastest.status === 'opaque' ? ', opaque RTT' : ''}).`, `DNS uses ${resolver.name}, the fastest in your own DoH benchmark (${fastest.averageMs.toFixed(1)} ms on average${fastest.status === 'opaque' ? ', opaque RTT' : ''}).`),
    )
  } else if (environment === 'public') {
    resolver = getResolverById('cloudflare-security') ?? PUBLIC_RESOLVERS[0]
    rationale.push(
      tr(`Belum ada hasil benchmark DoH lokal — memilih ${resolver.name} (DNS terenkripsi + blokir domain berbahaya) untuk jaringan publik.`, `No local DoH benchmark yet — using ${resolver.name} (encrypted DNS that blocks malicious domains) for public networks.`),
    )
  } else {
    resolver = getResolverById('cloudflare') ?? PUBLIC_RESOLVERS[0]
    rationale.push(
      tr(`Belum ada hasil benchmark DoH lokal — memilih ${resolver.name} sebagai baseline latensi rendah. Jalankan Speedtest & DoH untuk hasil paling akurat.`, `No local DoH benchmark yet — using ${resolver.name} as a low-latency default. Run Speedtest & DoH for a measured choice.`),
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
      tr(`Lingkungan sepi: gunakan 5 GHz kanal ${channel} (non-DFS untuk region ${region}) @ 80 MHz untuk throughput tinggi tanpa gangguan radar.`, `Quiet area: use 5 GHz channel ${channel} (non-DFS in region ${region}) @ 80 MHz for high throughput without radar interruptions.`),
    )
  } else if (environment === 'dense') {
    band = '5'
    channel = domain.channels5NonDfs[0] ?? 149
    channelWidth = 40
    rationale.push(
      tr(`Lingkungan padat: lebar kanal dibatasi 40 MHz di 5 GHz (kanal ${channel}) agar tidak tumpang tindih dengan AP tetangga. Jika terpaksa 2.4 GHz, kunci ke Ch 1/6/11 @ 20 MHz.`, `Dense area: channel width is limited to 40 MHz on 5 GHz (channel ${channel}) to avoid overlapping with neighbours. If you must use 2.4 GHz, stay on Ch 1/6/11 @ 20 MHz.`),
    )
  } else if (environment === 'public') {
    band = '5'
    channel = domain.defaultChannel5
    channelWidth = 40
    managedApNotice =
      tr('Di Wi-Fi kampus/kafe, Access Point dikelola administrator sehingga kanal & lebar kanal router tidak bisa Anda ubah. Pengaturan kanal di bawah hanya relevan jika Anda memakai hotspot pribadi; fokus utama adalah mengaktifkan DNS terenkripsi (DoH/DoT) dan memilih SSID 5 GHz.', 'On campus or café Wi-Fi an administrator runs the access point, so you cannot change its channel or width. The channel settings below only matter for your own hotspot; focus on encrypted DNS (DoH/DoT) and pick a 5 GHz network.')
    rationale.push(
      tr('Jaringan publik: prioritaskan DNS terenkripsi (DoH/DoT) untuk mencegah DNS spoofing/snooping di jaringan bersama dan pilih SSID 5 GHz jika tersedia.', 'Public network: encrypted DNS (DoH/DoT) comes first, against DNS spoofing and snooping on a shared network. Pick a 5 GHz network if there is one.'),
    )
  } else {
    // gaming
    if (domain.band6Allowed && device.hardwareConcurrency !== null && device.hardwareConcurrency >= 8) {
      band = '5'
      channel = domain.defaultChannel5
      channelWidth = 80
      rationale.push(
        tr(`Gaming: 5 GHz kanal ${channel} @ 80 MHz (atau 6 GHz LPI jika router & kartu Wi-Fi mendukung 6E/7). Kabel Ethernet tetap paling disarankan untuk jitter mendekati 0 ms.`, `Gaming: 5 GHz channel ${channel} @ 80 MHz (or 6 GHz LPI if the router and Wi-Fi card support 6E/7). An Ethernet cable is still the best choice for near-zero jitter.`),
      )
    } else {
      band = '5'
      channel = domain.defaultChannel5
      channelWidth = 80
      rationale.push(
        tr(`Gaming: 5 GHz kanal ${channel} (non-DFS) @ 80 MHz untuk latensi konsisten; gunakan kabel Ethernet bila memungkinkan.`, `Gaming: 5 GHz channel ${channel} (non-DFS) @ 80 MHz for consistent latency; use an Ethernet cable if you can.`),
      )
    }
  }

  // 3. MTU & link type
  const mtu = linkType === 'pppoe' ? 1492 : 1500
  const applyMtu = linkType === 'pppoe'
  if (linkType === 'pppoe') {
    rationale.push(
      tr('Koneksi PPPoE memiliki overhead header 8 byte — MTU 1492 mencegah fragmentasi paket dan stall pada koneksi HTTPS/TLS.', 'PPPoE adds an 8-byte header — MTU 1492 prevents packet fragmentation and stalled HTTPS/TLS connections.'),
    )
  } else if (linkType === 'ethernet') {
    rationale.push(tr('Koneksi Ethernet standar menggunakan MTU 1500 tanpa overhead PPPoE lokal.', 'Standard Ethernet uses MTU 1500 without local PPPoE overhead.'))
  } else {
    rationale.push(tr('MTU Wi-Fi standar 1500 (biarkan default OS kecuali ISP/router Anda memakai PPPoE tanpa MSS clamping).', 'The standard Wi-Fi MTU is 1500 (keep the OS default unless your ISP or router uses PPPoE without MSS clamping).'))
  }

  // 4. Incorporate measured speedtest & device info honestly
  const usedMeasuredSpeedtest = Boolean(
    speedtest && (speedtest.pingMs !== null || speedtest.downloadMbps !== null),
  )
  if (speedtest && speedtest.pingMs !== null) {
    if (speedtest.jitterMs !== null && speedtest.jitterMs > 15) {
      rationale.push(
        tr(`Speedtest mendeteksi jitter cukup tinggi (${speedtest.jitterMs.toFixed(1)} ms, ping ${speedtest.pingMs.toFixed(1)} ms) — hindari lebar kanal 160 MHz dan kurangi interferensi 2.4 GHz.`, `The speed test found high jitter (${speedtest.jitterMs.toFixed(1)} ms, ping ${speedtest.pingMs.toFixed(1)} ms) — avoid 160 MHz channels and reduce 2.4 GHz interference.`),
      )
      if (channelWidth > 40) channelWidth = 40
    } else {
      rationale.push(
        tr(`Baseline speedtest lokal: ping ${speedtest.pingMs.toFixed(1)} ms${speedtest.downloadMbps ? `, unduh ${speedtest.downloadMbps.toFixed(1)} Mbps` : ''}.`, `Local speed test baseline: ping ${speedtest.pingMs.toFixed(1)} ms${speedtest.downloadMbps ? `, download ${speedtest.downloadMbps.toFixed(1)} Mbps` : ''}.`),
      )
    }
  }

  if (device.connection.supported && device.connection.saveData) {
    rationale.push(tr('Mode Hemat Data browser aktif — pertimbangkan DNS pemblokir pelacak (AdGuard) untuk mengurangi beban request.', 'The browser’s Data Saver is on — consider a tracker-blocking DNS (AdGuard) to cut down on requests.'))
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
  let interferenceResistance: string = tr('Sedang', 'Medium')
  let throughputPotential: string = tr('Sedang', 'Medium')
  let deviceCompatibility: string = 'Modern (Wi-Fi 5+)'

  if (config.band === '2.4') {
    deviceCompatibility = tr('Sangat Luas', 'Very broad')
    if (config.channelWidth === 20) {
      interferenceResistance = [1, 6, 11].includes(config.channel) ? tr('Sedang', 'Medium') : tr('Rendah', 'Low')
      throughputPotential = tr('Dasar', 'Basic')
      if (![1, 6, 11].includes(config.channel)) {
        notes.push(tr('Kanal 2.4 GHz selain 1, 6, atau 11 akan tumpang tindih dengan kanal tetangga dan memicu retransmisi.', '2.4 GHz channels other than 1, 6 or 11 overlap with neighbouring channels and cause retransmissions.'))
      } else {
        notes.push(tr('2.4 GHz @ 20 MHz pada Ch 1/6/11 memberi jangkauan tembus tembok terbaik dengan interferensi paling terkendali.', '2.4 GHz @ 20 MHz on Ch 1/6/11 reaches best through walls with the least interference.'))
      }
    } else {
      interferenceResistance = tr('Rendah', 'Low')
      throughputPotential = tr('Sedang', 'Medium')
      notes.push(tr('40 MHz pada 2.4 GHz memakan hampir 2/3 spektrum — sangat rentan interferensi di lingkungan padat.', '40 MHz on 2.4 GHz takes almost 2/3 of the spectrum — very prone to interference in dense areas.'))
    }
  } else if (config.band === '5') {
    deviceCompatibility = 'Modern (Wi-Fi 5+)'
    if (config.channelWidth === 20) {
      interferenceResistance = tr('Tinggi', 'High')
      throughputPotential = tr('Dasar', 'Basic')
      notes.push(tr('5 GHz @ 20 MHz paling stabil di gedung ekstrem padat, namun kecepatan puncak terbatas.', '5 GHz @ 20 MHz is the most stable in very dense buildings, but the top speed is limited.'))
    } else if (config.channelWidth === 40) {
      interferenceResistance = tr('Tinggi', 'High')
      throughputPotential = tr('Sedang', 'Medium')
      notes.push(tr('5 GHz @ 40 MHz adalah titik seimbang terbaik untuk kost/apartemen padat (stabil & responsif).', '5 GHz @ 40 MHz is the best balance for dense apartments (stable and responsive).'))
    } else if (config.channelWidth === 80) {
      interferenceResistance = env === 'dense' ? tr('Sedang', 'Medium') : tr('Tinggi', 'High')
      throughputPotential = tr('Tinggi', 'High')
      notes.push(tr('5 GHz @ 80 MHz memberikan throughput gigabit-class yang ideal untuk rumah dan gaming.', '5 GHz @ 80 MHz gives gigabit-class throughput, ideal for homes and gaming.'))
    } else {
      interferenceResistance = tr('Rendah', 'Low')
      throughputPotential = tr('Tinggi', 'High')
      notes.push(tr('5 GHz @ 160 MHz wajib menggunakan kanal DFS; rentan terputus sementara bila radar terdeteksi atau lingkungan padat.', '5 GHz @ 160 MHz needs DFS channels; it can drop briefly when radar is detected or the area is dense.'))
    }
  } else {
    deviceCompatibility = tr('Terbatas (Wi-Fi 6E/7)', 'Limited (Wi-Fi 6E/7)')
    interferenceResistance = tr('Tinggi', 'High')
    throughputPotential = tr('Tinggi', 'High')
    notes.push(tr('6 GHz sangat bersih dari perangkat lama, tetapi jangkauan menembus dinding paling pendek dan memerlukan klien Wi-Fi 6E/7.', '6 GHz is free of old devices, but reaches least through walls and needs Wi-Fi 6E/7 devices.'))
  }

  if (config.mtu < 1492) {
    notes.push(tr(`MTU ${config.mtu} lebih kecil dari standar (1492/1500); hanya gunakan jika jaringan VPN/tunnel membutuhkannya.`, `MTU ${config.mtu} is below the standard (1492/1500); only use it if a VPN or tunnel needs it.`))
  } else if (config.mtu > 1500) {
    notes.push(tr(`MTU ${config.mtu} (Jumbo Frame) hanya bekerja di LAN Ethernet lokal yang seluruh switch & NIC-nya mendukung Jumbo Frame.`, `MTU ${config.mtu} (jumbo frame) only works on a wired LAN where every switch and network card supports it.`))
  }

  return {
    interferenceResistance,
    throughputPotential,
    deviceCompatibility,
    notes,
  }
}
