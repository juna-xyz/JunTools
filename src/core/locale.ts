export type LocaleCode = 'id' | 'en'

/** Workers have no `document`, so each job message carries the page's language. */
let workerLocale: LocaleCode = 'id'

export function setWorkerLocale(locale: LocaleCode | undefined): void {
  workerLocale = locale === 'en' ? 'en' : 'id'
}

export function getActiveLocale(): LocaleCode {
  if (typeof document === 'undefined') return workerLocale
  return document.documentElement.lang === 'en' ? 'en' : 'id'
}

/** Picks a message for the active UI language outside React (core modules, hooks, workers). */
export function tr(idText: string, enText: string): string {
  return getActiveLocale() === 'en' ? enText : idText
}
