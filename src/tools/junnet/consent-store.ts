import { useSyncExternalStore } from 'react'
import type { DohResult } from '../../core/net/doh'
import {
  inferRegionFromCoordinates,
  inferRegionFromTimeZone,
  isRegionCode,
  type RegionCode,
} from '../../core/net/region'
import { createEmptySpeedtestResult, type SpeedtestResult } from '../../core/net/speedtest'

// Raise the version when the consent text covers more than it did, or the stored shape changes
const CONSENT_KEY = 'juntools.junnet.consent.v2'
const METRICS_KEY = 'juntools.junnet.metrics.v2'
/** Time the browser gets to find a position once permission is given. */
const GEOLOCATION_TIMEOUT_MS = 15_000
/** Some browsers never answer when their permission prompt is closed without a choice. */
const LOCATION_PROMPT_LIMIT_MS = 60_000

export type LocationMode = 'geolocation' | 'timezone' | 'manual'
export type LocationIssue = 'denied' | 'unavailable' | 'timeout'

export interface JunNetConsentState {
  granted: boolean
  locationMode: LocationMode
  regionCode: RegionCode
  /** Why a requested location was not used and the time zone decided instead. */
  locationIssue: LocationIssue | null
}

export interface JunNetMetricsSnapshot {
  speedtest: SpeedtestResult | null
  dohResults: DohResult[] | null
  dohCompletedAt: number | null
}

const EMPTY_METRICS: JunNetMetricsSnapshot = {
  speedtest: null,
  dohResults: null,
  dohCompletedAt: null,
}

type Listener = () => void
const consentListeners = new Set<Listener>()
const metricsListeners = new Set<Listener>()

function defaultConsentState(): JunNetConsentState {
  return {
    granted: false,
    locationMode: 'timezone',
    regionCode: inferRegionFromTimeZone(),
    locationIssue: null,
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
    const issue = parsed.locationIssue
    return {
      granted: parsed.granted === true,
      locationMode: mode,
      regionCode: region,
      locationIssue:
        issue === 'denied' || issue === 'unavailable' || issue === 'timeout' ? issue : null,
    }
  } catch {
    return defaultConsentState()
  }
}

/** Drops anything that does not look like a finished result instead of letting it crash the page. */
function readStoredSpeedtest(raw: unknown): SpeedtestResult | null {
  const stored = raw as Partial<SpeedtestResult> | null | undefined
  if (typeof stored?.finishedAt !== 'number' || !Array.isArray(stored.pingSamplesMs)) return null
  const empty = createEmptySpeedtestResult()
  return { ...empty, ...stored, server: { ...empty.server, ...stored.server } }
}

function readStoredDohResults(raw: unknown): DohResult[] | null {
  if (!Array.isArray(raw)) return null
  const results = raw as Array<Partial<DohResult> | null>
  return results.every((item) => item?.resolverId && item.status) ? (raw as DohResult[]) : null
}

function loadMetricsSnapshot(): JunNetMetricsSnapshot {
  if (typeof window === 'undefined') return EMPTY_METRICS
  try {
    const raw = window.sessionStorage.getItem(METRICS_KEY)
    if (!raw) return EMPTY_METRICS
    const parsed = JSON.parse(raw) as Partial<JunNetMetricsSnapshot>
    return {
      speedtest: readStoredSpeedtest(parsed.speedtest),
      dohResults: readStoredDohResults(parsed.dohResults),
      dohCompletedAt: typeof parsed.dohCompletedAt === 'number' ? parsed.dohCompletedAt : null,
    }
  } catch {
    return EMPTY_METRICS
  }
}

let consentState: JunNetConsentState = loadConsentState()
let metricsState: JunNetMetricsSnapshot = loadMetricsSnapshot()
/** Counts consent changes, so a location answer that arrives after a newer choice is ignored. */
let consentRevision = 0

function persistConsent(next: JunNetConsentState): void {
  consentRevision += 1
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

/** Asks the browser for one coarse position and keeps only the region code derived from it. */
function requestRegionFromLocation(): Promise<Omit<JunNetConsentState, 'granted'>> {
  return new Promise((resolve) => {
    const useTimeZone = (locationIssue: LocationIssue) =>
      resolve({
        locationMode: 'timezone',
        regionCode: inferRegionFromTimeZone(),
        locationIssue,
      })

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      useTimeZone('unavailable')
      return
    }
    const promptTimer = setTimeout(() => useTimeZone('timeout'), LOCATION_PROMPT_LIMIT_MS)
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          clearTimeout(promptTimer)
          resolve({
            locationMode: 'geolocation',
            regionCode: inferRegionFromCoordinates(pos.coords.latitude, pos.coords.longitude),
            locationIssue: null,
          })
        },
        (error) => {
          clearTimeout(promptTimer)
          useTimeZone(
            error.code === error.PERMISSION_DENIED
              ? 'denied'
              : error.code === error.TIMEOUT
                ? 'timeout'
                : 'unavailable',
          )
        },
        {
          enableHighAccuracy: false,
          timeout: GEOLOCATION_TIMEOUT_MS,
          maximumAge: 600_000,
        },
      )
    } catch {
      clearTimeout(promptTimer)
      useTimeZone('unavailable')
    }
  })
}

/**
 * Grants consent and requests a one-time coarse Geolocation fix to determine the Wi-Fi regulatory
 * region. Coordinates are converted to a region code in memory and discarded immediately. If denied
 * or unsupported, falls back gracefully to timezone inference.
 */
export async function grantJunNetConsentWithLocation(): Promise<void> {
  const revision = consentRevision
  const located = await requestRegionFromLocation()
  if (revision !== consentRevision) return
  persistConsent({ granted: true, ...located })
}

export function grantJunNetConsentManual(region: RegionCode): void {
  persistConsent({
    granted: true,
    locationMode: region === inferRegionFromTimeZone() ? 'timezone' : 'manual',
    regionCode: region,
    locationIssue: null,
  })
}

export function setJunNetRegion(region: RegionCode): void {
  persistConsent({
    ...consentState,
    locationMode: 'manual',
    regionCode: region,
    locationIssue: null,
  })
}

/** Withdraws consent: the tools unmount and stop their requests, and the stored results are deleted. */
export function resetJunNetConsent(): void {
  consentRevision += 1
  consentState = defaultConsentState()
  metricsState = EMPTY_METRICS
  try {
    window.sessionStorage.removeItem(CONSENT_KEY)
    window.sessionStorage.removeItem(METRICS_KEY)
  } catch {
    // ignore
  }
  consentListeners.forEach((listener) => listener())
  metricsListeners.forEach((listener) => listener())
}

export function saveSpeedtestMetrics(speedtest: SpeedtestResult): void {
  persistMetrics({ ...metricsState, speedtest })
}

export function saveDohMetrics(dohResults: DohResult[]): void {
  persistMetrics({ ...metricsState, dohResults, dohCompletedAt: Date.now() })
}
