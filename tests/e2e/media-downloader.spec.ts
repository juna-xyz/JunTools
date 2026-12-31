import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

const LINK = 'https://youtu.be/dQw4w9WgXcQ'

/** Records what the page copies: WebKit has no permission that a test could grant for the real clipboard. */
async function openPage(page: Page): Promise<() => Promise<string | undefined>> {
  await page.addInitScript(() => {
    const copied: string[] = []
    Object.assign(window, { copied })
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => void copied.push(text) } })
  })
  await page.goto('/media-downloader')
  return () => page.evaluate(() => (window as unknown as { copied: string[] }).copied.at(-1))
}

test('makes a command for the pasted link and copies exactly that', async ({ page, isMobile }) => {
  const lastCopied = await openPage(page)
  const command = page.getByTestId('media-command')
  await expect(page.locator('#media-copy-btn')).toBeDisabled()

  for (const [url, site] of [
    [LINK, 'YouTube'],
    ['https://www.instagram.com/reel/DAbc123/?igsh=xyz==', 'Instagram'],
    ['https://vt.tiktok.com/ZSabc/', 'TikTok'],
    ['https://fb.watch/abc_-1/', 'Facebook'],
  ]) {
    await page.getByTestId('media-url').fill(url)
    await expect(page.getByTestId('media-platform')).toHaveText(site)
    await expect(command).toHaveText(new RegExp(`^yt-dlp .*--recode-video mp4 .* -- '${RegExp.escape(url)}'$`))
  }

  await page.locator('#media-copy-btn').click()
  await expect(page.getByText('Tersalin').first()).toBeVisible()
  expect(await lastCopied()).toBe(await command.textContent())

  if (isMobile) {
    await expect(page.getByTestId('phone-note')).toBeVisible()
    await page.getByTestId('media-mode-mp3').click()
    await page.getByTestId('sticky-mobile-bar').getByRole('button').last().click()
    expect(await lastCopied()).toContain('--audio-format mp3')
  }
})

test('shows why a link is refused, and no command', async ({ page }) => {
  await openPage(page)
  for (const url of [
    'halo', 'http://youtu.be/a', 'javascript:alert(1)', 'https://localhost/a', 'https://192.168.1.1/a', '--exec=calc https://youtu.be/a',
    'https://youtu.be/abc;rm -rf /', 'https://youtu.be/$(whoami)', 'https://youtu.be/`id`', "https://youtu.be/a'b", 'https://youtu.be/a|b',
  ]) {
    await page.getByTestId('media-url').fill(url)
    await expect(page.getByTestId('media-url-error'), url).toBeVisible()
    await expect(page.getByTestId('media-command'), url).toHaveCount(0)
    await expect(page.locator('#media-copy-btn'), url).toBeDisabled()
  }
})

test('a second pasted line is not joined to the link', async ({ page }) => {
  await openPage(page)
  await page.getByTestId('media-url').evaluate((input) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', 'https://youtu.be/abc\nrm -rf ~')
    input.focus()
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
  })
  await expect(page.getByTestId('media-url-error')).toBeVisible()
  await expect(page.getByTestId('media-command')).toHaveCount(0)
})

test('offers the short form of a playlist link', async ({ page }) => {
  await openPage(page)
  await page.getByTestId('media-url').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1&index=2')
  await expect(page.getByTestId('media-command')).toHaveCount(0)
  await page.getByTestId('media-url-suggestion').click()
  await expect(page.getByTestId('media-command')).toContainText("-- 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'")
})

test('advanced options reach the command, except the ones Android does not have', async ({ page }) => {
  await openPage(page)
  const command = page.getByTestId('media-command')
  await page.getByTestId('media-url').fill(LINK)
  await page.locator('#media-advanced-toggle').click()

  await page.locator('#media-section-start').fill('1:10')
  await page.locator('#media-section-end').fill('0:30')
  await expect(command).toHaveCount(0)
  await page.locator('#media-section-start').fill('0:10')
  await expect(command).toContainText("--download-sections '*0:10-0:30'")

  await page.getByTestId('media-embed').check()
  await page.getByTestId('media-subtitles').selectOption('id,en')
  await page.getByTestId('media-cookies').selectOption('firefox')
  await page.getByTestId('media-filename').fill("$(whoami)'; rm -rf / & liburan bali")
  for (const os of ['windows', 'unix', 'android']) {
    await page.getByTestId(`media-os-${os}`).click()
    await expect(command).toContainText('--embed-thumbnail')
    await expect(command).toContainText("--sub-langs 'id,en'")
    await expect(command).toHaveText(/ -o '[\w-]+\.%\(ext\)s' /)
    expect((await command.textContent())?.includes('--cookies-from-browser firefox'), os).toBe(os !== 'android')
  }
})
