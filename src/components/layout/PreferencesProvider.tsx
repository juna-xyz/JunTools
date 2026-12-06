import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  LOCALE_STORAGE_KEY,
  PreferencesContext,
  THEME_STORAGE_KEY,
  applyLocaleToDocument,
  applyThemeToDocument,
  readStoredLocale,
  readStoredTheme,
  type LocaleCode,
  type PreferencesContextValue,
  type ThemeMode,
} from '../../core/preferences'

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
