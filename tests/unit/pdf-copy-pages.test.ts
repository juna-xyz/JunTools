import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodePDFRawStream, PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFString, StandardFonts } from 'pdf-lib'
import { loadCore } from './load.ts'

const { copyPagesOnly, isolatePages, LayerCollector, turnPages } =
  await loadCore<typeof import('../../src/core/pdf-copy-pages')>('pdf-copy-pages.ts')

const name = (text: string) => PDFName.of(text)
const hex = (text: string) => Buffer.from(text, 'latin1').toString('hex').toUpperCase()

/** Pages "RAHASIA1", "RAHASIA2", … of 200 × 301, 200 × 302, … points. */
async function makeDocument(pageCount: number): Promise<PDFDocument> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  for (let n = 1; n <= pageCount; n++) doc.addPage([200, 300 + n]).drawText(`RAHASIA${n}`, { x: 20, y: 100, size: 20, font })
  return doc
}

/** Copies pages the way the PDF worker does and opens the saved file again. */
async function extract(original: PDFDocument, indices: number[], turns: number[] = []): Promise<PDFDocument> {
  const source = await PDFDocument.load(await original.save())
  const target = await PDFDocument.create()
  await isolatePages(source)
  const layers = new LayerCollector()
  copyPagesOnly(source, target, indices, layers)
  turnPages(target, turns)
  layers.apply(target)
  return PDFDocument.load(await target.save())
}

/** Everything that is stored in the file, drawn or not. */
function storedText(doc: PDFDocument): string {
  return doc.context
    .enumerateIndirectObjects()
    .map(([, object]) => (object instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(object).decode()).toString('latin1') : object.toString()))
    .join('\n')
}

function storedPageCount(doc: PDFDocument): number {
  return doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFDict && o.get(name('Type')) === name('Page')).length
}

test('copies the chosen pages in the chosen order', async () => {
  const result = await extract(await makeDocument(4), [3, 0, 2])
  assert.deepEqual(result.getPages().map((page) => page.getHeight()), [304, 301, 303])
})

test('a page keeps its own rotation', async () => {
  const original = await makeDocument(2)
  original.getPage(1).node.set(name('Rotate'), original.context.obj(90))
  const result = await extract(original, [1, 0])
  assert.deepEqual(result.getPages().map((page) => page.getRotation().angle), [90, 0])
})

test('a turn is added to the rotation that the page already had', async () => {
  const original = await makeDocument(5)
  const [, second, third, fourth, fifth] = original.getPages()
  second.node.set(name('Rotate'), original.context.obj(270))
  third.node.set(name('Rotate'), original.context.obj(-90))
  // Readers show a page with a slanted angle upright
  fourth.node.set(name('Rotate'), original.context.obj(45))
  fifth.node.set(name('Rotate'), original.context.obj(90))
  // Many programs write the rotation once, for all pages
  original.catalog.Pages().set(name('Rotate'), original.context.obj(180))

  const result = await extract(original, [0, 1, 2, 3, 4], [90, 180, 90, 90, 0])
  assert.deepEqual(result.getPages().map((page) => page.getRotation().angle), [270, 90, 0, 90, 90])
})

test('nothing of the other pages stays in the file', async () => {
  const text = storedText(await extract(await makeDocument(3), [1]))
  assert.ok(text.includes(hex('RAHASIA2')))
  assert.ok(!text.includes(hex('RAHASIA1')))
  assert.ok(!text.includes(hex('RAHASIA3')))
})

test('a link to a page that was left out does not bring that page along', async () => {
  const original = await makeDocument(3)
  const [first, second, third] = original.getPages()
  for (const target of [second, third]) {
    const link = original.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 50, 50], Dest: [target.ref, 'Fit'] })
    first.node.addAnnot(original.context.register(link))
  }
  const result = await extract(original, [0, 1])
  assert.equal(storedPageCount(result), 2)
  assert.ok(!storedText(result).includes(hex('RAHASIA3')))
  // The link between two copied pages still works
  const annotation = result.getPage(0).node.Annots()?.lookup(0, PDFDict)
  assert.equal(annotation?.lookup(name('Dest'), PDFArray).get(0), result.getPage(1).ref)
})

test('a list of images shared by all pages is cut down to what the page draws', async () => {
  const original = await makeDocument(2)
  const image = (marker: string) =>
    original.context.register(
      original.context.stream(marker.padEnd(12, '.'), { Type: 'XObject', Subtype: 'Image', Width: 2, Height: 2, BitsPerComponent: 8, ColorSpace: 'DeviceRGB' }),
    )
  const shared = original.context.obj({ XObject: { Satu: image('SCAN-SATU'), Dua: image('SCAN-DUA') } })
  original.getPages().forEach((page, index) => {
    const draw = original.context.stream(`q 100 0 0 100 0 0 cm /${index === 0 ? 'Satu' : 'Dua'} Do Q`)
    page.node.set(name('Contents'), original.context.register(draw))
    page.node.set(name('Resources'), shared)
  })
  const text = storedText(await extract(original, [0]))
  assert.ok(text.includes('SCAN-SATU'))
  assert.ok(!text.includes('SCAN-DUA'))
})

test('form answers are kept as page content, without the answers of other pages', async () => {
  const original = await makeDocument(2)
  const form = original.getForm()
  original.getPages().forEach((page, index) => {
    // One group: from any field, the file leads to all the others
    const field = form.createTextField(`biodata.isian${index}`)
    field.setText(index === 0 ? 'JAWABAN-A' : 'JAWABAN-B')
    field.addToPage(page, { x: 10, y: 10, width: 150, height: 20 })
  })
  const result = await extract(original, [0])
  const text = storedText(result)
  assert.ok(text.includes(hex('JAWABAN-A')))
  assert.ok(!text.includes(hex('JAWABAN-B')))
  assert.doesNotMatch(text, /\/FT\b/)
})

test('a hidden layer stays hidden', async () => {
  const original = await makeDocument(1)
  const { context } = original
  const layer = (title: string) => context.register(context.obj({ Type: 'OCG', Name: PDFString.of(title) }))
  const shown = layer('Tampil')
  const hidden = layer('Tersembunyi')
  original.catalog.set(name('OCProperties'), context.obj({ OCGs: [shown, hidden], D: { Order: [shown, hidden], OFF: [hidden] } }))
  original.getPage(0).node.Resources()?.set(name('Properties'), context.obj({ A: shown, B: hidden }))

  const properties = (await extract(original, [0])).catalog.lookup(name('OCProperties'), PDFDict)
  const off = properties.lookup(name('D'), PDFDict).lookup(name('OFF'), PDFArray)
  assert.equal(properties.lookup(name('OCGs'), PDFArray).size(), 2)
  assert.equal(off.size(), 1)
  assert.match(off.lookup(0, PDFDict).toString(), /Tersembunyi/)
})
