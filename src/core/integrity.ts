/**
 * True when `bytes` match the pinned lowercase SHA-256 hex digest. Skipped (true) only where
 * WebCrypto is missing, i.e. non-secure plain-HTTP LAN dev; production is always HTTPS.
 */
export async function matchesSha256(bytes: Uint8Array, expectedHex: string): Promise<boolean> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return true
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>))
  let hex = ''
  for (const byte of digest) hex += byte.toString(16).padStart(2, '0')
  return hex === expectedHex
}
