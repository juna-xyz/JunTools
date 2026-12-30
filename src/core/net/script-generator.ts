import { tr } from '../locale'
import type { OptimizerConfig } from './optimizer'
import {
  isValidIPv4,
  isValidIPv6,
  validateDnsServer,
  validateDohTemplate,
  validateHostname,
  validateInterfaceName,
  validateMtu,
} from './validators'

/**
 * Validated, anti-command-injection OS configuration script generator.
 *
 * SECURITY INVARIANT:
 * Every interpolated field MUST pass its strict allow-list validator (`validators.ts`) first.
 * If even a single field fails validation (e.g. `1.1.1.1; rm -rf /`, `$(whoami)`, backticks,
 * quotes, newlines), `generateOsScripts` returns `{ ok: false, errors }` and refuses to generate
 * ANY script output. Every shell/PowerShell argument is additionally single-quoted, and single
 * quotes are excluded from all allow-listed character sets.
 */

export type ScriptTargetOs = 'windows' | 'macos' | 'linux' | 'android' | 'ios'

export interface ValidatedConfig {
  dnsPrimaryV4: string
  dnsSecondaryV4: string
  dnsPrimaryV6: string
  dnsSecondaryV6: string
  dotHostname: string
  dohTemplate: string
  band: '2.4' | '5' | '6'
  channel: number
  channelWidth: 20 | 40 | 80 | 160
  mtu: number
  applyMtu: boolean
  interfaceWindows: string
  interfaceMacOs: string
  interfaceLinux: string
}

export interface ValidationErrors {
  dnsPrimaryV4?: string
  dnsSecondaryV4?: string
  dnsPrimaryV6?: string
  dnsSecondaryV6?: string
  dotHostname?: string
  dohTemplate?: string
  mtu?: string
  interfaceWindows?: string
  interfaceMacOs?: string
  interfaceLinux?: string
  wifi?: string
}

/** Suggested file names without extension, in Indonesian and English (ASCII: they appear in the scripts). */
export const SCRIPT_NAMES: Record<'windows' | 'macos' | 'linux' | 'ios', readonly [id: string, en: string]> = {
  windows: ['optimasi-jaringan-windows', 'network-optimizer-windows'],
  macos: ['optimasi-jaringan-macos', 'network-optimizer-macos'],
  linux: ['optimasi-jaringan-linux', 'network-optimizer-linux'],
  ios: ['dns-terenkripsi-ios', 'encrypted-dns-ios'],
}

export interface GeneratedScripts {
  windows: { content: string }
  macos: { content: string }
  linux: { content: string }
  android: { dotHostname: string; steps: string[] }
  ios: { dotHostname: string; dnsList: string[]; steps: string[]; mobileconfigXml: string | null }
}

export type ScriptGenerationOutcome =
  | { ok: true; validated: ValidatedConfig; scripts: GeneratedScripts }
  | { ok: false; errors: ValidationErrors }

const ALLOWED_BANDS = new Set(['2.4', '5', '6'])
const ALLOWED_WIDTHS = new Set([20, 40, 80, 160])

function stripControlAndNewlines(value: string): string {
  let out = ''
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code >= 0x20 && code !== 0x7f) {
      out += value[i]
    }
  }
  return out
}

function quotePowerShellSingle(value: string): string {
  return `'${stripControlAndNewlines(value).replace(/'/g, "''")}'`
}

function quoteShellSingle(value: string): string {
  return `'${stripControlAndNewlines(value).replace(/'/g, "'\\''")}'`
}

function safeBoundedInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isInteger(value) || value < min || value > max) {
    return fallback
  }
  return value
}

/**
 * Strict XML 1.0 text/attribute escaper for `.mobileconfig` plist output:
 * strips illegal XML C0/DEL control characters and escapes `&`, `<`, `>`, `"`, `'`.
 */
