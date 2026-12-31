import { getActiveTools } from '../../src/core/registry'
import { SITE_URL } from '../../src/core/site'
import { TOOL_GUIDES } from '../../src/core/tool-guides'
import { expect, test } from './fixtures'

const tools = getActiveTools()

test('every page carries its guide and its own picture before any script runs', async ({ request }) => {
  for (const tool of tools) {
    const html = (await (await request.get(tool.route)).text()).replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&amp;', '&')
    const { steps, questions } = TOOL_GUIDES[tool.id].id
    for (const text of [...steps, ...questions.flatMap(({ q, a }) => [q, a])]) expect(html, tool.route).toContain(text)
    expect(html).toContain(`<meta property="og:image" content="${SITE_URL}/og/${tool.id}.png" />`)
    expect(html).not.toContain('%SITE_URL%')
    const picture = await request.get(`/og/${tool.id}.png`)
    expect(picture.status(), tool.id).toBe(200)
    expect(picture.headers()['content-type']).toBe('image/png')
    // Other sites may show it
    expect(picture.headers()['cross-origin-resource-policy']).toBe('cross-origin')
  }
  expect(await (await request.get('/robots.txt')).text()).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`)
  // The service worker answers every route with this page, so it must not talk about one tool
  expect(await (await request.get('/')).text()).toContain('<div id="root"></div>')
})

test('the static guide never flashes by, and the app shows its own below the tool', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(/\/assets\/index-[\w-]+\.js$/, async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/compress-pdf', { waitUntil: 'commit' })
  await expect(page.locator('.static-guide')).toHaveCount(1)
  // Not waitForFunction: it waits for a frame, and WebKit may draw none while the script is held back
  await expect.poll(() => page.evaluate(() => document.styleSheets.length)).toBeGreaterThan(0)
  await expect(page.locator('.static-guide')).toBeHidden()
  release()

  const guide = page.getByTestId('tool-guide')
  await expect(guide.getByRole('listitem').first()).toContainText(TOOL_GUIDES['compress-pdf'].id.steps[0])
  await expect(page.locator('.static-guide')).toHaveCount(0)
  await page.getByRole('button', { name: /EN/ }).first().click()
  await expect(guide.getByRole('listitem').first()).toContainText(TOOL_GUIDES['compress-pdf'].en.steps[0])
})

test('a guide that cannot be loaded does not take the tool with it', async ({ page, problems }) => {
  await page.route(/\/assets\/ToolGuide-[\w-]+\.js$/, (route) => route.abort())
  await page.goto('/compress-pdf')
  await expect(page.locator('#compress-pdf-dropzone')).toBeVisible()
  await expect(page.getByTestId('tool-guide')).toHaveCount(0)
  // The failed download itself is the point of this test
  problems.length = 0
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the page explains the tool', async ({ page }) => {
    await page.goto('/sign-pdf')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tanda Tangan PDF')
    await expect(page.getByText(TOOL_GUIDES['sign-pdf'].id.steps[0])).toBeVisible()
  })
})
