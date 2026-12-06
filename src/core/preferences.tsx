import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

export type ThemeMode = 'dark' | 'light'
export type LocaleCode = 'id' | 'en'

export const THEME_STORAGE_KEY = 'juntools.theme'
export const LOCALE_STORAGE_KEY = 'juntools.locale'

function readStoredTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark'
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY)
    return raw === 'light' || raw === 'dark' ? raw : 'dark'
  } catch {
    return 'dark'
  }
}

function readStoredLocale(): LocaleCode {
  if (typeof window === 'undefined') return 'id'
  try {
    const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    return raw === 'en' || raw === 'id' ? raw : 'id'
  } catch {
    return 'id'
  }
}

function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.classList.remove('dark', 'light')
  root.classList.add(theme)

  const themeMeta = document.querySelector('meta[name="theme-color"]')
  if (themeMeta) {
    themeMeta.setAttribute('content', theme === 'light' ? '#F3F2EE' : '#0A0A0C')
  }
}

function applyLocaleToDocument(locale: LocaleCode): void {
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

interface PreferencesContextValue {
  theme: ThemeMode
  locale: LocaleCode
  setTheme: (next: ThemeMode) => void
  toggleTheme: () => void
  setLocale: (next: LocaleCode) => void
  toggleLocale: () => void
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null)

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(readStoredTheme)
  const [locale, setLocaleState] = useState<LocaleCode>(readStoredLocale)

  useEffect(() => {
    applyThemeToDocument(theme)
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Ignore storage failures in restricted browsing modes
    }
  }, [theme])

  useEffect(() => {
    applyLocaleToDocument(locale)
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale)
    } catch {
      // Ignore storage failures in restricted browsing modes
    }
  }, [locale])

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next)
  }, [])

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }, [])

  const setLocale = useCallback((next: LocaleCode) => {
    setLocaleState(next)
  }, [])

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => (prev === 'id' ? 'en' : 'id'))
  }, [])

  const value = useMemo<PreferencesContextValue>(
    () => ({
      theme,
      locale,
      setTheme,
      toggleTheme,
      setLocale,
      toggleLocale,
    }),
    [locale, setLocale, setTheme, theme, toggleLocale, toggleTheme],
  )

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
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

export function useT() {
  const { locale } = useLocale()
  const pick = useCallback(
    <T extends string>(idText: T, enText: T): T => (locale === 'en' ? enText : idText),
    [locale],
  )
  return { locale, pick }
}
