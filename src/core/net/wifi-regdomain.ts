import type { RegionCode } from './region'

export type WifiBand = '2.4' | '5' | '6'
export type ChannelWidthMHz = 20 | 40 | 80 | 160

export interface WifiRegDomain {
  region: RegionCode
  /** Non-overlapping 2.4 GHz channels universally safe in this region. */
  channels24Recommended: readonly number[]
  channels24Allowed: readonly number[]
  /** Preferred non-DFS 5 GHz channels to avoid radar disconnects. */
  channels5NonDfs: readonly number[]
  /** Suggested default 5 GHz channel for general use. */
  defaultChannel5: number
  /** Whether 6 GHz (Wi-Fi 6E/7 LPI) is broadly permitted. */
  band6Allowed: boolean
  channels6Preferred: readonly number[]
  caveat: string
}

const CH_24_1_11 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const
const CH_24_1_13 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] as const
const CH_24_NON_OVERLAP = [1, 6, 11] as const
const CH_6_PSC = [5, 21, 37, 53, 69, 85] as const

export const WIFI_REG_DOMAINS: Record<RegionCode, WifiRegDomain> = {
  ID: {
    region: 'ID',
    channels24Recommended: CH_24_NON_OVERLAP,
    channels24Allowed: CH_24_1_13,
    channels5NonDfs: [149, 153, 157, 161, 36, 40, 44, 48],
    defaultChannel5: 149,
    band6Allowed: false,
    channels6Preferred: CH_6_PSC,
    caveat:
      'Di Indonesia, UNII-3 (Ch 149–161) paling kompatibel lintas perangkat. Sebagian kanal 5 GHz rendah (Ch 36–64) & 6 GHz bergantung pada sertifikasi perangkat & regulasi indoor Komdigi/SDPPI terbaru — pastikan cocok dengan firmware router Anda.',
  },
  SG: {
    region: 'SG',
    channels24Recommended: CH_24_NON_OVERLAP,
    channels24Allowed: CH_24_1_13,
    channels5NonDfs: [36, 40, 44, 48, 149, 153, 157, 161, 165],
    defaultChannel5: 149,
    band6Allowed: true,
    channels6Preferred: CH_6_PSC,
    caveat: 'IMDA mengizinkan UNII-1 (36–48), UNII-3 (149–165), serta 6 GHz lower band (5925–6425 MHz) untuk LPI indoor.',
  },
  MY: {
    region: 'MY',
    channels24Recommended: CH_24_NON_OVERLAP,
    channels24Allowed: CH_24_1_13,
    channels5NonDfs: [36, 40, 44, 48, 149, 153, 157, 161, 165],
    defaultChannel5: 149,
    band6Allowed: true,
    channels6Preferred: CH_6_PSC,
    caveat: 'MCMC mendukung UNII-1 & UNII-3 non-DFS serta 6 GHz lower band indoor; pastikan perangkat bersertifikat SIRIM.',
  },
  US: {
    region: 'US',
    channels24Recommended: CH_24_NON_OVERLAP,
    channels24Allowed: CH_24_1_11,
    channels5NonDfs: [36, 40, 44, 48, 149, 153, 157, 161, 165],
    defaultChannel5: 36,
    band6Allowed: true,
    channels6Preferred: CH_6_PSC,
    caveat: 'FCC melarang kanal 12–13 di 2.4 GHz. Kanal 36–48 dan 149–165 bebas DFS; 6 GHz penuh (5925–7125 MHz) tersedia untuk LPI.',
  },
  EU: {
    region: 'EU',
    channels24Recommended: CH_24_NON_OVERLAP,
    channels24Allowed: CH_24_1_13,
    channels5NonDfs: [36, 40, 44, 48],
    defaultChannel5: 36,
    band6Allowed: true,
    channels6Preferred: CH_6_PSC,
    caveat: 'ETSI hanya menyediakan Ch 36–48 sebagai kanal non-DFS di 5 GHz (UNII-3 dibatasi daya SRD 25 mW). 6 GHz lower band diizinkan indoor.',
  },
  JP: {
    region: 'JP',
    channels24Recommended: CH_24_NON_OVERLAP,
    channels24Allowed: CH_24_1_13,
    channels5NonDfs: [36, 40, 44, 48],
    defaultChannel5: 36,
    band6Allowed: true,
    channels6Preferred: CH_6_PSC,
    caveat: 'MIC Jepang menetapkan Ch 36–48 sebagai 5 GHz non-DFS (W52 indoor) dan mengizinkan 6 GHz lower band untuk LPI.',
  },
  AU: {
    region: 'AU',
    channels24Recommended: CH_24_NON_OVERLAP,
    channels24Allowed: CH_24_1_13,
    channels5NonDfs: [36, 40, 44, 48, 149, 153, 157, 161, 165],
    defaultChannel5: 149,
    band6Allowed: true,
    channels6Preferred: CH_6_PSC,
    caveat: 'ACMA mengizinkan UNII-1 & UNII-3 non-DFS serta 6 GHz lower band (5925–6425 MHz) untuk LPI indoor.',
  },
  GLOBAL: {
    region: 'GLOBAL',
    channels24Recommended: CH_24_NON_OVERLAP,
    channels24Allowed: CH_24_1_11,
    channels5NonDfs: [36, 40, 44, 48, 149, 153, 157, 161],
    defaultChannel5: 36,
    band6Allowed: false,
    channels6Preferred: CH_6_PSC,
    caveat: 'Profil konservatif lintas negara. Verifikasi regulasi frekuensi lokal dan pastikan kode negara pada firmware router sudah sesuai.',
  },
}

export function getWifiRegDomain(region: RegionCode): WifiRegDomain {
  return WIFI_REG_DOMAINS[region] ?? WIFI_REG_DOMAINS.GLOBAL
}

export function getChannelsForBand(domain: WifiRegDomain, band: WifiBand): readonly number[] {
  if (band === '2.4') return domain.channels24Recommended
  if (band === '5') return domain.channels5NonDfs
  return domain.channels6Preferred
}

export function getAllowedWidthsForBand(band: WifiBand): readonly ChannelWidthMHz[] {
  if (band === '2.4') return [20, 40]
  if (band === '5') return [20, 40, 80, 160]
  return [40, 80, 160]
}