function escapeXml(value: string): string {
  let clean = ''
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code === 0x09 || code === 0x0a || code === 0x0d || (code >= 0x20 && code !== 0x7f)) {
      clean += value[i]
    }
  }
  return clean
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function validateOptimizerConfig(config: OptimizerConfig): {
  ok: true
  validated: ValidatedConfig
} | {
  ok: false
  errors: ValidationErrors
} {
  const errors: ValidationErrors = {}

  const rawP4 = typeof config.dnsPrimaryV4 === 'string' ? config.dnsPrimaryV4 : ''
  const rawS4 = typeof config.dnsSecondaryV4 === 'string' ? config.dnsSecondaryV4 : ''
  const rawP6 = typeof config.dnsPrimaryV6 === 'string' ? config.dnsPrimaryV6 : ''
  const rawS6 = typeof config.dnsSecondaryV6 === 'string' ? config.dnsSecondaryV6 : ''
  const rawDot = typeof config.dotHostname === 'string' ? config.dotHostname : ''
  const rawDoh = typeof config.dohTemplate === 'string' ? config.dohTemplate : ''
  const rawWinIf = typeof config.interfaceWindows === 'string' ? config.interfaceWindows : ''
  const rawMacIf = typeof config.interfaceMacOs === 'string' ? config.interfaceMacOs : ''
  const rawLinIf = typeof config.interfaceLinux === 'string' ? config.interfaceLinux : ''

  const p4 = validateDnsServer(rawP4, tr('DNS Utama (IPv4)', 'Primary DNS (IPv4)'), true)
  if (!p4.ok) errors.dnsPrimaryV4 = p4.error
  else if (!isValidIPv4(p4.value)) errors.dnsPrimaryV4 = tr('DNS Utama (IPv4) harus berupa alamat IPv4 valid.', 'Primary DNS (IPv4) must be a valid IPv4 address.')

  const s4 = validateDnsServer(rawS4, tr('DNS Sekunder (IPv4)', 'Secondary DNS (IPv4)'), false)
  if (!s4.ok) errors.dnsSecondaryV4 = s4.error
  else if (s4.value && !isValidIPv4(s4.value)) {
    errors.dnsSecondaryV4 = tr('DNS Sekunder (IPv4) harus berupa alamat IPv4 valid.', 'Secondary DNS (IPv4) must be a valid IPv4 address.')
  }

  const p6 = validateDnsServer(rawP6, tr('DNS Utama (IPv6)', 'Primary DNS (IPv6)'), false)
  if (!p6.ok) errors.dnsPrimaryV6 = p6.error
  else if (p6.value && !isValidIPv6(p6.value)) {
    errors.dnsPrimaryV6 = tr('DNS Utama (IPv6) harus berupa alamat IPv6 valid.', 'Primary DNS (IPv6) must be a valid IPv6 address.')
  }

  const s6 = validateDnsServer(rawS6, tr('DNS Sekunder (IPv6)', 'Secondary DNS (IPv6)'), false)
  if (!s6.ok) errors.dnsSecondaryV6 = s6.error
  else if (s6.value && !isValidIPv6(s6.value)) {
    errors.dnsSecondaryV6 = tr('DNS Sekunder (IPv6) harus berupa alamat IPv6 valid.', 'Secondary DNS (IPv6) must be a valid IPv6 address.')
  }

  const dot = validateHostname(rawDot, 'Hostname DoT / Private DNS', false)
  if (!dot.ok) errors.dotHostname = dot.error

  const doh = validateDohTemplate(rawDoh, 'URL DoH Template', false)
  if (!doh.ok) errors.dohTemplate = doh.error

  const mtuRes = validateMtu(
    typeof config.mtu === 'number' || typeof config.mtu === 'string' ? config.mtu : Number.NaN,
  )
  if (!mtuRes.ok) errors.mtu = mtuRes.error

  const winIf = validateInterfaceName(rawWinIf, tr('Nama Interface Windows', 'Windows interface name'))
  if (!winIf.ok) errors.interfaceWindows = winIf.error

  const macIf = validateInterfaceName(rawMacIf, tr('Nama Layanan macOS', 'macOS service name'))
  if (!macIf.ok) errors.interfaceMacOs = macIf.error

  const linIf = validateInterfaceName(rawLinIf, tr('Nama Koneksi Linux (nmcli)', 'Linux connection name (nmcli)'))
  if (!linIf.ok) errors.interfaceLinux = linIf.error

  if (
    typeof config.band !== 'string' ||
    !ALLOWED_BANDS.has(config.band) ||
    typeof config.channelWidth !== 'number' ||
    !ALLOWED_WIDTHS.has(config.channelWidth) ||
    typeof config.channel !== 'number' ||
    !Number.isInteger(config.channel) ||
    config.channel < 1 ||
    config.channel > 233
  ) {
    errors.wifi = tr('Parameter band, kanal, atau lebar kanal Wi-Fi tidak valid.', 'The Wi-Fi band, channel or channel width is invalid.')
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors }
  }

  return {
    ok: true,
    validated: {
      dnsPrimaryV4: p4.ok ? p4.value : '',
      dnsSecondaryV4: s4.ok ? s4.value : '',
      dnsPrimaryV6: p6.ok ? p6.value : '',
      dnsSecondaryV6: s6.ok ? s6.value : '',
      dotHostname: dot.ok ? dot.value : '',
      dohTemplate: doh.ok ? doh.value : '',
      band: config.band,
      channel: config.channel,
      channelWidth: config.channelWidth,
      mtu: mtuRes.ok ? Number(mtuRes.value) : 1500,
      applyMtu: Boolean(config.applyMtu),
      interfaceWindows: winIf.ok ? winIf.value : 'Wi-Fi',
      interfaceMacOs: macIf.ok ? macIf.value : 'Wi-Fi',
      interfaceLinux: linIf.ok ? linIf.value : 'Wi-Fi',
    },
  }
}

