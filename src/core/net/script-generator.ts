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

export interface GeneratedScripts {
  windows: { filename: string; content: string }
  macos: { filename: string; content: string }
  linux: { filename: string; content: string }
  android: { dotHostname: string; steps: string[] }
  ios: { dotHostname: string; dnsList: string[]; steps: string[]; mobileconfigXml: string | null; mobileconfigFilename: string }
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

function sanitizeDoubleQuotedShellText(value: string): string {
  return stripControlAndNewlines(value).replace(/[`$"\\!]/g, '')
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

  const p4 = validateDnsServer(rawP4, 'DNS Utama (IPv4)', true)
  if (!p4.ok) errors.dnsPrimaryV4 = p4.error
  else if (!isValidIPv4(p4.value)) errors.dnsPrimaryV4 = 'DNS Utama (IPv4) harus berupa alamat IPv4 valid.'

  const s4 = validateDnsServer(rawS4, 'DNS Sekunder (IPv4)', false)
  if (!s4.ok) errors.dnsSecondaryV4 = s4.error
  else if (s4.value && !isValidIPv4(s4.value)) {
    errors.dnsSecondaryV4 = 'DNS Sekunder (IPv4) harus berupa alamat IPv4 valid.'
  }

  const p6 = validateDnsServer(rawP6, 'DNS Utama (IPv6)', false)
  if (!p6.ok) errors.dnsPrimaryV6 = p6.error
  else if (p6.value && !isValidIPv6(p6.value)) {
    errors.dnsPrimaryV6 = 'DNS Utama (IPv6) harus berupa alamat IPv6 valid.'
  }

  const s6 = validateDnsServer(rawS6, 'DNS Sekunder (IPv6)', false)
  if (!s6.ok) errors.dnsSecondaryV6 = s6.error
  else if (s6.value && !isValidIPv6(s6.value)) {
    errors.dnsSecondaryV6 = 'DNS Sekunder (IPv6) harus berupa alamat IPv6 valid.'
  }

  const dot = validateHostname(rawDot, 'Hostname DoT / Private DNS', false)
  if (!dot.ok) errors.dotHostname = dot.error

  const doh = validateDohTemplate(rawDoh, 'URL DoH Template', false)
  if (!doh.ok) errors.dohTemplate = doh.error

  const mtuRes = validateMtu(
    typeof config.mtu === 'number' || typeof config.mtu === 'string' ? config.mtu : Number.NaN,
  )
  if (!mtuRes.ok) errors.mtu = mtuRes.error

  const winIf = validateInterfaceName(rawWinIf, 'Nama Interface Windows')
  if (!winIf.ok) errors.interfaceWindows = winIf.error

  const macIf = validateInterfaceName(rawMacIf, 'Nama Layanan macOS')
  if (!macIf.ok) errors.interfaceMacOs = macIf.error

  const linIf = validateInterfaceName(rawLinIf, 'Nama Koneksi Linux (nmcli)')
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
    errors.wifi = 'Parameter band, kanal, atau lebar kanal Wi-Fi tidak valid.'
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

function buildWindowsScript(v: ValidatedConfig): string {
  const dnsServers = [v.dnsPrimaryV4, v.dnsSecondaryV4, v.dnsPrimaryV6, v.dnsSecondaryV6].filter(Boolean)
  const quotedServers = dnsServers.map((ip) => quotePowerShellSingle(ip)).join(', ')
  const safeBand = ALLOWED_BANDS.has(v.band) ? v.band : '5'
  const safeChannel = safeBoundedInt(v.channel, 1, 233, 149)
  const safeWidth = ALLOWED_WIDTHS.has(v.channelWidth) ? v.channelWidth : 80
  const safeMtu = safeBoundedInt(v.mtu, 576, 9000, 1500)
  const quotedWinIf = quotePowerShellSingle(v.interfaceWindows)

  const lines: string[] = [
    '#Requires -RunAsAdministrator',
    '# JunNet Network Optimizer — Windows PowerShell Script',
    '# Review seluruh perintah di bawah sebelum menjalankan di PowerShell (Run as Administrator).',
    `# Target Wi-Fi router (konfigurasi di admin router): Band ${safeBand} GHz | Ch ${safeChannel} | Width ${safeWidth} MHz`,
    '',
    "$ErrorActionPreference = 'Stop'",
    `$InterfaceAlias = ${quotedWinIf}`,
    `$DnsServers = @(${quotedServers})`,
    '',
    'Write-Host "[1/4] Menerapkan DNS ke interface: $InterfaceAlias" -ForegroundColor Cyan',
    'Set-DnsClientServerAddress -InterfaceAlias $InterfaceAlias -ServerAddresses $DnsServers',
  ]

  if (v.dohTemplate) {
    lines.push(
      '',
      'Write-Host "[2/4] Mendaftarkan DNS-over-HTTPS (Windows 11, opsional)" -ForegroundColor Cyan',
      'if (Get-Command Add-DnsClientDohServerAddress -ErrorAction SilentlyContinue) {',
      '  foreach ($ip in $DnsServers) {',
      '    try {',
      `      Add-DnsClientDohServerAddress -ServerAddress $ip -DohTemplate ${quotePowerShellSingle(v.dohTemplate)} -AllowFallbackToUdp $true -AutoUpgrade $true -ErrorAction Stop`,
      '    } catch {',
      '      Write-Warning "DoH untuk $ip sudah terdaftar atau dilewati: $($_.Exception.Message)"',
      '    }',
      '  }',
      '}',
    )
  } else {
    lines.push('', '# [2/4] URL DoH kosong — lewati registrasi DoH Windows 11.')
  }

  if (v.applyMtu) {
    lines.push(
      '',
      `Write-Host "[3/4] Mengatur MTU IPv4 menjadi ${safeMtu}" -ForegroundColor Cyan`,
      `netsh interface ipv4 set subinterface "$InterfaceAlias" mtu=${safeMtu} store=persistent`,
    )
  } else {
    lines.push(
      '',
      `# [3/4] MTU tetap default OS (opsional ubah manual: netsh interface ipv4 set subinterface ${quotedWinIf} mtu=${safeMtu} store=persistent)`,
    )
  }

  lines.push(
    '',
    'Write-Host "[4/4] Membersihkan DNS cache & memindai SSID sekitar" -ForegroundColor Cyan',
    'Clear-DnsClientCache',
    'netsh wlan show networks mode=bssid',
    '',
    'Write-Host "Selesai. Gunakan perintah di bawah jika ingin kembali ke DNS DHCP otomatis:" -ForegroundColor Green',
    `# Set-DnsClientServerAddress -InterfaceAlias ${quotedWinIf} -ResetServerAddresses`,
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
  const safeMacEchoLabel = sanitizeDoubleQuotedShellText(v.interfaceMacOs)

  const lines: string[] = [
    '#!/usr/bin/env bash',
    '# JunNet Network Optimizer — macOS Shell Script',
    '# Review perintah sebelum menjalankan: chmod +x junnet-optimize-macos.sh && ./junnet-optimize-macos.sh',
    `# Target Wi-Fi router (konfigurasi di admin router): Band ${safeBand} GHz | Ch ${safeChannel} | Width ${safeWidth} MHz`,
    '',
    'set -euo pipefail',
    `SERVICE_NAME=${quotedMacIf}`,
    '',
    'echo "[1/3] Menerapkan DNS ke layanan jaringan: ${SERVICE_NAME}"',
    `sudo networksetup -setdnsservers "$SERVICE_NAME" ${quotedArgs}`,
  ]

  if (v.applyMtu) {
    lines.push(
      '',
      `echo "[2/3] Mencari device hardware untuk ${safeMacEchoLabel} & mengatur MTU ${safeMtu}"`,
      'HW_DEV="$(networksetup -listallhardwareports | awk -v svc="$SERVICE_NAME" \'$0 == "Hardware Port: " svc { found=1; next } found && /^Device:/ { print $2; exit }\')"',
      'if [[ -n "${HW_DEV:-}" ]]; then',
      `  sudo networksetup -setMTU "$HW_DEV" ${safeMtu}`,
      'else',
      '  echo "Peringatan: device hardware tidak ditemukan, MTU dilewati."',
      'fi',
    )
  } else {
    lines.push(
      '',
      `# [2/3] MTU tetap default macOS (target: ${safeMtu}; jika ingin set manual: sudo networksetup -setMTU en0 ${safeMtu})`,
    )
  }

  lines.push(
    '',
    'echo "[3/3] Membersihkan DNS cache & menampilkan diagnostik Wi-Fi"',
    'sudo dscacheutil -flushcache',
    'sudo killall -HUP mDNSResponder',
    '# Catatan: utilitas `airport` sudah dihapus di macOS Sonoma+, gunakan system_profiler:',
    'system_profiler SPAirPortDataType | sed -n \'/Current Network Information:/,+25p\'',
    '',
    'echo "Selesai. Untuk kembali ke DNS DHCP otomatis:"',
    `# sudo networksetup -setdnsservers ${quotedMacIf} Empty`,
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

  const lines: string[] = [
    '#!/usr/bin/env bash',
    '# JunNet Network Optimizer — Linux (NetworkManager / systemd-resolved)',
    '# Review sebelum menjalankan: chmod +x junnet-optimize-linux.sh && ./junnet-optimize-linux.sh',
    `# Target Wi-Fi router (konfigurasi di admin router): Band ${safeBand} GHz | Ch ${safeChannel} | Width ${safeWidth} MHz`,
    '',
    'set -euo pipefail',
    `CON_NAME=${quotedLinIf}`,
    '',
    'echo "[1/3] Menerapkan DNS IPv4 via nmcli ke profil: ${CON_NAME}"',
    `nmcli connection modify "$CON_NAME" ipv4.dns ${quoteShellSingle(v4List)} ipv4.ignore-auto-dns yes`,
  ]

  if (v6List) {
    lines.push(
      `nmcli connection modify "$CON_NAME" ipv6.dns ${quoteShellSingle(v6List)} ipv6.ignore-auto-dns yes`,
    )
  }

  if (v.applyMtu) {
    lines.push(
      '',
      `echo "[2/3] Mengatur MTU menjadi ${safeMtu}"`,
      `nmcli connection modify "$CON_NAME" 802-11-wireless.mtu ${safeMtu} 2>/dev/null || nmcli connection modify "$CON_NAME" 802-3-ethernet.mtu ${safeMtu}`,
    )
  } else {
    lines.push('', `# [2/3] MTU tetap default NetworkManager (target referensi: ${safeMtu}).`)
  }

  lines.push(
    '',
    'echo "[3/3] Mengaktifkan ulang profil, membersihkan cache, & memindai Wi-Fi"',
    'nmcli connection up "$CON_NAME"',
    'if command -v resolvectl >/dev/null 2>&1; then',
    '  sudo resolvectl flush-caches',
    'fi',
    'nmcli dev wifi list',
    '',
    'echo "Selesai. Untuk kembali ke DNS otomatis (DHCP):"',
    `# nmcli connection modify ${quotedLinIf} ipv4.dns '' ipv4.ignore-auto-dns no && nmcli connection up ${quotedLinIf}`,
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
        filename: 'junnet-optimize-windows.ps1',
        content: buildWindowsScript(v),
      },
      macos: {
        filename: 'junnet-optimize-macos.sh',
        content: buildMacOsScript(v),
      },
      linux: {
        filename: 'junnet-optimize-linux.sh',
        content: buildLinuxScript(v),
      },
      android: {
        dotHostname: v.dotHostname,
        steps: [
          'Buka Pengaturan (Settings) → Jaringan & Internet (atau Koneksi → Pengaturan koneksi lainnya).',
          'Pilih DNS Pribadi (Private DNS) → Nama host penyedia DNS pribadi.',
          v.dotHostname
            ? `Tempel hostname berikut lalu ketuk Simpan: ${v.dotHostname}`
            : 'Isi hostname DoT penyedia DNS Anda (Android Private DNS membutuhkan hostname TLS, bukan alamat IP mentah).',
        ],
      },
      ios: {
        dotHostname: v.dotHostname,
        dnsList,
        steps: [
          'Opsi 1 (Per Wi-Fi): Buka Pengaturan → Wi-Fi → ikon (i) di jaringan Anda → Konfigurasi DNS → Manual → masukkan alamat DNS di atas.',
          'Opsi 2 (DNS Terenkripsi Sistem): Unduh profil .mobileconfig lokal di bawah menggunakan Safari, lalu buka Pengaturan → Umum → VPN & Manajemen Perangkat untuk memasangnya (profil tidak bertanda tangan karena dibuat 100% lokal di browser Anda).',
        ],
        mobileconfigXml: buildIosMobileconfig(v),
        mobileconfigFilename: 'junnet-dns-ios.mobileconfig',
      },
    },
  }
}
