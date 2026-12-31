import {
  decodePDFRawStream,
  degrees,
  PDFArray,
  PDFDict,
  PDFName,
  PDFNull,
  PDFObjectCopier,
  PDFPage,
  PDFRawStream,
  PDFRef,
  type PDFDocument,
  type PDFObject,
  type PDFPageLeaf,
} from 'pdf-lib'

const N = {
  AcroForm: PDFName.of('AcroForm'),
  Annots: PDFName.of('Annots'),
  BaseState: PDFName.of('BaseState'),
  Contents: PDFName.of('Contents'),
  D: PDFName.of('D'),
  OCGs: PDFName.of('OCGs'),
  OCProperties: PDFName.of('OCProperties'),
  OFF: PDFName.of('OFF'),
  ON: PDFName.of('ON'),
  Parent: PDFName.of('Parent'),
  PieceInfo: PDFName.of('PieceInfo'),
  Resources: PDFName.of('Resources'),
  XObject: PDFName.of('XObject'),
}

/** Names drawn with the `Do` operator, or null when a content stream cannot be read. */
function collectDrawnNames(streams: readonly PDFObject[], into: Set<PDFName>): boolean {
  for (const stream of streams) {
    if (!(stream instanceof PDFRawStream)) return false
    let text: string
    try {
      text = new TextDecoder('latin1').decode(decodePDFRawStream(stream).decode())
    } catch {
      return false
    }
    for (const match of text.matchAll(/\/([^\s/<>()[\]{}%]+)\s+Do\b/g)) into.add(PDFName.of(match[1]))
  }
  return true
}

/**
 * Many programs give all pages one shared list of images. Copied as it is, a single extracted page
 * would carry the scans of every other page, so this keeps only what the page itself draws.
 */
function keepOnlyDrawnXObjects(page: PDFPageLeaf): void {
  const resources = page.Resources()
  const xObjects = resources?.lookupMaybe(N.XObject, PDFDict)
  if (!resources || !xObjects) return

  const contents = page.Contents()
  const streams =
    contents instanceof PDFArray ? contents.asArray().map((ref) => page.context.lookup(ref)) : contents ? [contents] : []
  const drawn = new Set<PDFName>()
  if (!collectDrawnNames(streams.filter((s) => s !== undefined), drawn)) return

  // A form without resources of its own borrows those of the page
  const checked = new Set<PDFName>()
  for (const name of drawn) {
    if (checked.has(name)) continue
    checked.add(name)
    const form = xObjects.lookup(name)
    if (form instanceof PDFRawStream && form.dict.get(PDFName.of('Subtype')) === PDFName.of('Form')) {
      if (!form.dict.has(N.Resources) && !collectDrawnNames([form], drawn)) return
    }
  }

  const kept = page.context.obj({})
  for (const [name, value] of xObjects.entries()) {
    if (drawn.has(name)) kept.set(name, value)
  }
  const ownResources = resources.clone()
  ownResources.set(N.XObject, kept)
  page.set(N.Resources, ownResources)
}

/**
 * Turns form fields into plain page content. A copy cannot stay fillable, and every field links to the
 * whole form, which would hide the answers from other pages in the new file.
 */
function detachForm(source: PDFDocument): void {
  if (!source.catalog.has(N.AcroForm)) return
  try {
    source.getForm().flatten({ updateFieldAppearances: false })
  } catch {
    // Damaged form: the fields keep their look below, just without the link to the other ones
  }
  for (const page of source.getPages()) {
    for (const ref of page.node.Annots()?.asArray() ?? []) {
      const annotation = source.context.lookup(ref)
      if (annotation instanceof PDFDict) annotation.delete(N.Parent)
    }
  }
}

/** Collects the layers of all sources, so that a layer hidden in the original stays hidden. */
export class LayerCollector {
  private readonly all: PDFObject[] = []
  private readonly hidden: PDFObject[] = []

  add(source: PDFDocument, copier: PDFObjectCopier): void {
    try {
      const properties = source.catalog.lookupMaybe(N.OCProperties, PDFDict)
      const layers = properties?.lookupMaybe(N.OCGs, PDFArray)?.asArray() ?? []
      const defaults = properties?.lookupMaybe(N.D, PDFDict)
      const listed = (key: PDFName) =>
        new Set((defaults?.lookupMaybe(key, PDFArray)?.asArray() ?? []).map((item) => item.toString()))
      const off = listed(N.OFF)
      const on = listed(N.ON)
      const offByDefault = defaults?.get(N.BaseState) === PDFName.of('OFF')
      for (const layer of layers) {
        if (!(layer instanceof PDFRef)) continue
        const copied = copier.copy(layer)
        this.all.push(copied)
        const key = layer.toString()
        if (off.has(key) || (offByDefault && !on.has(key))) this.hidden.push(copied)
      }
    } catch {
      // Malformed layer list: the pages themselves are still fine
    }
  }

  apply(target: PDFDocument): void {
    if (this.all.length === 0) return
    target.catalog.set(
      N.OCProperties,
      target.context.obj({ OCGs: this.all, D: { Order: this.all, OFF: this.hidden } }),
    )
  }
}

/**
 * First step before `copyPagesOnly`: cuts everything that ties a page of `source` to other pages.
 * `source` is changed and must not be used for anything else afterwards.
 */
export async function isolatePages(source: PDFDocument): Promise<void> {
  detachForm(source)
  await source.flush()
  for (const page of source.getPages()) {
    keepOnlyDrawnXObjects(page.node)
    page.node.delete(PDFName.of('B'))
    page.node.delete(N.PieceInfo)
  }
}

/**
 * Appends pages of an isolated `source` to `target`. pdf-lib's own `copyPages` follows internal links
 * (a table of contents, for example) and stores the linked pages invisibly in the file. Here such
 * links lead to the copied page, or nowhere if that page was not selected.
 */
export function copyPagesOnly(
  source: PDFDocument,
  target: PDFDocument,
  indices: readonly number[],
  layers: LayerCollector,
): void {
  const pages = source.getPages()
  const copier = PDFObjectCopier.for(source.context, target.context)
  const known = (copier as unknown as { traversedObjects: Map<PDFObject, PDFObject> }).traversedObjects
  for (const page of pages) known.set(page.ref, PDFNull)
  const refs = indices.map((index) => {
    const ref = target.context.nextRef()
    known.set(pages[index].ref, ref)
    return ref
  })
  indices.forEach((index, i) => {
    const node = copier.copy(pages[index].node)
    target.context.assign(refs[i], node)
    target.addPage(PDFPage.of(node, refs[i], target))
  })
  layers.add(source, copier)
}

/** Turns the pages of `target` clockwise, each on top of the rotation it already has. */
export function turnPages(target: PDFDocument, turns: readonly number[]): void {
  target.getPages().forEach((page, index) => {
    const turn = turns[index]
    if (!turn) return
    const own = page.getRotation().angle
    // Readers ignore an angle that is not a quarter turn, and pdf-lib refuses to write one
    page.setRotation(degrees(((((own % 90 === 0 ? own : 0) + turn) % 360) + 360) % 360))
  })
}