/** Comment lines on how to undo exactly what the script changed. */
function undoBlock(commands: readonly string[]): string[] {
  return [
    '',
    `# ${tr('Untuk mengembalikan semua perubahan, jalankan', 'To undo every change, run')}:`,
    ...commands.map((command) => `#   ${command}`),
  ]
}

function buildWindowsScript(v: ValidatedConfig): string {
  const dnsServers = [v.dnsPrimaryV4, v.dnsSecondaryV4, v.dnsPrimaryV6, v.dnsSecondaryV6].filter(Boolean)
  const quotedServers = dnsServers.map((ip) => quotePowerShellSingle(ip)).join(', ')
  const safeBand = ALLOWED_BANDS.has(v.band) ? v.band : '5'
  const safeChannel = safeBoundedInt(v.channel, 1, 233, 149)
  const safeWidth = ALLOWED_WIDTHS.has(v.channelWidth) ? v.channelWidth : 80
  const safeMtu = safeBoundedInt(v.mtu, 576, 9000, 1500)
  const quotedWinIf = quotePowerShellSingle(v.interfaceWindows)
  const undo = [`Set-DnsClientServerAddress -InterfaceAlias ${quotedWinIf} -ResetServerAddresses`]

  // ASCII only: Windows PowerShell 5.1 reads a file without BOM in the local code page
  const lines: string[] = [
    '#Requires -RunAsAdministrator',
    '# JunNet Network Optimizer - Windows PowerShell',
    `# ${tr('Baca seluruh perintah di bawah sebelum menjalankannya sebagai Administrator', 'Read every command below before running it as Administrator')}:`,
    `#   ${tr('klik kanan Start > Terminal (Admin), lalu', 'right-click Start > Terminal (Admin), then')}`,
    `#   powershell -ExecutionPolicy Bypass -File .\\${tr(...SCRIPT_NAMES.windows)}.ps1`,
    `# ${tr('Target router Wi-Fi (atur di halaman admin router)', 'Wi-Fi router target (set it on the router admin page)')}: ${safeBand} GHz | Ch ${safeChannel} | ${safeWidth} MHz`,
    '',
    "$ErrorActionPreference = 'Stop'",
    `$InterfaceAlias = ${quotedWinIf}`,
    `$DnsServers = @(${quotedServers})`,
    '',
    `Write-Host "[1/4] ${tr('Menerapkan DNS ke interface', 'Applying DNS to interface')}: $InterfaceAlias" -ForegroundColor Cyan`,
    'Set-DnsClientServerAddress -InterfaceAlias $InterfaceAlias -ServerAddresses $DnsServers',
  ]

  if (v.dohTemplate) {
    lines.push(
      '',
      `Write-Host "[2/4] ${tr('Mengaktifkan DNS-over-HTTPS (Windows 11)', 'Enabling DNS-over-HTTPS (Windows 11)')}" -ForegroundColor Cyan`,
      'if (Get-Command Add-DnsClientDohServerAddress -ErrorAction SilentlyContinue) {',
      `  $Doh = @{ DohTemplate = ${quotePowerShellSingle(v.dohTemplate)}; AllowFallbackToUdp = $true; AutoUpgrade = $true }`,
      '  foreach ($ip in $DnsServers) {',
      `    # ${tr('Windows sudah mengenal server populer, tetapi belum memakai DoH untuknya', 'Windows already knows popular servers but does not use DoH for them yet')}`,
      '    if (Get-DnsClientDohServerAddress -ServerAddress $ip -ErrorAction SilentlyContinue) {',
      '      Set-DnsClientDohServerAddress -ServerAddress $ip @Doh',
      '    } else {',
      '      Add-DnsClientDohServerAddress -ServerAddress $ip @Doh',
      '    }',
      '  }',
      '} else {',
      `  Write-Warning "${tr('Versi Windows ini tidak mendukung DoH, jadi DNS tetap tidak terenkripsi.', 'This Windows version has no DoH support, so DNS stays unencrypted.')}"`,
      '}',
    )
    undo.push(
      `${quotedServers} | ForEach-Object { Set-DnsClientDohServerAddress -ServerAddress $_ -AutoUpgrade $false -AllowFallbackToUdp $false }`,
    )
  } else {
    lines.push('', `# [2/4] ${tr('URL DoH kosong, DoH tidak diatur.', 'The DoH URL is empty, DoH is not set up.')}`)
  }

  if (v.applyMtu) {
    lines.push(
      '',
      `Write-Host "[3/4] ${tr('Mengatur MTU IPv4 menjadi', 'Setting the IPv4 MTU to')} ${safeMtu}" -ForegroundColor Cyan`,
      `netsh interface ipv4 set subinterface "$InterfaceAlias" mtu=${safeMtu} store=persistent`,
      `if ($LASTEXITCODE -ne 0) { throw "${tr('MTU gagal diatur.', 'The MTU could not be set.')}" }`,
    )
    undo.push(`netsh interface ipv4 set subinterface ${quotedWinIf} mtu=1500 store=persistent`)
  } else {
    lines.push('', `# [3/4] ${tr('MTU tidak diubah.', 'The MTU is not changed.')}`)
  }

  lines.push(
    '',
    `Write-Host "[4/4] ${tr('Membersihkan cache DNS dan menampilkan Wi-Fi sekitar', 'Clearing the DNS cache and listing nearby Wi-Fi')}" -ForegroundColor Cyan`,
    'Clear-DnsClientCache',
    'netsh wlan show networks mode=bssid',
    '',
    `Write-Host "${tr('Selesai. Cara mengembalikan pengaturan ada di akhir file ini.', 'Done. How to undo the changes is at the end of this file.')}" -ForegroundColor Green`,
    ...undoBlock(undo),
  )

  return `${lines.join('\n')}\n`
}

