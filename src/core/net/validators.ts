import { tr } from '../locale'

/**
 * Strict allow-list validators for every value that can flow into a generated OS script.
 *
 * Security model: user input is NEVER escaped-and-hoped-for-the-best. Instead each field is
 * matched against a narrow grammar (IPv4 octets, IPv6 hex groups, RFC 1123 hostnames, a tiny
 * interface-name alphabet, bounded integers). Anything else — including shell metacharacters
 * such as `;`, `&`, `|`, `$`, backticks, quotes, newlines, or parentheses outside the grammar —
 * is rejected outright, so the script generator refuses to produce output.
 */

export type ValidationResult = { ok: true; value: string } | { ok: false; error: string }

const IPV4_OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)'
const IPV4_RE = new RegExp(`^${IPV4_OCTET}(?:\\.${IPV4_OCTET}){3}$`)

/** Strict dotted-quad IPv4 (no leading zeros, no whitespace, no CIDR suffix). */
export function isValidIPv4(raw: string): boolean {
  return typeof raw === 'string' && IPV4_RE.test(raw)
}

/**
 * Strict IPv6 literal validation (RFC 4291 text form incl. `::` compression and an optional
 * trailing embedded IPv4). Zone IDs (`%eth0`) are rejected because they are not needed for
 * DNS server addresses and would widen the accepted alphabet.
 */
export function isValidIPv6(raw: string): boolean {
  if (typeof raw !== 'string') return false
  if (raw.length < 2 || raw.length > 45) return false
  if (!/^[0-9a-fA-F:.]+$/.test(raw)) return false

  const doubleColonCount = raw.split('::').length - 1
  if (doubleColonCount > 1) return false

  let groups: string[]
  let embeddedV4Groups = 0
  let body = raw

  const lastColon = raw.lastIndexOf(':')
  const tail = raw.slice(lastColon + 1)
  if (tail.includes('.')) {
    if (!isValidIPv4(tail)) return false
    embeddedV4Groups = 2
    body = raw.slice(0, lastColon + 1)
    // Keep a trailing "::" intact, otherwise drop the single separator colon
    if (body.endsWith(':') && !body.endsWith('::')) body = body.slice(0, -1)
  } else if (raw.includes('.')) {
    return false
  }

  if (doubleColonCount === 1) {
    const [head, rest] = body.split('::')
    const headGroups = head ? head.split(':') : []
    const restGroups = rest ? rest.split(':') : []
    groups = [...headGroups, ...restGroups]
    if (groups.length + embeddedV4Groups > 7) return false
  } else {
    groups = body ? body.split(':') : []
    if (groups.length + embeddedV4Groups !== 8) return false
  }

  return groups.every((group) => /^[0-9a-fA-F]{1,4}$/.test(group))
}

export function isValidIpAddress(raw: string): boolean {
  return isValidIPv4(raw) || isValidIPv6(raw)
}

const HOSTNAME_LABEL = /^(?!-)[A-Za-z0-9-]{1,63}(?<!-)$/

/** RFC 1123 hostname (letters, digits, hyphen; dot-separated; ≤ 253 chars; at least one dot). */
export function isValidHostname(raw: string): boolean {
  if (typeof raw !== 'string') return false
  if (raw.length < 3 || raw.length > 253) return false
  const labels = raw.split('.')
  if (labels.length < 2) return false
  if (!labels.every((label) => HOSTNAME_LABEL.test(label))) return false
  // Final label (TLD) must not be purely numeric to avoid confusing it with an IP
  return !/^\d+$/.test(labels[labels.length - 1])
}

/** DoH URL template: `https://<hostname>/<safe path>` without query, credentials, or port. */
export function isValidDohTemplate(raw: string): boolean {
  if (typeof raw !== 'string' || raw.length > 200) return false
  const match = /^https:\/\/([A-Za-z0-9.-]+)(\/[A-Za-z0-9._~/-]*)$/.exec(raw)
  if (!match) return false
  return isValidHostname(match[1]) && !match[2].includes('..')
}

