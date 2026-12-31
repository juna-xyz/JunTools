import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { expect, test } from './fixtures'

const PHOTO = readFileSync('tests/fixtures/foto.jpg')
const photo = (name: string) => ({ name, mimeType: 'image/jpeg', buffer: PHOTO })
type Shared = ReturnType<typeof photo>

test.skip(({ browserName }) => browserName !== 'chromium', 'only Android can share to a web app')

/** Android opens the app by posting a form to it, which this page does in the same way. */
async function share(page: Page, baseURL: string | undefined, files: Shared[]) {
  await page.goto('about:blank')
  await page.setContent(`<form method="post" enctype="multipart/form-data" action="${baseURL}/share-target">
    <input type="file" name="files" multiple><button>Bagikan</button></form>`)
  await page.locator('input').setInputFiles(files)
  await page.locator('button').click()
}

async function openApp(page: Page) {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    // Ready means active, which is also when it starts to answer for pages opened later
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }))
    }
  })
}

const keptFiles = (page: Page) => page.evaluate(() => caches.has('juntools-shared-files'))

test('a shared photo opens in the chosen tool, without leaving the device', async ({ page, baseURL }) => {
  await openApp(page)
  const answered: boolean[] = []
  page.on('response', (response) => {
    if (response.url().endsWith('/share-target')) answered.push(response.fromServiceWorker())
  })
  await share(page, baseURL, [photo('KTP: “asli” 📷.jpg')])

  const panel = page.getByTestId('shared-files')
  await expect(panel).toContainText('KTP: “asli” 📷.jpg')
  expect(answered, 'answered by the service worker').toEqual([true])
  await expect(page).toHaveURL('/')
  expect(await keptFiles(page), 'deleted after reading').toBe(false)
  await panel.getByTestId('send-to-watermark-doc').click()

  await expect(page).toHaveURL('/watermark-doc')
  await expect(page.getByTestId('incoming-files')).toHaveText('Dari menu Bagikan:KTP: “asli” 📷.jpg')
  await page.goBack()
  await expect(page.locator('#hero-title')).toBeVisible()
  await expect(panel).toHaveCount(0)
})

test('photos and a document together can only go to ZIP', async ({ page, baseURL }) => {
  await openApp(page)
  await share(page, baseURL, [photo('a.jpg'), { name: 'b.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') }])
  const panel = page.getByTestId('shared-files')
  await expect(panel.locator('li')).toHaveText(['a.jpg', 'b.pdf', /KB|B/])
  await panel.getByRole('button', { name: /ZIP/ }).click()
  await expect(page.getByTestId('incoming-files')).toHaveText('Dari menu Bagikan:2 file')
})

test('files that no page picked up are deleted the next time', async ({ page, baseURL }) => {
  await openApp(page)
  await page.evaluate(async () => {
    const cache = await caches.open('juntools-shared-files')
    await cache.put('/shared-files/0', new Response('lama', { headers: { 'X-File-Name': 'lama.txt' } }))
  })
  await share(page, baseURL, [photo('baru.jpg')])
  await expect(page.getByTestId('shared-files').locator('li')).toHaveText(['baru.jpg', /KB|B/])

  await page.evaluate(async () => (await caches.open('juntools-shared-files')).put('/shared-files/0', new Response('sisa')))
  await page.reload()
  await expect(page.locator('#hero-title')).toBeVisible()
  await expect.poll(() => keptFiles(page)).toBe(false)
  await expect(page.getByTestId('shared-files')).toHaveCount(0)
})

test('without the service worker the page explains what to do', async ({ page, baseURL }) => {
  await share(page, baseURL, [photo('a.jpg')])
  await expect(page.getByTestId('shared-files')).toContainText('File belum bisa diterima')
  await expect(page).toHaveURL('/')
})

test.describe('every tool on offer takes the file', () => {
  test.skip(({ isMobile }) => isMobile, 'the same code as on a wide screen')

  const samples = {
    photo: async () => ({ mimeType: 'image/jpeg', buffer: PHOTO }),
    video: async () => ({ mimeType: 'video/mp4', buffer: readFileSync('tests/fixtures/konser.mp4') }),
    pdf: async () => {
      const doc = await PDFDocument.create()
      doc.addPage([300, 400])
      return { mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }
    },
  }
  const tools: Record<keyof typeof samples, string[]> = {
    photo: ['image-compressor', 'jpg-to-pdf', 'watermark-doc', 'image-converter', 'doc-scanner', 'id-photo-sheet', 'sr-image'],
    pdf: ['compress-pdf', 'sign-pdf', 'merge-pdf', 'watermark-doc', 'organize-pdf', 'split-pdf', 'pdf-to-image'],
    video: ['video-compressor', 'video-to-mp3', 'sr-video'],
  }
  for (const kind of ['photo', 'pdf', 'video'] as const) {
    for (const tool of tools[kind]) {
      test(`${kind} → ${tool}`, async ({ page, baseURL }) => {
        await openApp(page)
        await share(page, baseURL, [{ name: 'kiriman', ...(await samples[kind]()) }])
        await expect(page.getByTestId('shared-files').locator('[data-testid^=send-to-]')).toHaveCount(tools[kind].length)
        await page.getByTestId(`send-to-${tool}`).click()
        await expect(page.getByTestId('incoming-files')).toHaveText('Dari menu Bagikan:kiriman', { timeout: 30_000 })
      })
    }
  }
})
