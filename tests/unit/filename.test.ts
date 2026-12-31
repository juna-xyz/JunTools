import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadCore } from './load.ts'

const {
  appendTimestampToBase,
  extractBaseName,
  formatBatchFilename,
  isWindowsReservedName,
  sanitizeFilename,
  sanitizeFilenameBase,
  splitSafePathSegments,
  withNameSuffix,
} = await loadCore<typeof import('../../src/core/filename')>('filename.ts')

const bytes = (text: string) => new TextEncoder().encode(text).byteLength
const noon = new Date(2026, 11, 31, 12, 5)

test('keeps ordinary names as they were typed', () => {
  const names: [string, string][] = [
    ['Surat Lamaran', 'Surat Lamaran.pdf'],
    ['CV Budi (final)', 'CV Budi (final).pdf'],
    ['Résumé 履歴書', 'Résumé 履歴書.pdf'],
    ['Surat 001/SK/XII/2026', 'Surat 001-SK-XII-2026.pdf'],
  ]
  for (const [typed, saved] of names) assert.equal(sanitizeFilename(typed, 'pdf'), saved)
})

test('the extension is written once, whatever was typed', () => {
  for (const typed of ['laporan', 'laporan.pdf', 'laporan.PDF', 'laporan.pdf.pdf', 'laporan.pdf .']) {
    assert.equal(sanitizeFilename(typed, 'pdf'), 'laporan.pdf', typed)
  }
  assert.equal(sanitizeFilename('laporan.v2', '.PDF'), 'laporan.v2.pdf')
})

test('removes paths, hidden characters and characters that systems refuse', () => {
  const names: [string, string][] = [
    ['../../etc/passwd', 'passwd.pdf'],
    ['C:\\Users\\budi\\lamaran', 'lamaran.pdf'],
    ['a<b>c"d?e*f', 'abcdef.pdf'],
    // Right-to-left override: would show `gpj.pdf` as `fdp.jpg`
    ['foto\u202egpj', 'fotogpj.pdf'],
    ['a\u200bb\u0000c', 'abc.pdf'],
    ['.tersembunyi', 'tersembunyi.pdf'],
  ]
  for (const [typed, saved] of names) assert.equal(sanitizeFilename(typed, 'pdf'), saved, JSON.stringify(typed))
  assert.deepEqual(splitSafePathSegments('../a/./b//c\\d'), ['a', 'b', 'c', 'd'])
})

test('names that Windows keeps for devices get a prefix', () => {
  for (const name of ['CON', 'con', 'nul', 'COM1', 'lpt9', 'con .txt']) assert.equal(isWindowsReservedName(name), true, name)
  for (const name of ['console', 'COM', 'kontrak']) assert.equal(isWindowsReservedName(name), false, name)
  assert.equal(sanitizeFilename('CON', 'pdf'), 'file-CON.pdf')
})

test('a name is never empty and never too long', () => {
  for (const typed of ['', '   ', '...', '///', '\u200b']) {
    assert.match(sanitizeFilename(typed, 'pdf'), /^[^.\s].*\.pdf$/, JSON.stringify(typed))
  }
  for (const typed of ['a'.repeat(500), '漢'.repeat(500), '👩‍👩‍👧'.repeat(200)]) {
    const saved = sanitizeFilename(typed, 'pdf', { includeTimestamp: true })
    assert.ok(bytes(saved) <= 200, `${bytes(saved)} bytes`)
    assert.ok(saved.isWellFormed() && saved.endsWith('.pdf'))
  }
  // The cut falls between emoji, not inside one
  const family = '👩‍👩‍👧'
  assert.equal(sanitizeFilenameBase(family.repeat(200)).replaceAll(family, ''), '')
})

test('names for the command line hold only safe characters', () => {
  for (const typed of ["x'; rm -rf / #", '$(id)', '--exec ls', '%(title)s', 'liburan bali', '日本語']) {
    assert.match(sanitizeFilenameBase(typed, { cliSafe: true }), /^[A-Za-z0-9_][A-Za-z0-9_-]*$/, typed)
  }
})

test('the timestamp is added once', () => {
  assert.equal(appendTimestampToBase('lamaran', noon), 'lamaran_2026-12-31_12-05')
  assert.equal(appendTimestampToBase('lamaran_2026-01-01_08-00', noon), 'lamaran_2026-12-31_12-05')
  assert.equal(sanitizeFilename('lamaran', 'pdf', { includeTimestamp: true, timestampDate: noon }), 'lamaran_2026-12-31_12-05.pdf')
  // Digits that belong to the user stay
  assert.equal(appendTimestampToBase('mutasi 2026-01-01', noon), 'mutasi 2026-01-01_2026-12-31_12-05')
})

test('files of one batch sort in order', () => {
  assert.equal(formatBatchFilename('buku', 3, 9, 'jpg'), 'buku-03.jpg')
  assert.equal(formatBatchFilename('buku', 3, 120, 'jpg'), 'buku-003.jpg')
  assert.equal(formatBatchFilename('buku.zip', 1, 2, 'pdf', { suffixLabel: 'halaman' }), 'buku-halaman-01.pdf')
})

test('takes the suggestion from the source file', () => {
  assert.equal(extractBaseName('Ijazah S1.scan.PDF'), 'Ijazah S1.scan')
  assert.equal(extractBaseName('/sdcard/Download/foto.jpg'), 'foto')
  assert.equal(withNameSuffix('lamaran', 'kompres'), 'lamaran-kompres')
  assert.equal(withNameSuffix('lamaran-kompres', 'kompres'), 'lamaran-kompres')
  assert.equal(withNameSuffix('lamaran-kompres_2026-12-31_12-05', 'kompres'), 'lamaran-kompres')
  assert.match(withNameSuffix('a'.repeat(300), 'kompres'), /^a+-kompres$/)
})
