import { expect, test } from './fixtures'

test.skip(({ isMobile }) => isMobile, 'the same code as on a wide screen')

for (const { route, button } of [
  { route: '/sr-video', button: '#sr-video-start-btn' },
  { route: '/video-compressor', button: '#video-compress-btn' },
]) {
  test(`${route}: the result takes the place of the progress bar, so its buttons do not jump away`, async ({ page }) => {
    await page.addInitScript(() => {
      const seen = { progress: false, both: false }
      Object.assign(window, { seen })
      const look = () => {
        const progress = document.querySelector('main [role=progressbar]') !== null
        seen.progress ||= progress
        seen.both ||= progress && document.querySelector('[data-testid=continue-with]') !== null
        requestAnimationFrame(look)
      }
      requestAnimationFrame(look)
    })
    await page.goto(route)
    await page.locator('input[type=file]').first().setInputFiles('tests/fixtures/konser.mp4')
    await expect(page.locator(button)).toBeEnabled({ timeout: 30_000 })
    await page.locator(button).click()
    await expect(page.getByTestId('continue-with')).toBeVisible({ timeout: 45_000 })
    await expect(page.locator(button)).toBeEnabled()
    expect(await page.evaluate(() => (window as unknown as { seen: object }).seen)).toEqual({ progress: true, both: false })
  })
}

test('/sr-video: the start button stays in its place while the video is being read', async ({ page }) => {
  await page.addInitScript(() => {
    const places = new Set<number>()
    Object.assign(window, { places })
    const look = () => {
      const button = document.getElementById('sr-video-start-btn')
      if (button) places.add(Math.round(button.getBoundingClientRect().top + scrollY))
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  await page.goto('/sr-video')
  await page.locator('input[type=file]').first().setInputFiles('tests/fixtures/konser.mp4')
  await expect(page.getByTestId('sr-video-dimension-estimate')).toContainText('320×180 → 480×270')
  expect(await page.evaluate(() => [...(window as unknown as { places: Set<number> }).places])).toHaveLength(1)
})