function buildMacOsScript(v: ValidatedConfig): string {
  const dnsServers = [v.dnsPrimaryV4, v.dnsSecondaryV4, v.dnsPrimaryV6, v.dnsSecondaryV6].filter(Boolean)
  const quotedArgs = dnsServers.map((ip) => quoteShellSingle(ip)).join(' ')
  const safeBand = ALLOWED_BANDS.has(v.band) ? v.band : '5'
  const safeChannel = safeBoundedInt(v.channel, 1, 233, 149)
  const safeWidth = ALLOWED_WIDTHS.has(v.channelWidth) ? v.channelWidth : 80
  const safeMtu = safeBoundedInt(v.mtu, 576, 9000, 1500)
  const quotedMacIf = quoteShellSingle(v.interfaceMacOs)
  const undo = [`sudo networksetup -setdnsservers ${quotedMacIf} Empty`]

  const lines: string[] = [
    '#!/usr/bin/env bash',
    '# JunNet Network Optimizer - macOS',
    `# ${tr('Baca seluruh perintah sebelum menjalankan', 'Read every command before running')}: bash ${tr(...SCRIPT_NAMES.macos)}.sh`,
    `# ${tr('Target router Wi-Fi (atur di halaman admin router)', 'Wi-Fi router target (set it on the router admin page)')}: ${safeBand} GHz | Ch ${safeChannel} | ${safeWidth} MHz`,
    `# ${tr('Catatan: DNS ini tidak terenkripsi. Untuk DNS terenkripsi, pasang profil .mobileconfig dari tab iOS.', 'Note: this DNS is not encrypted. For encrypted DNS install the .mobileconfig profile from the iOS tab.')}`,
    '',
    'set -euo pipefail',
    `SERVICE_NAME=${quotedMacIf}`,
    '',
    `echo "[1/3] ${tr('Menerapkan DNS ke layanan jaringan', 'Applying DNS to network service')}: \${SERVICE_NAME}"`,
    `sudo networksetup -setdnsservers "$SERVICE_NAME" ${quotedArgs}`,
  ]

  if (v.applyMtu) {
    const findDevice =
      'HW_DEV="$(networksetup -listallhardwareports | awk -v svc="$SERVICE_NAME" \'$0 == "Hardware Port: " svc { found=1; next } found && /^Device:/ { print $2; exit }\')"'
    lines.push(
      '',
      `echo "[2/3] ${tr('Mengatur MTU menjadi', 'Setting the MTU to')} ${safeMtu}"`,
      findDevice,
      'if [[ -n "${HW_DEV:-}" ]]; then',
      `  sudo networksetup -setMTU "$HW_DEV" ${safeMtu}`,
      'else',
      `  echo "${tr('Peringatan: perangkat jaringan tidak ditemukan, MTU tidak diubah.', 'Warning: network device not found, the MTU was not changed.')}"`,
      'fi',
    )
    undo.push(`SERVICE_NAME=${quotedMacIf}; ${findDevice}; sudo networksetup -setMTU "$HW_DEV" 1500`)
  } else {
    lines.push('', `# [2/3] ${tr('MTU tidak diubah.', 'The MTU is not changed.')}`)
  }

  lines.push(
    '',
    `echo "[3/3] ${tr('Membersihkan cache DNS dan menampilkan info Wi-Fi', 'Clearing the DNS cache and showing Wi-Fi details')}"`,
    'sudo dscacheutil -flushcache',
    'sudo killall -HUP mDNSResponder || true',
    "system_profiler SPAirPortDataType | grep -A 12 'Current Network Information:' || true",
    '',
    `echo "${tr('Selesai. Cara mengembalikan pengaturan ada di akhir file ini.', 'Done. How to undo the changes is at the end of this file.')}"`,
    ...undoBlock(undo),
  )

  return `${lines.join('\n')}\n`
}

