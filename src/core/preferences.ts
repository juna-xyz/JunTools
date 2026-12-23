import {
  createContext,
  useCallback,
  useContext,
} from 'react'
import type { LocaleCode } from './locale'

export type { LocaleCode }
export type ThemeMode = 'dark' | 'light'

export const THEME_STORAGE_KEY = 'juntools.theme'
export const LOCALE_STORAGE_KEY = 'juntools.locale'
export const AUTO_TIMESTAMP_STORAGE_KEY = 'juntools.autoTimestamp'

export interface PreferencesContextValue {
  theme: ThemeMode
  locale: LocaleCode
  autoTimestamp: boolean
  setTheme: (next: ThemeMode) => void
  toggleTheme: () => void
  setLocale: (next: LocaleCode) => void
  toggleLocale: () => void
  setAutoTimestamp: (next: boolean) => void
  toggleAutoTimestamp: () => void
}

export const PreferencesContext = createContext<PreferencesContextValue | null>(null)

export function readStoredTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark'
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY)
    return raw === 'light' || raw === 'dark' ? raw : 'dark'
  } catch {
    return 'dark'
  }
}

export function readStoredLocale(): LocaleCode {
  if (typeof window === 'undefined') return 'id'
  try {
    const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    return raw === 'en' || raw === 'id' ? raw : 'id'
  } catch {
    return 'id'
  }
}

export function readStoredAutoTimestamp(): boolean {
  if (typeof window === 'undefined') return true
  try {
    const raw = window.localStorage.getItem(AUTO_TIMESTAMP_STORAGE_KEY)
    return raw === 'false' ? false : true
  } catch {
    return true
  }
}

// ── Quick Access: pinned & recently opened tools (ids only, never file data) ──────────
export const PINNED_TOOLS_STORAGE_KEY = 'juntools.pinnedTools'
export const RECENT_TOOLS_STORAGE_KEY = 'juntools.recentTools'
export const MAX_PINNED_TOOLS = 6
export const MAX_RECENT_TOOLS = 6

const TOOL_ID_PATTERN = /^[a-z0-9-]{1,40}$/

/** Parses a stored id list defensively: wrong shape, junk or duplicates are dropped. */
function readToolIdList(key: string, max: number): string[] {
  if (typeof window === 'undefined') return []
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]')
    if (!Array.isArray(parsed)) return []
    const ids: string[] = []
    for (const value of parsed) {
      if (typeof value === 'string' && TOOL_ID_PATTERN.test(value) && !ids.includes(value)) {
        ids.push(value)
        if (ids.length >= max) break
      }
    }
    return ids
  } catch {
    return []
  }
}

function writeToolIdList(key: string, ids: readonly string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids))
  } catch {
    // Ignore storage failures in restricted browsing modes
  }
}

export function readPinnedTools(): string[] {
  return readToolIdList(PINNED_TOOLS_STORAGE_KEY, MAX_PINNED_TOOLS)
}

export function writePinnedTools(ids: readonly string[]): void {
  writeToolIdList(PINNED_TOOLS_STORAGE_KEY, ids.slice(0, MAX_PINNED_TOOLS))
}

export function readRecentTools(): string[] {
  return readToolIdList(RECENT_TOOLS_STORAGE_KEY, MAX_RECENT_TOOLS)
}

/** Moves `toolId` to the front of the recent list (most recent first, capped). */
export function recordRecentTool(toolId: string): void {
  if (!TOOL_ID_PATTERN.test(toolId)) return
  const next = [toolId, ...readRecentTools().filter((id) => id !== toolId)]
  writeToolIdList(RECENT_TOOLS_STORAGE_KEY, next.slice(0, MAX_RECENT_TOOLS))
}

export function clearRecentTools(): void {
  writeToolIdList(RECENT_TOOLS_STORAGE_KEY, [])
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.classList.remove('dark', 'light')
  root.classList.add(theme)

  const themeMeta = document.querySelector('meta[name="theme-color"]')
  if (themeMeta) {
    themeMeta.setAttribute('content', theme === 'light' ? '#ECEAE3' : '#0A0A0C')
  }
}

export function applyLocaleToDocument(locale: LocaleCode): void {
  if (typeof document === 'undefined') return
  document.documentElement.lang = locale
}

/**
 * Hydrates persisted Dark/Light theme and ID/EN language synchronously before React mounts
 * without needing any inline script tag (maintaining strict Content-Security-Policy).
 */
export function applyInitialPreferences(): void {
  applyThemeToDocument(readStoredTheme())
  applyLocaleToDocument(readStoredLocale())
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext)
  if (!ctx) {
    throw new Error('usePreferences must be used within PreferencesProvider')
  }
  return ctx
}

export function useTheme() {
  const { theme, setTheme, toggleTheme } = usePreferences()
  return { theme, setTheme, toggleTheme }
}

export function useLocale() {
  const { locale, setLocale, toggleLocale } = usePreferences()
  return { locale, setLocale, toggleLocale }
}

export function useAutoTimestamp() {
  const { autoTimestamp, setAutoTimestamp, toggleAutoTimestamp } = usePreferences()
  return { autoTimestamp, setAutoTimestamp, toggleAutoTimestamp }
}

export function useT() {
  const { locale } = useLocale()
  const pick = useCallback(
    <T extends string>(idText: T, enText: T): T => (locale === 'en' ? enText : idText),
    [locale],
  )
  return { locale, pick }
}
