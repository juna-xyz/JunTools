import { useSyncExternalStore } from 'react'
import {
  COEP_RESTRICTED_MESSAGE,
  isCoepRestrictedDohResult,
  type DohResult,
} from '../../core/net/doh'
import {
  inferRegionFromCoordinates,
  inferRegionFromTimeZone,
  isRegionCode,
  type RegionCode,
} from '../../core/net/region'
import type { SpeedtestResult } from '../../core/net/speedtest'

const CONSENT_KEY = 'juntools.junnet.consent.v1'
const METRICS_KEY = 'juntools.junnet.metrics.v1'

export type LocationMode = 'geolocation' | 'timezone' | 'manual'

export interface JunNetConsentState {
  granted: boolean
  locationMode: LocationMode
  regionCode: RegionCode
  /** Informational note when geolocation was declined or unavailable and fell back to timezone. */
  locationNote: string | null
}

export interface JunNetMetricsSnapshot {
  speedtest: SpeedtestResult | null
  dohResults: DohResult[] | null
  updatedAt: number | null
}

type Listener = () => void
const consentListeners = new Set<Listener>()
const metricsListeners = new Set<Listener>()

function defaultConsentState(): JunNetConsentState {
  return {
    granted: false,
    locationMode: 'timezone',
    regionCode: inferRegionFromTimeZone(),
    locationNote: null,
  }
}

function loadConsentState(): JunNetConsentState {
  if (typeof window === 'undefined') return defaultConsentState()
  try {
    const raw = window.sessionStorage.getItem(CONSENT_KEY)
    if (!raw) return defaultConsentState()
    const parsed = JSON.parse(raw) as Partial<JunNetConsentState>
    const region = typeof parsed.regionCode === 'string' && isRegionCode(parsed.regionCode)
      ? parsed.regionCode
      : inferRegionFromTimeZone()
    const mode: LocationMode =
      parsed.locationMode === 'geolocation' ||
      parsed.locationMode === 'timezone' ||
      parsed.locationMode === 'manual'
        ? parsed.locationMode
        : 'timezone'
    return {
      granted: Boolean(parsed.granted),
      locationMode: mode,
      regionCode: region,
      locationNote: typeof parsed.locationNote === 'string' ? parsed.locationNote : null,
    }
  } catch {
    return defaultConsentState()
  }
}

function normalizeStoredSpeedtest(raw: SpeedtestResult | null | undefined): SpeedtestResult | null {
  if (!raw) return null
  return {
    ...raw,
    downloadStats: raw.downloadStats ?? null,
    uploadStats: raw.uploadStats ?? null,
    downloadDurationMs: typeof raw.downloadDurationMs === 'number' ? raw.downloadDurationMs : 0,
    uploadDurationMs: typeof raw.uploadDurationMs === 'number' ? raw.uploadDurationMs : 0,
  }
}

function normalizeStoredDohResults(raw: unknown): DohResult[] | null {
  if (!Array.isArray(raw)) return null
  return raw.map((entry) => {
    const item = entry as DohResult
    if (isCoepRestrictedDohResult(item)) {
      return {
        ...item,
        status: 'unsupported',
        error: COEP_RESTRICTED_MESSAGE,
      }
    }
    return item
  })
}

function loadMetricsSnapshot(): JunNetMetricsSnapshot {
  if (typeof window === 'undefined') {
    return { speedtest: null, dohResults: null, updatedAt: null }
  }
  try {
    const raw = window.sessionStorage.getItem(METRICS_KEY)
    if (!raw) return { speedtest: null, dohResults: null, updatedAt: null }
    const parsed = JSON.parse(raw) as Partial<JunNetMetricsSnapshot>
    return {
      speedtest: normalizeStoredSpeedtest(parsed.speedtest),
      dohResults: normalizeStoredDohResults(parsed.dohResults),
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : null,
    }
  } catch {
    return { speedtest: null, dohResults: null, updatedAt: null }
  }
}

let consentState: JunNetConsentState = loadConsentState()
let metricsState: JunNetMetricsSnapshot = loadMetricsSnapshot()

function persistConsent(next: JunNetConsentState): void {
  consentState = next
  try {
    window.sessionStorage.setItem(CONSENT_KEY, JSON.stringify(next))
  } catch {
    // sessionStorage unavailable (e.g. strict private browsing); keep in-memory state
  }
  consentListeners.forEach((listener) => listener())
}

function persistMetrics(next: JunNetMetricsSnapshot): void {
  metricsState = next
  try {
    window.sessionStorage.setItem(METRICS_KEY, JSON.stringify(next))
  } catch {
    // ignore
  }
  metricsListeners.forEach((listener) => listener())
}