function buildLinuxScript(v: ValidatedConfig): string {
  const v4List = [v.dnsPrimaryV4, v.dnsSecondaryV4].filter(Boolean).join(' ')
  const v6List = [v.dnsPrimaryV6, v.dnsSecondaryV6].filter(Boolean).join(' ')
  const safeBand = ALLOWED_BANDS.has(v.band) ? v.band : '5'
  const safeChannel = safeBoundedInt(v.channel, 1, 233, 149)
  const safeWidth = ALLOWED_WIDTHS.has(v.channelWidth) ? v.channelWidth : 80
  const safeMtu = safeBoundedInt(v.mtu, 576, 9000, 1500)
  const quotedLinIf = quoteShellSingle(v.interfaceLinux)
  const undo = [`nmcli connection modify ${quotedLinIf} ipv4.dns '' ipv4.ignore-auto-dns no`]

  const lines: string[] = [
    '#!/usr/bin/env bash',
    '# JunNet Network Optimizer - Linux (NetworkManager)',
    `# ${tr('Baca seluruh perintah sebelum menjalankan', 'Read every command before running')}: bash ${tr(...SCRIPT_NAMES.linux)}.sh`,
    `# ${tr('Nama profil koneksi bisa dilihat dengan', 'List your connection profile names with')}: nmcli connection show`,
    `# ${tr('Target router Wi-Fi (atur di halaman admin router)', 'Wi-Fi router target (set it on the router admin page)')}: ${safeBand} GHz | Ch ${safeChannel} | ${safeWidth} MHz`,
    `# ${tr('Catatan: DNS ini tidak terenkripsi.', 'Note: this DNS is not encrypted.')}`,
    '',
    'set -euo pipefail',
    `CON_NAME=${quotedLinIf}`,
    '',
    `echo "[1/3] ${tr('Menerapkan DNS ke profil', 'Applying DNS to profile')}: \${CON_NAME}"`,
    `nmcli connection modify "$CON_NAME" ipv4.dns ${quoteShellSingle(v4List)} ipv4.ignore-auto-dns yes`,
  ]

  if (v6List) {
    lines.push(
      `nmcli connection modify "$CON_NAME" ipv6.dns ${quoteShellSingle(v6List)} ipv6.ignore-auto-dns yes`,
    )
    undo.push(`nmcli connection modify ${quotedLinIf} ipv6.dns '' ipv6.ignore-auto-dns no`)
  }

  if (v.applyMtu) {
    const setMtu = (name: string, mtu: number) =>
      `nmcli connection modify ${name} 802-11-wireless.mtu ${mtu} 2>/dev/null || nmcli connection modify ${name} 802-3-ethernet.mtu ${mtu}`
    lines.push('', `echo "[2/3] ${tr('Mengatur MTU menjadi', 'Setting the MTU to')} ${safeMtu}"`, setMtu('"$CON_NAME"', safeMtu))
    undo.push(setMtu(quotedLinIf, 0))
  } else {
    lines.push('', `# [2/3] ${tr('MTU tidak diubah.', 'The MTU is not changed.')}`)
  }
  undo.push(`nmcli connection up ${quotedLinIf}`)

  lines.push(
    '',
    `echo "[3/3] ${tr('Mengaktifkan ulang profil dan membersihkan cache DNS', 'Restarting the profile and clearing the DNS cache')}"`,
    'nmcli connection up "$CON_NAME"',
    `# ${tr('Langkah berikut opsional: tidak semua sistem punya systemd-resolved atau Wi-Fi', 'The next steps are optional: not every system has systemd-resolved or Wi-Fi')}`,
    'resolvectl flush-caches 2>/dev/null || true',
    'nmcli device wifi list 2>/dev/null || true',
    '',
    `echo "${tr('Selesai. Cara mengembalikan pengaturan ada di akhir file ini.', 'Done. How to undo the changes is at the end of this file.')}"`,
    ...undoBlock(undo),
  )

  return `${lines.join('\n')}\n`
}

