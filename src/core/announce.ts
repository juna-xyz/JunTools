export const ANNOUNCER_ID = 'app-announcer'

/** Reads a short message to screen reader users through the permanent live region in Layout. */
export function announce(message: string): void {
  const region = document.getElementById(ANNOUNCER_ID)
  if (!region) return
  region.textContent = ''
  // An unchanged text would not be read again
  window.setTimeout(() => {
    region.textContent = message
  }, 50)
}