/**
 * Network interface / service / connection name allow-list (e.g. `Wi-Fi`, `Ethernet 2`,
 * `en0`, `wlp2s0`, `USB 10/100 LAN` is NOT allowed because `/` is excluded).
 * Spaces are allowed because Windows aliases and macOS service names commonly contain them;
 * the generator always wraps the value in single quotes, and single quotes themselves are
 * outside this alphabet so they can never terminate the quoted string.
 */
const INTERFACE_RE = /^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/

export function isValidInterfaceName(raw: string): boolean {
  return typeof raw === 'string' && INTERFACE_RE.test(raw) && !raw.endsWith(' ')
}

export const MTU_MIN = 576
export const MTU_MAX = 9000

export function isValidMtu(raw: string | number): boolean {
  const text = String(raw)
  if (!/^\d{3,4}$/.test(text)) return false
  const value = Number(text)
  return value >= MTU_MIN && value <= MTU_MAX
}

export function validateDnsServer(raw: string, label: string, required: boolean): ValidationResult {
  const value = raw.trim()
  if (!value) {
    return required ? { ok: false, error: tr(`${label} wajib diisi.`, `${label} is required.`) } : { ok: true, value: '' }
  }
  if (!isValidIpAddress(value)) {
    return {
      ok: false,
      error: tr(`${label} harus berupa alamat IPv4 (mis. 1.1.1.1) atau IPv6 (mis. 2606:4700:4700::1111) yang valid.`, `${label} must be a valid IPv4 (e.g. 1.1.1.1) or IPv6 (e.g. 2606:4700:4700::1111) address.`),
    }
  }
  return { ok: true, value }
}

export function validateInterfaceName(raw: string, label: string): ValidationResult {
  const value = raw.trim()
  if (!value) return { ok: false, error: tr(`${label} wajib diisi.`, `${label} is required.`) }
  if (!isValidInterfaceName(value)) {
    return {
      ok: false,
      error: tr(`${label} hanya boleh berisi huruf, angka, spasi, titik, garis bawah, tanda hubung, dan kurung (maks. 64 karakter).`, `${label} may only contain letters, digits, spaces, dots, underscores, hyphens and parentheses (max 64 characters).`),
    }
  }
  return { ok: true, value }
}

export function validateHostname(raw: string, label: string, required: boolean): ValidationResult {
  const value = raw.trim()
  if (!value) {
    return required ? { ok: false, error: tr(`${label} wajib diisi.`, `${label} is required.`) } : { ok: true, value: '' }
  }
  if (!isValidHostname(value)) {
    return { ok: false, error: tr(`${label} harus berupa hostname valid (mis. dns.google).`, `${label} must be a valid hostname (e.g. dns.google).`) }
  }
  return { ok: true, value: value.toLowerCase() }
}

export function validateDohTemplate(raw: string, label: string, required: boolean): ValidationResult {
  const value = raw.trim()
  if (!value) {
    return required ? { ok: false, error: tr(`${label} wajib diisi.`, `${label} is required.`) } : { ok: true, value: '' }
  }
  if (!isValidDohTemplate(value)) {
    return {
      ok: false,
      error: tr(`${label} harus berupa URL https:// tanpa query/port (mis. https://dns.google/dns-query).`, `${label} must be an https:// URL without query or port (e.g. https://dns.google/dns-query).`),
    }
  }
  return { ok: true, value }
}

export function validateMtu(raw: string | number): ValidationResult {
  const text = String(raw).trim()
  if (!isValidMtu(text)) {
    return { ok: false, error: tr(`MTU harus bilangan bulat ${MTU_MIN}–${MTU_MAX} (umumnya 1500 atau 1492 untuk PPPoE).`, `MTU must be a whole number from ${MTU_MIN} to ${MTU_MAX} (usually 1500, or 1492 for PPPoE).`) }
  }
  return { ok: true, value: String(Number(text)) }
}
