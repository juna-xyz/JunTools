// Someone who visited before a release must get the new version with one tap, without losing the page.
// Run `… chromium before` ahead of the release and `… chromium after` once it is live; the browser profile stays
// on disk in between. Also with webkit.
import { join } from 'node:path'
import { chromium, webkit } from '@playwright/test'
import { SITE_URL } from '../../src/core/site.ts'

const [engine, when] = process.argv.slice(2)
const site = process.env.E2E_URL ?? SITE_URL
const profile = join(import.meta.dirname, '../../node_modules/.cache', `visitor-${engine}`)
const isWebkit = engine === 'webkit'
const context = await (isWebkit ? webkit : chromium).launchPersistentContext(profile, {
  viewport: { width: 390, height: 844 },
  locale: 'id-ID',
  executablePath: isWebkit ? process.env.E2E_WEBKIT : undefined,
})
const page = context.pages()[0] ?? (await context.newPage())
const errors: string[] = []
page.on('pageerror', (error) => errors.push(error.message))
page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
const version = async () => /v\d+\.\d+\.\d+/.exec(await page.locator('footer').innerText())?.[0]

await page.goto(site)
if (when === 'before') {
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  // The first visit downloads the whole app for use without a connection
  await page.waitForTimeout(4000)
  console.log(engine, 'left on', await version(), errors)
} else {
  const old = await version()
  await page.getByText(/Versi baru JunTools/).waitFor({ timeout: 60_000 })
  await page.getByRole('button', { name: /Muat ulang|Perbarui/i }).first().click()
  await page.waitForFunction((before) => {
    const now = /v\d+\.\d+\.\d+/.exec(document.querySelector('footer')?.innerText ?? '')?.[0]
    return now && now !== before
  }, old, { timeout: 60_000 })
  console.log(errors.length > 0 ? 'FAIL' : 'PASS', engine, `${old} -> ${await version()}`, errors)
  if (errors.length > 0) process.exitCode = 1
}
await context.close()
