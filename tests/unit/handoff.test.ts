import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadCore } from './load.ts'

const { fileKind, packFiles, receiversOf, sharedReceivers, unpackFiles } =
  await loadCore<typeof import('../../src/core/handoff')>('handoff.ts')
const { getActiveTools } = await loadCore<typeof import('../../src/core/registry')>('registry.ts')

const file = (name: string, type = '') => new File(['x'], name, { type })

test('recognises files by type, and by name when the phone sends no type', () => {
  assert.equal(fileKind(file('a.pdf', 'application/pdf')), 'pdf')
  assert.equal(fileKind(file('IMG_1.HEIC')), 'image')
  assert.equal(fileKind(file('a', 'image/jpeg')), 'image')
  assert.equal(fileKind(file('film.mkv')), 'video')
  assert.equal(fileKind(file('PTT-1.opus', 'audio/ogg')), 'audio')
  assert.equal(fileKind(file('a.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')), null)
  assert.equal(fileKind(file('tanpa-akhiran')), null)
})

test('only offers tools that exist, and never the one that made the file', () => {
  const active = new Set(getActiveTools().map((tool) => tool.id))
  for (const kind of ['pdf', 'image', 'video', 'audio'] as const) {
    for (const id of receiversOf(kind)) assert.ok(active.has(id), id)
    for (const id of receiversOf(kind)) assert.ok(!receiversOf(kind, { from: id }).includes(id), id)
  }
  assert.deepEqual(receiversOf('pdf', { from: 'doc-scanner' }).slice(0, 2), ['compress-pdf', 'sign-pdf'])
  assert.deepEqual(receiversOf('audio', { from: 'video-to-mp3' }), [])
})

test('several files only go to tools that take several', () => {
  assert.deepEqual(receiversOf('pdf', { count: 2 }), ['merge-pdf'])
  assert.deepEqual(receiversOf('video', { count: 2 }), [])
  assert.ok(!receiversOf('image', { count: 2 }).includes('watermark-doc'))
})

test('shared files of any mix can at least be zipped', () => {
  assert.equal(sharedReceivers([file('a.pdf')])[0], 'compress-pdf')
  assert.ok(!sharedReceivers([file('a.pdf')]).includes('zip-compressor'))
  assert.deepEqual(sharedReceivers([file('a.mp4'), file('b.mp4')]), ['zip-compressor'])
  assert.deepEqual(sharedReceivers([file('a.pdf'), file('b.jpg')]), ['zip-compressor'])
  assert.deepEqual(sharedReceivers([file('a.docx')]), ['zip-compressor'])
  assert.deepEqual(sharedReceivers([]), [])
})

test('files arrive once, and only on the page they were sent to', () => {
  const state = packFiles([file('a.pdf')], 'doc-scanner')
  const parcel = unpackFiles(structuredClone(state))
  assert.deepEqual([parcel?.from, parcel?.files.map((f) => f.name)], ['doc-scanner', ['a.pdf']])
  // Back, Forward or a reload
  assert.equal(unpackFiles(state), null)

  const lost = packFiles([file('rahasia.pdf')], 'doc-scanner')
  assert.equal(unpackFiles(null), null, 'opened from a normal link')
  assert.equal(unpackFiles(lost), null, 'files that never arrived are forgotten')
})

test('a newer parcel replaces an older one', () => {
  const first = packFiles([file('lama.pdf')], 'merge-pdf')
  const second = packFiles([file('baru.pdf')], 'merge-pdf')
  assert.notDeepEqual(first, second)
  assert.equal(unpackFiles(second)?.files[0].name, 'baru.pdf')
  assert.equal(unpackFiles(first), null)
})
