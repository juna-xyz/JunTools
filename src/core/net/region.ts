import type { LocalizedText } from './localized'

/**
 * Coarse regulatory region inference for Wi-Fi channel legality.
 *
 * Privacy guarantee: if the user opts in to browser Geolocation, coordinates are mapped to a
 * two-letter region code in memory and immediately discarded — raw latitude/longitude are NEVER
 * stored in sessionStorage/localStorage or transmitted anywhere.
 */

export type RegionCode = 'ID' | 'MY' | 'SG' | 'US' | 'EU' | 'JP' | 'AU' | 'GLOBAL'

export interface RegionOption {
  code: RegionCode
  label: LocalizedText
  /** Regulator whose Wi-Fi channel rules apply; null for the cross-border fallback profile. */
  authority: string | null
}

export const REGION_OPTIONS: readonly RegionOption[] = [
  { code: 'ID', label: { id: 'Indonesia (ID)', en: 'Indonesia (ID)' }, authority: 'Komdigi' },
  { code: 'SG', label: { id: 'Singapura (SG)', en: 'Singapore (SG)' }, authority: 'IMDA' },
  { code: 'MY', label: { id: 'Malaysia (MY)', en: 'Malaysia (MY)' }, authority: 'MCMC' },
  { code: 'US', label: { id: 'Amerika Serikat (US)', en: 'United States (US)' }, authority: 'FCC' },
  { code: 'EU', label: { id: 'Eropa (EU / ETSI)', en: 'Europe (EU / ETSI)' }, authority: 'ETSI' },
  { code: 'JP', label: { id: 'Jepang (JP)', en: 'Japan (JP)' }, authority: 'MIC' },
  { code: 'AU', label: { id: 'Australia (AU)', en: 'Australia (AU)' }, authority: 'ACMA' },
  { code: 'GLOBAL', label: { id: 'Negara lain (konservatif)', en: 'Other country (conservative)' }, authority: null },
] as const

export function getRegionOption(code: RegionCode): RegionOption {
  return REGION_OPTIONS.find((opt) => opt.code === code) ?? REGION_OPTIONS[REGION_OPTIONS.length - 1]
}

const ID_TIMEZONES = new Set([
  'Asia/Jakarta',
  'Asia/Pontianak',
  'Asia/Makassar',
  'Asia/Jayapura',
  'Asia/Ujung_Pandang',
])

const MY_TIMEZONES = new Set(['Asia/Kuala_Lumpur', 'Asia/Kuching'])

/** Zones under FCC rules, with the legacy names that browsers still report and the US territories. */
const US_TIMEZONES = new Set([
  'America/New_York',
  'America/Detroit',
  'America/Louisville',
  'America/Indianapolis',
  'America/Fort_Wayne',
  'America/Knox_IN',
  'America/Chicago',
  'America/Menominee',
  'America/Denver',
  'America/Boise',
  'America/Phoenix',
  'America/Los_Angeles',
  'America/Anchorage',
  'America/Juneau',
  'America/Sitka',
  'America/Metlakatla',
  'America/Yakutat',
  'America/Nome',
  'America/Adak',
  'America/Puerto_Rico',
  'America/St_Thomas',
  'Pacific/Honolulu',
  'Pacific/Guam',
  'Pacific/Saipan',
  'Pacific/Pago_Pago',
])
const US_TIMEZONE_PREFIX = /^(?:US|America\/(?:Indiana|Kentucky|North_Dakota))\//

export function getLocalTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export function inferRegionFromTimeZone(timeZone: string = getLocalTimeZone()): RegionCode {
  if (ID_TIMEZONES.has(timeZone)) return 'ID'
  if (timeZone === 'Asia/Singapore') return 'SG'
  if (MY_TIMEZONES.has(timeZone)) return 'MY'
  if (timeZone === 'Asia/Tokyo') return 'JP'
  if (US_TIMEZONES.has(timeZone) || US_TIMEZONE_PREFIX.test(timeZone)) return 'US'
  if (timeZone.startsWith('Europe/')) return 'EU'
  if (timeZone.startsWith('Australia/')) return 'AU'
  return 'GLOBAL'
}

/**
 * Maps coarse GPS coordinates to a regulatory domain. The country boxes are rough and reach into
 * neighbouring countries, so the time zone decides wherever two countries share a box.
 */
export function inferRegionFromCoordinates(
  latitude: number,
  longitude: number,
  fallbackTimeZone: string = getLocalTimeZone(),
): RegionCode {
  const tzHint = inferRegionFromTimeZone(fallbackTimeZone)
  /** The clock is set to a country of this continent that has no profile here (e.g. Canada, Korea). */
  const isOtherCountryIn = (...continents: string[]) =>
    tzHint === 'GLOBAL' && continents.some((name) => fallbackTimeZone.startsWith(`${name}/`))

  // Singapore, which also covers Johor Bahru (MY) and Batam (ID)
  if (latitude >= 1.13 && latitude <= 1.48 && longitude >= 103.58 && longitude <= 104.1) {
    return tzHint === 'ID' || tzHint === 'MY' ? tzHint : 'SG'
  }
  // Indonesia archipelago
  if (latitude >= -11.2 && latitude <= 6.2 && longitude >= 94.8 && longitude <= 141.2) {
    // Peninsular & Borneo Malaysia; Windows shares one zone between Kuala Lumpur and Singapore
    if (
      latitude >= 0.8 &&
      longitude >= 99.5 &&
      longitude <= 119.3 &&
      (tzHint === 'MY' || tzHint === 'SG')
    ) {
      return 'MY'
    }
    return isOtherCountryIn('Asia', 'Pacific') ? 'GLOBAL' : 'ID'
  }
  // Malaysia north of the box above
  if (latitude > 6.2 && latitude <= 7.5 && longitude >= 99.5 && longitude <= 119.5) {
    return isOtherCountryIn('Asia') ? 'GLOBAL' : 'MY'
  }
  // Japan
  if (latitude >= 24 && latitude <= 46 && longitude >= 122 && longitude <= 146) {
    return isOtherCountryIn('Asia') ? 'GLOBAL' : 'JP'
  }
  // Australia
  if (latitude >= -44 && latitude <= -10 && longitude >= 112 && longitude <= 155) {
    return isOtherCountryIn('Pacific') ? 'GLOBAL' : 'AU'
  }
  // Contiguous US and Hawaii; Alaska is recognised by its time zone below
  if (
    (latitude >= 24.3 && latitude <= 49.5 && longitude >= -125 && longitude <= -66.5) ||
    (latitude >= 18.8 && latitude <= 22.4 && longitude >= -160.5 && longitude <= -154.5)
  ) {
    return isOtherCountryIn('America') ? 'GLOBAL' : 'US'
  }
  // Europe (ETSI)
  if (latitude >= 34.5 && latitude <= 71.5 && longitude >= -11 && longitude <= 40) {
    return isOtherCountryIn('Africa', 'Asia') ? 'GLOBAL' : 'EU'
  }

  return tzHint
}

export function isRegionCode(value: string): value is RegionCode {
  return REGION_OPTIONS.some((opt) => opt.code === value)
}
