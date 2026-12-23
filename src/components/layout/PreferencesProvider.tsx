import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  AUTO_TIMESTAMP_STORAGE_KEY,
  LOCALE_STORAGE_KEY,
  PreferencesContext,
  THEME_STORAGE_KEY,
  applyLocaleToDocument,
  applyThemeToDocument,
  readStoredAutoTimestamp,
  readStoredLocale,
  readStoredTheme,
  type LocaleCode,
  type PreferencesContextValue,
  type ThemeMode,
} from '../../core/preferences'

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(readStoredTheme)
  const [locale, setLocaleState] = useState<LocaleCode>(readStoredLocale)
  const [autoTimestamp, setAutoTimestampState] = useState<boolean>(readStoredAutoTimestamp)

  // Before the children render, because core modules read the language from the document
  if (document.documentElement.lang !== locale) applyLocaleToDocument(locale)

  useEffect(() => {
    applyThemeToDocument(theme)
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Ignore storage failures in restricted browsing modes
    }
  }, [theme])

  useEffect(() => {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale)
    } catch {
      // Ignore storage failures in restricted browsing modes
    }
  }, [locale])

  useEffect(() => {
    try {
      window.localStorage.setItem(AUTO_TIMESTAMP_STORAGE_KEY, String(autoTimestamp))
    } catch {
      // Ignore storage failures in restricted browsing modes
    }
  }, [autoTimestamp])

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

  const setAutoTimestamp = useCallback((next: boolean) => {
    setAutoTimestampState(Boolean(next))
  }, [])

  const toggleAutoTimestamp = useCallback(() => {
    setAutoTimestampState((prev) => !prev)
  }, [])

  const value = useMemo<PreferencesContextValue>(
    () => ({
      theme,
      locale,
      autoTimestamp,
      setTheme,
      toggleTheme,
      setLocale,
      toggleLocale,
      setAutoTimestamp,
      toggleAutoTimestamp,
    }),
    [
      autoTimestamp,
      locale,
      setAutoTimestamp,
      setLocale,
      setTheme,
      theme,
      toggleAutoTimestamp,
      toggleLocale,
      toggleTheme,
    ],
  )

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}
