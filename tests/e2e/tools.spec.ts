import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { getActiveTools } from '../../src/core/registry'
import { expect, test } from './fixtures'

const tools = getActiveTools()
const heading = (page: Page) => page.locator('main h1')

async function expectWorkingPage(page: Page, title: string): Promise<void> {
  await expect(heading(page)).toHaveText(title)
  // Without isolation there are no threads for FFmpeg and ONNX
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'sideways scrolling').toBeLessThanOrEqual(0)
}

for (const tool of tools) {
  test(`${tool.route} opens from its address, without a connection and from the catalogue`, async ({ context, page }) => {
    await page.goto(tool.route)
    await heading(page).waitFor()
    const title = await heading(page).innerText()
    await expect(page).toHaveTitle(new RegExp(RegExp.escape(tool.name)))
    await expectWorkingPage(page, title)

    // From the second visit on, the service worker has everything it takes to open the tool
    await page.evaluate(() => navigator.serviceWorker.ready)
    await context.setOffline(true)
    await page.goto(tool.route)
    await expectWorkingPage(page, title)
    await context.setOffline(false)

    await page.goto('/')
    await page.locator(`main a[href="${tool.route}"]`).first().click()
    await page.waitForURL(`**${tool.route}`)
    await expectWorkingPage(page, title)
  })
}

test('every address has its own page, title and security headers', async ({ request }) => {
  const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[]
  }
  const everywhere = config.headers.find((rule) => rule.source === '/(.*)')?.headers ?? []
  expect(everywhere.map((header) => header.key)).toEqual(
    expect.arrayContaining(['Cross-Origin-Opener-Policy', 'Cross-Origin-Embedder-Policy', 'Content-Security-Policy']),
  )

  const titles = new Set<string>()
  const routes = ['/', ...tools.map((tool) => tool.route)]
  for (const route of routes) {
    const response = await request.get(route)
    expect(response.status(), route).toBe(200)
    for (const { key, value } of everywhere) expect(response.headers()[key.toLowerCase()], `${route} ${key}`).toBe(value)
    titles.add(/<title>([^<]+)<\/title>/.exec(await response.text())?.[1] ?? '')
  }
  expect(titles.size).toBe(routes.length)
  expect((await request.get('/tidak-ada')).status()).toBe(404)
})
