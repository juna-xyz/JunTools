import { expect, test as base } from '@playwright/test'

/**
 * Chromium has not implemented every feature that the Permissions-Policy header switches off, and it
 * warns when a page looks for a graphics processor on a computer without one. WebKit calls the main
 * script unused when a page chunk asks for it again.
 */
const HARMLESS = /Unrecognized feature: '|Permissions-Policy|No available adapters|\/assets\/index-[\w-]+\.js was preloaded using link preload but not used/

interface Fixtures {
  /** Problems the page reported so far. Every test ends by checking that there are none. */
  problems: string[]
}

export const test = base.extend<Fixtures>({
  problems: [
    async ({ context, page, baseURL }, use) => {
      const problems: string[] = []
      page.on('pageerror', (error) => problems.push(`uncaught: ${error.message}`))
      page.on('console', (message) => {
        if (['error', 'warning'].includes(message.type()) && !HARMLESS.test(message.text())) {
          problems.push(`${message.type()}: ${message.text()}`)
        }
      })
      page.on('requestfailed', (request) => {
        // A player that gets a new source stops loading the old one, which is a `blob:` in memory
        if (!request.url().startsWith('blob:')) problems.push(`failed: ${request.url()} ${request.failure()?.errorText}`)
      })
      page.on('response', (response) => {
        if (response.status() >= 400) problems.push(`${response.status()}: ${response.url()}`)
      })
      // The promise of the app: nothing leaves the device
      const origin = new URL(baseURL ?? '').origin
      context.on('request', (request) => {
        const url = new URL(request.url())
        if (/^(https?|wss?):$/.test(url.protocol) && url.origin !== origin) problems.push(`third party: ${request.url()}`)
        // Android's Share menu posts files to this address; share-target.spec.ts checks that they stay here
        const isShare = request.method() === 'POST' && url.origin === origin && url.pathname === '/share-target'
        if (request.method() !== 'GET' && !isShare) problems.push(`${request.method()}: ${request.url()}`)
      })
      await context.addInitScript(() => {
        // An empty page has no storage
        if (location.origin !== 'null') localStorage.setItem('juntools.autoTimestamp', 'false')
      })

      await use(problems)
      expect(problems, 'problems reported by the page').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