function buildIosMobileconfig(v: ValidatedConfig): string | null {
  if (!v.dotHostname && !v.dohTemplate) return null
  const dnsList = [v.dnsPrimaryV4, v.dnsSecondaryV4, v.dnsPrimaryV6, v.dnsSecondaryV6].filter(Boolean)
  const serverAddressesXml = dnsList.map((ip) => `          <string>${escapeXml(ip)}</string>`).join('\n')
  const protocolBlock = v.dohTemplate
    ? [
        '        <key>DNSProtocol</key>',
        '        <string>HTTPS</string>',
        '        <key>ServerURL</key>',
        `        <string>${escapeXml(v.dohTemplate)}</string>`,
      ].join('\n')
    : [
        '        <key>DNSProtocol</key>',
        '        <string>TLS</string>',
        '        <key>ServerName</key>',
        `        <string>${escapeXml(v.dotHostname)}</string>`,
      ].join('\n')

  const displayTarget = escapeXml(v.dotHostname || v.dnsPrimaryV4)

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>DNSSettings</key>
      <dict>
${protocolBlock}
        <key>ServerAddresses</key>
        <array>
${serverAddressesXml}
        </array>
      </dict>
      <key>PayloadDescription</key>
      <string>Encrypted DNS profile generated locally by JunTools (JunNet).</string>
      <key>PayloadDisplayName</key>
      <string>JunNet Encrypted DNS (${displayTarget})</string>
      <key>PayloadIdentifier</key>
      <string>dev.juntools.junnet.dns.settings</string>
      <key>PayloadType</key>
      <string>com.apple.dnsSettings.managed</string>
      <key>PayloadUUID</key>
      <string>7E2C5E90-4A31-4E91-9B18-100000000001</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>Profil konfigurasi DNS terenkripsi (unsigned, dibuat 100% lokal oleh JunTools).</string>
  <key>PayloadDisplayName</key>
  <string>JunNet DNS Profile</string>
  <key>PayloadIdentifier</key>
  <string>dev.juntools.junnet.dns.profile</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>7E2C5E90-4A31-4E91-9B18-100000000002</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`
}

export function generateOsScripts(config: OptimizerConfig): ScriptGenerationOutcome {
  const check = validateOptimizerConfig(config)
  if (!check.ok) {
    return { ok: false, errors: check.errors }
  }

  const v = check.validated
  const dnsList = [v.dnsPrimaryV4, v.dnsSecondaryV4, v.dnsPrimaryV6, v.dnsSecondaryV6].filter(Boolean)

  return {
    ok: true,
    validated: v,
    scripts: {
      windows: {
        content: buildWindowsScript(v),
      },
      macos: {
        content: buildMacOsScript(v),
      },
      linux: {
        content: buildLinuxScript(v),
      },
      android: {
        dotHostname: v.dotHostname,
        steps: [
          tr('Buka Pengaturan (Settings) → Jaringan & Internet (atau Koneksi → Pengaturan koneksi lainnya).', 'Open Settings → Network & internet (or Connections → More connection settings).'),
          tr('Pilih DNS Pribadi (Private DNS) → Nama host penyedia DNS pribadi.', 'Choose Private DNS → Private DNS provider hostname.'),
          v.dotHostname
            ? tr(`Tempel hostname berikut lalu ketuk Simpan: ${v.dotHostname}`, `Paste this hostname, then tap Save: ${v.dotHostname}`)
            : tr('Isi hostname DoT penyedia DNS Anda (Android Private DNS membutuhkan hostname TLS, bukan alamat IP mentah).', 'Enter the DoT hostname of your DNS provider (Android Private DNS needs a TLS hostname, not an IP address).'),
        ],
      },
      ios: {
        dotHostname: v.dotHostname,
        dnsList,
        steps: [
          tr('Opsi 1 (Per Wi-Fi): Buka Pengaturan → Wi-Fi → ikon (i) di jaringan Anda → Konfigurasi DNS → Manual → masukkan alamat DNS di atas.', 'Option 1 (per Wi-Fi network): open Settings → Wi-Fi → the (i) icon of your network → Configure DNS → Manual → enter the DNS addresses above.'),
          tr('Opsi 2 (DNS Terenkripsi Sistem): Unduh profil .mobileconfig di atas menggunakan Safari, lalu buka Pengaturan → Umum → VPN & Manajemen Perangkat untuk memasangnya (profil tidak bertanda tangan karena dibuat 100% lokal di browser Anda).', 'Option 2 (system-wide encrypted DNS): download the .mobileconfig profile above with Safari, then open Settings → General → VPN & Device Management to install it (the profile is unsigned because it is made entirely in your browser).'),
        ],
        mobileconfigXml: buildIosMobileconfig(v),
      },
    },
  }
}
