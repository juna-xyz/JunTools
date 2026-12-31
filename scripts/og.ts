// Draws the picture that chat apps and social media show for a link to a tool: public/og/<tool id>.png.
// Run `npm run og` after adding a tool or changing its name or tagline, and look at the result.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { runnerImport } from 'vite'
import { SITE_HOST } from '../src/core/site.ts'

const { module: registry } = await runnerImport<typeof import('../src/core/registry')>('./src/core/registry.ts')
const { module: icons } = await runnerImport<typeof import('../src/components/ui/ToolIcon')>('./src/components/ui/ToolIcon.tsx')

const dataUrl = async (path: string, type: string) => `data:${type};base64,${(await readFile(path)).toString('base64')}`
const inter = await dataUrl('src/assets/fonts/inter-latin.woff2', 'font/woff2')
const mono = await dataUrl('src/assets/fonts/jetbrains-mono-latin.woff2', 'font/woff2')
const logo = await dataUrl('public/favicon.svg', 'image/svg+xml')
const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')

const style = `
  @font-face { font-family: Inter; font-weight: 100 900; src: url(${inter}) }
  @font-face { font-family: Mono; font-weight: 400 800; src: url(${mono}) }
  * { box-sizing: border-box; margin: 0 }
  body { width: 1200px; height: 630px; padding: 68px 72px 60px; display: flex; flex-direction: column;
    background: #0A0A0C; color: #F4F4F5; font-family: Inter; -webkit-font-smoothing: antialiased }
  .brand { display: flex; align-items: center; gap: 16px; font-size: 30px; font-weight: 600; letter-spacing: -.01em }
  .brand img { width: 42px }
  .tool { margin: auto 0; display: grid; gap: 26px }
  .tool svg { width: 76px; height: 76px; padding: 17px; border: 1px solid #FFFFFF24; border-radius: 14px; background: #17191F; color: #38BDF8 }
  h1 { font-size: 78px; font-weight: 650; line-height: 1.06; letter-spacing: -.035em; text-wrap: balance }
  .tagline { max-width: 980px; font-size: 30px; line-height: 1.42; color: #A1A1AA; text-wrap: pretty }
  .foot { display: flex; justify-content: space-between; font: 22px Mono; color: #A1A1AA }
`

await mkdir('public/og', { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
for (const tool of registry.getActiveTools()) {
  const icon = renderToStaticMarkup(createElement(icons.ToolIcon, { id: tool.icon }))
  await page.setContent(`<style>${style}</style>
    <div class="brand"><img src="${logo}">JunTools</div>
    <div class="tool">${icon}<h1>${escape(tool.name)}</h1><p class="tagline">${escape(tool.tagline)}</p></div>
    <div class="foot"><span>${escape(registry.getSuiteById(tool.suite).name)} · gratis, tanpa login</span><span>${SITE_HOST}</span></div>`)
  await page.evaluate(() => document.fonts.ready)
  const overflow = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
  if (overflow > 0) throw new Error(`${tool.id}: the text is ${overflow}px too tall`)
  await writeFile(`public/og/${tool.id}.png`, await page.screenshot())
  console.log(`public/og/${tool.id}.png`)
}
await browser.close()
