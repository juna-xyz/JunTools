import type { Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { expect, test } from './fixtures'

const PHOTO = 'tests/fixtures/foto.jpg'
const VIDEO = 'tests/fixtures/konser.mp4'

async function pdf(name: string, pageCount: number) {
  const doc = await PDFDocument.create()
  for (let page = 1; page <= pageCount; page++) doc.addPage([300, 400]).drawText(`Halaman ${page}`, { x: 40, y: 200 })
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }
}

const choose = (page: Page, files: Parameters<ReturnType<Page['locator']>['setInputFiles']>[0]) =>
  page.locator('input[type=file]').first().setInputFiles(files)

/** The main button of a tool: in its settings on a wide screen, in the bar at the bottom on a phone. */
const start = (page: Page, isMobile: boolean, button: string) =>
  (isMobile ? page.getByTestId('sticky-mobile-bar').getByRole('button').last() : page.locator(button)).click()

test('a scan goes on to Kompres PDF and Tanda Tangan without choosing it again', async ({ page, isMobile }) => {
  await page.goto('/doc-scanner')
  await page.locator('#doc-scanner-upload-input').setInputFiles(PHOTO)
  await page.getByTestId('send-to-compress-pdf').click()

  await expect(page).toHaveURL('/compress-pdf')
  await expect(page.getByTestId('incoming-files')).toHaveText('Dari Foto Dokumen:foto-scan.pdf')
  await start(page, isMobile, '[data-testid=compress-pdf-run]')
  await page.getByTestId('compress-pdf-result').getByTestId('send-to-sign-pdf').click()

  await expect(page).toHaveURL('/sign-pdf')
  await expect(page.getByTestId('incoming-files')).toContainText('Dari Kompres PDF:foto-scan')
  await expect(page.getByTestId('sign-pdf-save')).toBeAttached()

  // An old file must not come back by itself
  await page.reload()
  await expect(page.locator('#sign-pdf-dropzone')).toBeVisible()
  await page.goBack()
  await expect(page.locator('#compress-pdf-dropzone')).toBeVisible()
  await page.goForward()
  await expect(page.locator('#sign-pdf-dropzone')).toBeVisible()
  await expect(page.getByTestId('incoming-files')).toHaveCount(0)
})

test('several results arrive together, and the note leaves with the files', async ({ page, isMobile }) => {
  await page.goto('/pdf-to-image')
  await choose(page, await pdf('rapor.pdf', 3))
  await start(page, isMobile, '#pdf2img-start-btn')
  await expect(page.getByTestId('continue-with').getByRole('button')).toHaveText(['Image Compressor', 'Image to PDF', 'Image Converter'])
  await page.getByTestId('send-to-jpg-to-pdf').click()

  await expect(page.getByTestId('incoming-files')).toHaveText('Dari PDF to Image:3 file')
  await expect(page.getByTestId('page-number-badge')).toHaveCount(3)
  await page.locator('#toolbar-clear-all-btn').click()
  await expect(page.getByTestId('incoming-files')).toHaveCount(0)
  await choose(page, PHOTO)
  await expect(page.getByTestId('page-number-badge')).toHaveCount(1)
  await expect(page.getByTestId('incoming-files')).toHaveCount(0)
})

test.describe('every other result can go on', () => {
  test.skip(({ isMobile }) => isMobile, 'the same code as on a wide screen')

  const results: readonly { route: string; button: string; file: () => Parameters<typeof choose>[1] | ReturnType<typeof pdf>; to: string; note: RegExp }[] = [
    { route: '/jpg-to-pdf', button: '#convert-to-pdf-btn', file: () => PHOTO, to: 'compress-pdf', note: /^Dari Image to PDF:foto\.pdf$/ },
    { route: '/split-pdf', button: '#split-start-btn', file: () => pdf('rapor.pdf', 3), to: 'sign-pdf', note: /^Dari Split PDF:rapor-ekstrak\.pdf$/ },
    { route: '/organize-pdf', button: '[data-testid=organize-pdf-save]', file: () => pdf('rapor.pdf', 3), to: 'compress-pdf', note: /^Dari Atur Halaman:rapor-atur\.pdf$/ },
    { route: '/watermark-doc', button: '[data-testid=watermark-run]', file: () => PHOTO, to: 'image-compressor', note: /^Dari Watermark KTP:foto-watermark\.\w+$/ },
    { route: '/watermark-doc', button: '[data-testid=watermark-run]', file: () => pdf('ktp.pdf', 1), to: 'merge-pdf', note: /^Dari Watermark KTP:ktp-watermark\.pdf$/ },
    { route: '/id-photo-sheet', button: '[data-testid=idphoto-generate]', file: () => PHOTO, to: 'compress-pdf', note: /^Dari Pas Foto & KTP:.+\.pdf$/ },
    { route: '/image-converter', button: '#converter-start-btn', file: () => PHOTO, to: 'watermark-doc', note: /^Dari Image Converter:foto\.\w+$/ },
    { route: '/image-compressor', button: '#compressor-start-btn', file: () => PHOTO, to: 'jpg-to-pdf', note: /^Dari Image Compressor:foto-kompres\.\w+$/ },
    { route: '/sr-image', button: '#sr-image-start-btn', file: () => PHOTO, to: 'image-compressor', note: /^Dari Image Upscaler:foto-.+$/ },
    { route: '/video-compressor', button: '#video-compress-btn', file: () => VIDEO, to: 'video-to-mp3', note: /^Dari Video Compressor:konser-kompres\.mp4$/ },
    { route: '/sr-video', button: '#sr-video-start-btn', file: () => VIDEO, to: 'video-compressor', note: /^Dari Video Upscaler:konser-upscale\.mp4$/ },
  ]
  for (const { route, button, file, to, note } of results) {
    test(`${route} → ${to}`, async ({ page }) => {
      await page.goto(route)
      await choose(page, await file())
      await expect(page.locator(button)).toBeEnabled({ timeout: 30_000 })
      await page.locator(button).click()
      await page.getByTestId(`send-to-${to}`).click({ timeout: 45_000 })
      await expect(page).toHaveURL(`/${to}`)
      await expect(page.getByTestId('incoming-files')).toHaveText(note, { timeout: 30_000 })
    })
  }

  test('/merge-pdf → compress-pdf', async ({ page }) => {
    await page.goto('/merge-pdf')
    await choose(page, [await pdf('a.pdf', 1), await pdf('b.pdf', 2)])
    await page.locator('#merge-start-btn').click()
    await page.getByTestId('send-to-compress-pdf').click()
    await expect(page.getByTestId('incoming-files')).toHaveText('Dari Merge PDF:gabungan.pdf')
  })

  test('/sign-pdf → merge-pdf', async ({ page }) => {
    await page.goto('/sign-pdf')
    await choose(page, await pdf('surat.pdf', 1))
    await page.getByTestId('sign-tab-type').click()
    await page.getByPlaceholder(/nama/i).fill('Budi')
    await page.getByTestId('sign-use-signature').click()
    await page.getByTestId('sign-pdf-save').click()
    await page.getByTestId('send-to-merge-pdf').click()
    await expect(page.getByTestId('incoming-files')).toHaveText('Dari Tanda Tangan PDF:surat-ttd.pdf')
  })
})
