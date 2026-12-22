import { isMacOs } from '../platform'
import type { LocalizedText } from './localized'
import { getLocalTimeZone } from './region'

/**
 * Local-only hardware, OS, browser, and Network Information API profiler.
 * Every value is read directly from standard Web APIs in memory — nothing is guessed or fabricated.
 * When a browser omits an API (for instance Safari/Firefox do not expose `deviceMemory` or
 * `navigator.connection`), the field is explicitly `null` so the UI says that it is not exposed.
 */

export type DetectedOs = 'windows' | 'macos' | 'linux' | 'android' | 'ios' | 'chromeos' | 'unknown'

export interface NetworkInformationSnapshot {
  supported: boolean
  effectiveType: string | null
  type: string | null
  downlinkMbps: number | null
  rttMs: number | null
  saveData: boolean | null
}

export interface DeviceProfile {
  os: DetectedOs
  osLabel: LocalizedText
  /** Null when the user agent does not match a known browser. */
  browser: string | null
  userAgent: string
  platform: string | null
  hardwareConcurrency: number | null
  deviceMemoryGb: number | null
  maxTouchPoints: number
  isMobile: boolean
  screenWidth: number
  screenHeight: number
  devicePixelRatio: number
  timeZone: string
  language: string
  languages: readonly string[]
  online: boolean
  isSecureContext: boolean
  protocol: string
  cookieEnabled: boolean
  doNotTrack: string | null
  globalPrivacyControl: boolean | null
  connection: NetworkInformationSnapshot
  uaChPlatform: string | null
  uaChBrands: string | null
}

interface NavigatorConnectionLike {
  effectiveType?: string
  type?: string
  downlink?: number
  rtt?: number
  saveData?: boolean
}

interface NavigatorExtended extends Navigator {
  deviceMemory?: number
  connection?: NavigatorConnectionLike
  mozConnection?: NavigatorConnectionLike
  webkitConnection?: NavigatorConnectionLike
  globalPrivacyControl?: boolean
  userAgentData?: {
    platform?: string
    mobile?: boolean
    brands?: ReadonlyArray<{ brand: string; version: string }>
  }
}

/** `maxTouchPoints` tells an iPad, which presents itself as a Mac, apart from a real Mac. */
export function detectOs(ua: string, plat: string, maxTouchPoints: number): DetectedOs {
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios'
  if (/Macintosh/i.test(ua) && maxTouchPoints > 1) return 'ios'
  if (/Android/i.test(ua)) return 'android'
  if (/CrOS/i.test(ua)) return 'chromeos'
  if (/Windows|Win32|Win64/i.test(ua) || /Win/i.test(plat)) return 'windows'
  if (isMacOs(ua, plat)) return 'macos'
  if (/Linux|X11/i.test(ua) || /Linux/i.test(plat)) return 'linux'
  return 'unknown'
}

export function formatOsLabel(os: DetectedOs): LocalizedText {
  const names: Record<Exclude<DetectedOs, 'unknown'>, string> = {
    windows: 'Windows',
    macos: 'macOS',
    linux: 'Linux',
    android: 'Android',
    ios: 'iOS / iPadOS',
    chromeos: 'ChromeOS',
  }
  if (os === 'unknown') return { id: 'OS tidak teridentifikasi', en: 'Unidentified OS' }
  return { id: names[os], en: names[os] }
}

export function detectBrowser(userAgent: string): string | null {
  if (/Edg(?:A|iOS)?\//.test(userAgent)) return 'Microsoft Edge'
  if (/OPR\/|OPiOS\/|OPT\//.test(userAgent)) return 'Opera'
  if (/SamsungBrowser\//.test(userAgent)) return 'Samsung Internet'
  if (/Firefox\/|FxiOS\//.test(userAgent)) return 'Firefox'
  if (/CriOS\//.test(userAgent)) return 'Chrome (iOS)'
  if (/Chrome\/|Chromium\//.test(userAgent)) return 'Chrome / Chromium'
  if (/Safari\//.test(userAgent)) return 'Safari'
  return null
}

/** Browsers cap the reported value at 8 or 32 GB, so those two mean "at least". */
export function formatDeviceMemory(gigabytes: number): string {
  return `${gigabytes === 8 || gigabytes >= 32 ? '≥' : '~'}${gigabytes} GB RAM`
}

export function collectDeviceProfile(): DeviceProfile {
  const nav = (typeof navigator !== 'undefined' ? navigator : undefined) as NavigatorExtended | undefined
  const ua = nav?.userAgent ?? ''
  const plat = nav?.platform ?? ''
  const maxTouchPoints = typeof nav?.maxTouchPoints === 'number' ? nav.maxTouchPoints : 0
  const os = detectOs(ua, plat, maxTouchPoints)
  const conn = nav?.connection ?? nav?.mozConnection ?? nav?.webkitConnection
  const uaCh = nav?.userAgentData
  const brands = uaCh?.brands
    // Chromium adds a random placeholder such as "Not)A;Brand"
    ?.filter((b) => !/not.?a.?brand/i.test(b.brand))
    .map((b) => `${b.brand} ${b.version}`)
    .join(', ')

  return {
    os,
    osLabel: formatOsLabel(os),
    browser: detectBrowser(ua),
    userAgent: ua,
    platform: plat || null,
    hardwareConcurrency:
      typeof nav?.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0
        ? nav.hardwareConcurrency
        : null,
    deviceMemoryGb:
      typeof nav?.deviceMemory === 'number' && nav.deviceMemory > 0 ? nav.deviceMemory : null,
    maxTouchPoints,
    isMobile: os === 'android' || os === 'ios' || Boolean(uaCh?.mobile),
    screenWidth: typeof window !== 'undefined' ? window.screen.width : 0,
    screenHeight: typeof window !== 'undefined' ? window.screen.height : 0,
    devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    timeZone: getLocalTimeZone(),
    language: nav?.language ?? 'id',
    languages: nav?.languages ? [...nav.languages] : [],
    online: nav ? nav.onLine : true,
    isSecureContext: typeof window !== 'undefined' ? Boolean(window.isSecureContext) : false,
    protocol: typeof window !== 'undefined' ? window.location.protocol : 'https:',
    cookieEnabled: Boolean(nav?.cookieEnabled),
    doNotTrack: nav?.doNotTrack ?? null,
    globalPrivacyControl:
      typeof nav?.globalPrivacyControl === 'boolean' ? nav.globalPrivacyControl : null,
    connection: {
      supported: Boolean(conn),
      effectiveType: conn?.effectiveType ?? null,
      type: conn?.type ?? null,
      downlinkMbps: typeof conn?.downlink === 'number' ? conn.downlink : null,
      rttMs: typeof conn?.rtt === 'number' ? conn.rtt : null,
      saveData: typeof conn?.saveData === 'boolean' ? conn.saveData : null,
    },
    uaChPlatform: uaCh?.platform ?? null,
    uaChBrands: brands && brands.length > 0 ? brands : null,
  }
}
