import { tr } from '../locale'
import { isValidIPv4 } from './validators'

/**
 * Pure IPv4 CIDR & Subnet calculator with exact RFC 3021 (/31) and host-route (/32) semantics.
 */

export interface CidrResult {
  inputIp: string
  prefix: number
  networkAddress: string
  broadcastAddress: string
  subnetMask: string
  wildcardMask: string
  firstUsableHost: string
  lastUsableHost: string
  totalAddresses: number
  usableHosts: number
  ipClass: string
  addressScope: string
  binaryIp: string
  binaryMask: string
  binaryNetwork: string
  binaryBroadcast: string
  note?: string
}

export type CidrParseOutcome = { ok: true; data: CidrResult } | { ok: false; error: string }

function ipv4ToUint32(ip: string): number {
  const parts = ip.split('.').map(Number)
  return (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0)
}

function uint32ToIpv4(value: number): string {
  return [
    (value >>> 24) & 255,
    (value >>> 16) & 255,
    (value >>> 8) & 255,
    value & 255,
  ].join('.')
}

function uint32ToBinaryDotted(value: number): string {
  const bin = (value >>> 0).toString(2).padStart(32, '0')
  return `${bin.slice(0, 8)}.${bin.slice(8, 16)}.${bin.slice(16, 24)}.${bin.slice(24, 32)}`
}

function classifyIpClass(firstOctet: number): string {
  if (firstOctet <= 127) return 'Class A'
  if (firstOctet <= 191) return 'Class B'
  if (firstOctet <= 223) return 'Class C'
  if (firstOctet <= 239) return 'Class D (Multicast)'
  return 'Class E (Reserved)'
}

function classifyAddressScope(ipUint: number): string {
  const o1 = (ipUint >>> 24) & 255
  const o2 = (ipUint >>> 16) & 255
  if (o1 === 10) return tr('Privat (RFC 1918 — 10.0.0.0/8)', 'Private (RFC 1918 — 10.0.0.0/8)')
  if (o1 === 172 && o2 >= 16 && o2 <= 31) return tr('Privat (RFC 1918 — 172.16.0.0/12)', 'Private (RFC 1918 — 172.16.0.0/12)')
  if (o1 === 192 && o2 === 168) return tr('Privat (RFC 1918 — 192.168.0.0/16)', 'Private (RFC 1918 — 192.168.0.0/16)')
  if (o1 === 100 && o2 >= 64 && o2 <= 127) return 'Carrier-Grade NAT (RFC 6598 — 100.64.0.0/10)'
  if (o1 === 127) return 'Loopback (RFC 1122 — 127.0.0.0/8)'
  if (o1 === 169 && o2 === 254) return 'Link-Local / APIPA (RFC 3927 — 169.254.0.0/16)'
  if (o1 >= 224 && o1 <= 239) return 'Multicast (224.0.0.0/4)'
  if (o1 === 0) return 'Current Network (RFC 1122 — 0.0.0.0/8)'
  if (o1 >= 240) return tr('Reserved / Eksperimental (240.0.0.0/4)', 'Reserved / Experimental (240.0.0.0/4)')
  return tr('Publik (Routable Internet)', 'Public (routable on the internet)')
}

export function calculateIpv4Cidr(rawInput: string): CidrParseOutcome {
  const trimmed = rawInput.trim()
  if (!trimmed) {
    return { ok: false, error: tr('Masukkan alamat IPv4 dan prefix CIDR (mis. 192.168.1.10/24).', 'Enter an IPv4 address and CIDR prefix (e.g. 192.168.1.10/24).') }
  }

  const parts = trimmed.split('/')
  if (parts.length !== 2) {
    return {
      ok: false,
      error: tr('Format harus <IPv4>/<prefix> dengan satu garis miring (contoh: 192.168.1.10/24).', 'The format must be <IPv4>/<prefix> with one slash (example: 192.168.1.10/24).'),
    }
  }

  const [ipPart, prefixPart] = parts
  if (!isValidIPv4(ipPart)) {
    return {
      ok: false,
      error: tr('Alamat IPv4 tidak valid. Setiap oktet harus 0–255 tanpa nol di depan (mis. 192.168.1.10).', 'Invalid IPv4 address. Each octet must be 0–255 without leading zeros (e.g. 192.168.1.10).'),
    }
  }

  if (!/^(?:[0-9]|[12][0-9]|3[0-2])$/.test(prefixPart)) {
    return { ok: false, error: tr('Prefix CIDR harus bilangan bulat antara 0 dan 32.', 'The CIDR prefix must be a whole number from 0 to 32.') }
  }

  const prefix = Number(prefixPart)
  const ipUint = ipv4ToUint32(ipPart)
  const maskUint = prefix === 0 ? 0 : ((0xffffffff << (32 - prefix)) >>> 0)
  const wildcardUint = (~maskUint) >>> 0
  const networkUint = (ipUint & maskUint) >>> 0
  const broadcastUint = (networkUint | wildcardUint) >>> 0
  const totalAddresses = 2 ** (32 - prefix)

  let usableHosts: number
  let firstUsableUint: number
  let lastUsableUint: number
  let note: string | undefined

  if (prefix === 32) {
    usableHosts = 1
    firstUsableUint = networkUint
    lastUsableUint = networkUint
    note = tr('/32 adalah host route tunggal (1 alamat unik, tidak ada broadcast terpisah).', '/32 is a single host route (1 address, no separate broadcast).')
  } else if (prefix === 31) {
    usableHosts = 2
    firstUsableUint = networkUint
    lastUsableUint = broadcastUint
    note = tr('/31 mengikuti RFC 3021 (tautan point-to-point: kedua alamat dapat dipakai langsung oleh router).', '/31 follows RFC 3021 (point-to-point link: routers can use both addresses).')
  } else {
    usableHosts = Math.max(0, totalAddresses - 2)
    firstUsableUint = (networkUint + 1) >>> 0
    lastUsableUint = (broadcastUint - 1) >>> 0
  }

  const firstOctet = (ipUint >>> 24) & 255

  return {
    ok: true,
    data: {
      inputIp: ipPart,
      prefix,
      networkAddress: uint32ToIpv4(networkUint),
      broadcastAddress: uint32ToIpv4(broadcastUint),
      subnetMask: uint32ToIpv4(maskUint),
      wildcardMask: uint32ToIpv4(wildcardUint),
      firstUsableHost: uint32ToIpv4(firstUsableUint),
      lastUsableHost: uint32ToIpv4(lastUsableUint),
      totalAddresses,
      usableHosts,
      ipClass: classifyIpClass(firstOctet),
      addressScope: classifyAddressScope(ipUint),
      binaryIp: uint32ToBinaryDotted(ipUint),
      binaryMask: uint32ToBinaryDotted(maskUint),
      binaryNetwork: uint32ToBinaryDotted(networkUint),
      binaryBroadcast: uint32ToBinaryDotted(broadcastUint),
      note,
    },
  }
}
