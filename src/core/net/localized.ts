/**
 * A message in both UI languages. Core code returns it and components render it with
 * `pick(text.id, text.en)`, so a message kept in state still follows a later language change.
 */
export interface LocalizedText {
  id: string
  en: string
}
