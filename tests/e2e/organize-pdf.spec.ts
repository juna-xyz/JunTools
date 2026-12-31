import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { PDFDocument, PDFName, PDFString } from 'pdf-lib'
import { expect, test } from './fixtures'

/** Pages of 300 × 401, 300 × 402, … points, so that each one can be recognised in the result. */
async function makePdf(pageCount: number, prepare?: (doc: PDFDocument) => void): Promise<Buffer> {
  const doc = await PDFDocument.create()
  for (let n = 1; n <= pageCount; n++) doc.addPage([300, 400 + n]).drawText(`Halaman ${n}`, { x: 40, y: 200, size: 30 })
  prepare?.(doc)
  return Buffer.from(await doc.save())
}

async function open(page: Page, buffer: Buffer): Promise<void> {
  await page.goto('/organize-pdf')
  await page.locator('input[type=file]').first().setInputFiles({ name: 'rapor.pdf', mimeType: 'application/pdf', buffer })
  await expect(page.getByTestId('page-grid')).toBeVisible()
}

const cards = (page: Page) => page.getByTestId('page-grid').locator('> li')
/** Original page numbers in their present order. */
const order = (page: Page) => cards(page).evaluateAll((items) => items.map((item) => Number((item as HTMLElement).dataset.page)))
const press = (page: Page, place: number, action: 'back' | 'forward' | 'turn' | 'remove') =>
  page.getByTestId(`page-card-${place}`).locator(`[data-action=${action}]`).click()

/** Saves, downloads, and reads the pages of the new file as `original page number / rotation`. */
async function saveAndRead(page: Page, isMobile: boolean): Promise<{ name: string; pages: string[] }> {
  const main = () => (isMobile ? page.getByTestId('sticky-mobile-bar').getByRole('button').last() : null)
  await (main() ?? page.getByTestId('organize-pdf-save')).click()
  await expect(page.getByTestId('organize-pdf-result')).toBeInViewport()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    (main() ?? page.getByTestId('organize-pdf-download')).click(),
  ])
  const doc = await PDFDocument.load(readFileSync(await download.path()))
  return { name: download.suggestedFilename(), pages: doc.getPages().map((p) => `${p.getHeight() - 400}/${p.getRotation().angle}`) }
}

test('pages are moved, turned, deleted and saved the way they look', async ({ page, isMobile }) => {
  await open(page, await makePdf(5))
  await press(page, 1, 'forward')
  await press(page, 5, 'back')
  await press(page, 2, 'turn')
  await press(page, 3, 'remove')
  expect(await order(page)).toEqual([2, 1, 5, 4])
  await expect(page.getByTestId('organize-pdf-summary')).toHaveText('4 halaman · 1 dihapus')
  // The page that moved up has the focus now, for people who work with the keyboard
  await expect(page.getByTestId('page-card-3').locator('[data-action=remove]')).toBeFocused()

  expect(await saveAndRead(page, isMobile)).toEqual({ name: 'rapor-atur.pdf', pages: ['2/0', '1/90', '5/0', '4/0'] })

  // An older result must not look like the present one
  await press(page, 4, 'turn')
  await expect(page.getByTestId('organize-pdf-result')).toHaveCount(0)
  expect((await saveAndRead(page, isMobile)).pages).toEqual(['2/0', '1/90', '5/0', '4/90'])
})

test('every change can be undone, also putting everything back', async ({ page }) => {
  await open(page, await makePdf(3))
  const undo = page.getByTestId('organize-pdf-undo')
  await expect(undo).toBeDisabled()
  await press(page, 1, 'remove')
  await press(page, 1, 'turn')
  await page.getByTestId('organize-pdf-restore').click()
  expect(await order(page)).toEqual([1, 2, 3])
  await undo.click()
  expect(await order(page)).toEqual([2, 3])
  await expect(page.getByTestId('page-card-1')).toHaveAttribute('data-turn', '90')
  await undo.click()
  await undo.click()
  expect(await order(page)).toEqual([1, 2, 3])
  await expect(undo).toBeDisabled()

  // A PDF without pages does not exist
  await press(page, 1, 'remove')
  await press(page, 1, 'remove')
  await page.getByTestId('page-card-1').locator('[data-action=remove]').click({ force: true })
  expect(await order(page)).toEqual([3])
})

test('a page can be dragged to another place', async ({ page }) => {
  await open(page, await makePdf(4))
  const from = await page.getByTestId('page-drag-1').boundingBox()
  const to = await page.getByTestId('page-card-2').boundingBox()
  if (!from || !to) throw new Error('the grid is not on the screen')
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 })
  await page.mouse.move(to.x + to.width * 0.7, to.y + to.height / 2, { steps: 4 })
  // Like a person would: let go once the other page has made room
  await expect.poll(async () => (await order(page))[0]).toBe(2)
  await page.mouse.up()
  await expect.poll(() => order(page)).toEqual([2, 1, 3, 4])
  await page.getByTestId('organize-pdf-undo').click()
  expect(await order(page)).toEqual([1, 2, 3, 4])
})

test('only pages near the screen are drawn', async ({ page }) => {
  await open(page, await makePdf(120))
  const drawn = page.locator('[data-testid=page-thumbnail][data-status=shown]')
  await expect(page.getByTestId('page-card-1').locator('canvas')).toBeVisible()
  await expect(page.getByTestId('page-card-120').locator('canvas')).toHaveCount(0)
  await page.getByTestId('page-card-120').scrollIntoViewIfNeeded()
  await expect(page.getByTestId('page-card-120').locator('canvas')).toBeVisible()
  await expect(page.getByTestId('page-card-1').locator('canvas')).toHaveCount(0)
  expect(await drawn.count()).toBeLessThan(40)
})

test('says what a copy of the pages cannot keep', async ({ page }) => {
  await open(page, await makePdf(2))
  await expect(page.getByTestId('organize-pdf-loss')).toHaveCount(0)
  await open(
    page,
    await makePdf(2, (doc) => {
      doc.getForm().createTextField('nama').addToPage(doc.getPage(0))
      const item = doc.context.register(doc.context.obj({ Title: PDFString.of('Bab 1'), Dest: [doc.getPage(0).ref, 'Fit'] }))
      doc.catalog.set(PDFName.of('Outlines'), doc.context.register(doc.context.obj({ Type: 'Outlines', First: item, Last: item, Count: 1 })))
    }),
  )
  await expect(page.getByTestId('organize-pdf-loss')).toContainText(/formulir.*Bookmark/)
})
