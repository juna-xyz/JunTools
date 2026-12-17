import {
  createContext,
  useCallback,
  useContext,
} from 'react'

export type ThemeMode = 'dark' | 'light'
export type LocaleCode = 'id' | 'en'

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
