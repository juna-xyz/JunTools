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
  label: string
  authority: string
}

export const REGION_OPTIONS: readonly RegionOption[] = [
  { code: 'ID', label: 'Indonesia (ID)', authority: 'Komdigi / SDPPI' },
  { code: 'SG', label: 'Singapura (SG)', authority: 'IMDA' },
  { code: 'MY', label: 'Malaysia (MY)', authority: 'MCMC' },
  { code: 'US', label: 'Amerika Serikat (US)', authority: 'FCC' },
  { code: 'EU', label: 'Eropa (EU / ETSI)', authority: 'ETSI' },
  { code: 'JP', label: 'Jepang (JP)', authority: 'MIC / TELEC' },
  { code: 'AU', label: 'Australia (AU)', authority: 'ACMA' },
  { code: 'GLOBAL', label: 'Global / Konservatif', authority: 'Lintas Regulasi' },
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

const US_TIMEZONES = new Set([
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Phoenix',
  'America/Anchorage',
  'America/Detroit',
  'America/Indiana/Indianapolis',
  'Pacific/Honolulu',
])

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
  if (US_TIMEZONES.has(timeZone) || timeZone.startsWith('US/')) return 'US'
  if (timeZone.startsWith('Europe/')) return 'EU'
  if (timeZone.startsWith('Australia/')) return 'AU'
  return 'GLOBAL'
}

/**
 * Maps coarse GPS coordinates to a regulatory domain. Uses broad country/region bounding boxes
 * and falls back to timezone if a coordinate sits in an ambiguous overlap (e.g. Batam/Singapore).
 */
export function inferRegionFromCoordinates(
  latitude: number,
  longitude: number,
  fallbackTimeZone: string = getLocalTimeZone(),
): RegionCode {
  const tzHint = inferRegionFromTimeZone(fallbackTimeZone)

  // Singapore (tiny box checked before ID/MY)
  if (latitude >= 1.13 && latitude <= 1.48 && longitude >= 103.58 && longitude <= 104.1) {
    return tzHint === 'ID' ? 'ID' : 'SG'
  }
  // Indonesia archipelago
  if (latitude >= -11.2 && latitude <= 6.2 && longitude >= 94.8 && longitude <= 141.2) {
    // Peninsular & Borneo Malaysia overlap around 0.8–7.5 N, 99.5–119.3 E
    if (latitude >= 1.2 && longitude >= 99.5 && longitude <= 119.3 && tzHint === 'MY') {
      return 'MY'
    }
    return 'ID'
  }
  // Malaysia
  if (latitude >= 0.8 && latitude <= 7.5 && longitude >= 99.5 && longitude <= 119.5) return 'MY'
  // Japan
  if (latitude >= 24 && latitude <= 46 && longitude >= 122 && longitude <= 146) return 'JP'
  // Australia
  if (latitude >= -44 && latitude <= -10 && longitude >= 112 && longitude <= 155) return 'AU'
  // Continental US + Alaska/Hawaii
  if (
    (latitude >= 24.3 && latitude <= 49.5 && longitude >= -125 && longitude <= -66.5) ||
    (latitude >= 18.8 && latitude <= 22.4 && longitude >= -160.5 && longitude <= -154.5)
  ) {
    return 'US'
  }
  // Europe (ETSI)
  if (latitude >= 34.5 && latitude <= 71.5 && longitude >= -11 && longitude <= 40) return 'EU'

  return tzHint
}

export function isRegionCode(value: string): value is RegionCode {
  return REGION_OPTIONS.some((opt) => opt.code === value)
}
