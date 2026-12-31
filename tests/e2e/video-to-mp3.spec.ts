import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { pitchAt, readMp3 } from './audio'
import { expect, test } from './fixtures'

const CONCERT = 'tests/fixtures/konser.mp4'

test.beforeEach(async ({ page }) => {
  await page.goto('/video-to-mp3')
})

/** The main button: inside the settings on a wide screen, in the bar at the bottom on a phone. */
const mainButton = (page: Page, isMobile: boolean) =>
  isMobile ? page.getByTestId('sticky-mobile-bar').getByRole('button').last() : page.locator('#audio-convert-btn')

async function convert(page: Page, isMobile: boolean): Promise<{ name: string; file: Buffer }> {
  await mainButton(page, isMobile).click()
  const result = page.getByTestId('audio-result-card')
  await expect(result.locator('#audio-download-btn')).toBeVisible({ timeout: 30_000 })
  await expect(result.getByRole('status')).toHaveCount(0)
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#audio-download-btn').click()])
  // On Ubuntu, WebKit reads the name with libsoup 3.6, which turns spaces into underscores. Safari has no libsoup.
  const name = download.suggestedFilename().replaceAll('_', ' ')
  await expect(page.getByTestId('audio-result-name')).toHaveAttribute('title', name)
  return { name, file: await readFile(await download.path()) }
}

test('takes the sound out of a video', async ({ page, isMobile }) => {
  await page.locator('input[type=file]').setInputFiles(CONCERT)
  await expect(mainButton(page, isMobile)).toBeEnabled({ timeout: 30_000 })
  const { name, file } = await convert(page, isMobile)
  expect(name).toBe('konser.mp3')
  const { kbps, seconds } = readMp3(file)
  expect(kbps).toEqual([192])
  expect(seconds).toBeCloseTo(6, 0)
  expect(await pitchAt(page, file, 1)).toBeCloseTo(440, -1.5)
  expect(await pitchAt(page, file, 4.5)).toBeCloseTo(880, -1.5)
  // The title and the place of the recording stay behind
  expect(file.toString('latin1')).not.toMatch(/Rahasia|106\.8/)
})

test('trims, keeps the typed name and copies the original sound', async ({ page, isMobile }) => {
  await page.locator('input[type=file]').setInputFiles(CONCERT)
  await expect(mainButton(page, isMobile)).toBeEnabled({ timeout: 30_000 })
  await page.locator('#audio-advanced-toggle').click()

  await page.locator('#audio-trim-start').fill('0:05')
  await page.locator('#audio-trim-end').fill('0:02')
  await expect(mainButton(page, isMobile)).toBeDisabled()
  await page.locator('#audio-trim-start').fill('0:04')
  await page.locator('#audio-trim-end').fill('')
  const trimmed = await convert(page, isMobile)
  expect(trimmed.name).toBe('konser-potong.mp3')
  expect(readMp3(trimmed.file).seconds).toBeCloseTo(2, 0)
  expect(await pitchAt(page, trimmed.file, 0.5)).toBeCloseTo(880, -1.5)

  await page.getByTestId('audio-filename').fill('Nada Dering: Bali?')
  await page.locator('#audio-trim-start').fill('')
  await page.getByTestId('audio-format-copy').click()
  const copied = await convert(page, isMobile)
  expect(copied.name).toBe('Nada Dering- Bali.m4a')
  expect(copied.file.toString('latin1', 4, 11)).toBe('ftypM4A')
})

test('says why a file cannot be used', async ({ page, isMobile }) => {
  const input = page.locator('input[type=file]')
  await input.setInputFiles({ name: 'jahat.mp4', mimeType: 'video/mp4', buffer: Buffer.from(`<!doctype html><script>alert(1)</script>${' '.repeat(80)}`) })
  await expect(page.getByTestId('audio-error')).toBeVisible()

  await input.setInputFiles('tests/fixtures/bisu.mp4')
  await expect(page.getByTestId('audio-silent-note')).toBeVisible({ timeout: 30_000 })
  await expect(mainButton(page, isMobile)).toBeDisabled()
})