function subscribeConsent(listener: Listener): () => void {
  consentListeners.add(listener)
  return () => consentListeners.delete(listener)
}

function getConsentSnapshot(): JunNetConsentState {
  return consentState
}

function subscribeMetrics(listener: Listener): () => void {
  metricsListeners.add(listener)
  return () => metricsListeners.delete(listener)
}

function getMetricsSnapshot(): JunNetMetricsSnapshot {
  return metricsState
}

export function useJunNetConsent(): JunNetConsentState {
  return useSyncExternalStore(subscribeConsent, getConsentSnapshot, getConsentSnapshot)
}

export function useJunNetMetrics(): JunNetMetricsSnapshot {
  return useSyncExternalStore(subscribeMetrics, getMetricsSnapshot, getMetricsSnapshot)
}

/**
 * Grants consent and optionally requests a one-time coarse Geolocation fix to determine the Wi-Fi
 * regulatory region. Coordinates are converted to a 2-letter region code in memory and discarded
 * immediately. If denied or unsupported, falls back gracefully to timezone inference.
 */
export async function grantJunNetConsentWithLocation(): Promise<JunNetConsentState> {
  const tzRegion = inferRegionFromTimeZone()

  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    const next: JunNetConsentState = {
      granted: true,
      locationMode: 'timezone',
      regionCode: tzRegion,
      locationNote: 'Geolocation tidak tersedia di browser ini — menggunakan deteksi zona waktu lokal.',
    }
    persistConsent(next)
    return next
  }

  const resolved = await new Promise<JunNetConsentState>((resolve) => {
    let settled = false
    const finish = (state: JunNetConsentState) => {
      if (settled) return
      settled = true
      resolve(state)
    }

    const fallbackTimer = setTimeout(() => {
      finish({
        granted: true,
        locationMode: 'timezone',
        regionCode: tzRegion,
        locationNote: 'Permintaan lokasi melebihi batas waktu — menggunakan deteksi zona waktu lokal.',
      })
    }, 5_000)

    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          clearTimeout(fallbackTimer)
          const regionCode = inferRegionFromCoordinates(
            pos.coords.latitude,
            pos.coords.longitude,
          )
          finish({
            granted: true,
            locationMode: 'geolocation',
            regionCode,
            locationNote:
              'Region Wi-Fi dideteksi satu kali dari lokasi lokal (koordinat mentah langsung dibuang).',
          })
        },
        () => {
          clearTimeout(fallbackTimer)
          finish({
            granted: true,
            locationMode: 'timezone',
            regionCode: tzRegion,
            locationNote: 'Izin lokasi dilewati/ditolak — menggunakan deteksi zona waktu lokal.',
          })
        },
        {
          enableHighAccuracy: false,
          timeout: 4_500,
          maximumAge: 600_000,
        },
      )
    } catch {
      clearTimeout(fallbackTimer)
      finish({
        granted: true,
        locationMode: 'timezone',
        regionCode: tzRegion,
        locationNote: 'Geolocation tidak dapat diakses — menggunakan deteksi zona waktu lokal.',
      })
    }
  })

  persistConsent(resolved)
  return resolved
}

export function grantJunNetConsentManual(region?: RegionCode): JunNetConsentState {
  const next: JunNetConsentState = {
    granted: true,
    locationMode: region ? 'manual' : 'timezone',
    regionCode: region ?? inferRegionFromTimeZone(),
    locationNote: region
      ? 'Mode manual aktif — izin lokasi dilewati.'
      : 'Izin lokasi dilewati — menggunakan deteksi zona waktu lokal.',
  }
  persistConsent(next)
  return next
}

export function setJunNetRegion(region: RegionCode): void {
  persistConsent({
    ...consentState,
    locationMode: 'manual',
    regionCode: region,
    locationNote: 'Region regulasi Wi-Fi dipilih secara manual.',
  })
}

export function resetJunNetConsent(): void {
  const fresh = defaultConsentState()
  consentState = fresh
  try {
    window.sessionStorage.removeItem(CONSENT_KEY)
  } catch {
    // ignore
  }
  consentListeners.forEach((listener) => listener())
}

export function saveSpeedtestMetrics(speedtest: SpeedtestResult): void {
  persistMetrics({
    ...metricsState,
    speedtest,
    updatedAt: Date.now(),
  })
}

export function saveDohMetrics(dohResults: DohResult[]): void {
  persistMetrics({
    ...metricsState,
    dohResults,
    updatedAt: Date.now(),
  })
}
