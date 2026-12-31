import { existsSync, readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, runnerImport, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { SITE_URL } from './src/core/site.ts'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}

const ISOLATION_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
} as const

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Replaces exactly one match: a renamed tag must fail the build, not ship wrong metadata. */
function replaceOnce(html: string, pattern: RegExp, replacement: string): string {
  const matches = html.match(new RegExp(pattern.source, 'g'))?.length ?? 0
  if (matches !== 1) throw new Error(`index.html: ${matches} matches for ${pattern}, expected 1`)
  return html.replace(pattern, () => replacement)
}

interface HeaderRule {
  source: string
  headers: { key: string; value: string }[]
}

/**
 * Repeats the CSP of vercel.json as a meta tag, so the policy also applies on a host that does not
 * send the header. vercel.json is the only place where the policy is written down.
 */
function cspMetaPlugin(): Plugin {
  return {
    name: 'juntools-csp-meta',
    apply: 'build',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const config = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as {
          headers: HeaderRule[]
        }
        const policy = config.headers
          .find((rule) => rule.source === '/(.*)')
          ?.headers.find((header) => header.key === 'Content-Security-Policy')?.value
        if (!policy) throw new Error('vercel.json: Content-Security-Policy for /(.*) is missing')
        // Browsers reject frame-ancestors inside a meta tag
        const content = policy.replace(/\s*frame-ancestors [^;]*;?/, '')
        const charset = '<meta charset="UTF-8" />'
        return replaceOnce(
          html,
          /<meta charset="UTF-8" \/>/,
          `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${content}" />`,
        )
      },
    },
  }
}

/** index.html is no module, so it cannot import the address of the site. */
function siteAddressPlugin(): Plugin {
  return {
    name: 'juntools-site-address',
    transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('%SITE_URL%', SITE_URL) },
  }
}

/** Defined in `public/sw-migrate.js`, which the generated service worker imports. */
interface OldTabWorker {
  serveOldScript: (request: Request) => Promise<Response>
}

/** The parts of `src/core/registry.ts` that the static pages need. */
interface RegistryModule {
  getActiveTools: () => readonly { id: string; route: string; name: string; tagline: string; suite: string }[]
  getSuiteById: (id: string) => { name: string }
}

/** The parts of `src/core/tool-guides.ts` that the static pages need. */
interface GuidesModule {
  TOOL_GUIDES: Record<string, { id: { steps: readonly string[]; questions: readonly { q: string; a: string }[] } }>
}

/**
 * What a tool does and how to use it, for readers that do not run JavaScript. The app replaces it as soon as
 * it starts; until then it stays hidden (`.static-guide` in src/index.css), so nothing flashes by.
 */
function staticGuide(tool: { name: string; tagline: string }, guide: GuidesModule['TOOL_GUIDES'][string]['id']): string {
  const text = escapeHtml
  return [
    '<article class="static-guide">',
    `<h1>${text(tool.name)}</h1>`,
    `<p>${text(tool.tagline)}</p>`,
    `<h2>Cara pakai ${text(tool.name)}</h2>`,
    `<ol>${guide.steps.map((step) => `<li>${text(step)}</li>`).join('')}</ol>`,
    '<h2>Pertanyaan umum</h2>',
    ...guide.questions.map(({ q, a }) => `<h3>${text(q)}</h3><p>${text(a)}</p>`),
    '<p><a href="/">Semua tool JunTools</a></p>',
    '</article>',
  ].join('')
}

function setMeta(html: string, attribute: 'name' | 'property', key: string, content: string): string {
  return replaceOnce(
    html,
    new RegExp(`<meta\\s+${attribute}="${key}"\\s+content="[^"]*"\\s*/?>`),
    `<meta ${attribute}="${key}" content="${escapeHtml(content)}" />`,
  )
}

/**
 * Writes one HTML file per tool route, each with its own title, description, canonical URL, picture and
 * guide, so search engines and link previews see the tool instead of the homepage. `404.html` is served by
 * Vercel with a real 404 status for every other path. The app itself is the same in all of them.
 * `index.html` has no guide: the service worker answers every route with it.
 */
function routePagesPlugin(): Plugin {
  return {
    name: 'juntools-route-pages',
    apply: 'build',
    generateBundle: {
      order: 'post',
      async handler(_options, bundle) {
        const shell = bundle['index.html']
        if (shell?.type !== 'asset') throw new Error('index.html is missing from the bundle')
        const html = shell.source.toString()
        const { module: registry } = await runnerImport<RegistryModule>('./src/core/registry.ts')
        const { module: guides } = await runnerImport<GuidesModule>('./src/core/tool-guides.ts')

        for (const tool of registry.getActiveTools()) {
          const title = `${tool.name} — ${registry.getSuiteById(tool.suite).name} | JunTools`
          const url = SITE_URL + tool.route
          const picture = `og/${tool.id}.png`
          if (!existsSync(new URL(`./public/${picture}`, import.meta.url))) throw new Error(`public/${picture} is missing: npm run og`)
          let page = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`)
          page = replaceOnce(page, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`)
          page = setMeta(page, 'name', 'description', tool.tagline)
          page = setMeta(page, 'property', 'og:title', title)
          page = setMeta(page, 'property', 'og:description', tool.tagline)
          page = setMeta(page, 'property', 'og:url', url)
          page = setMeta(page, 'property', 'og:image', `${SITE_URL}/${picture}`)
          page = setMeta(page, 'property', 'og:image:alt', `${tool.name}: ${tool.tagline}`)
          page = setMeta(page, 'name', 'twitter:image', `${SITE_URL}/${picture}`)
          page = setMeta(page, 'name', 'twitter:image:alt', `${tool.name}: ${tool.tagline}`)
          page = setMeta(page, 'name', 'twitter:title', title)
          page = setMeta(page, 'name', 'twitter:description', tool.tagline)
          page = replaceOnce(page, /<div id="root"><\/div>/, `<div id="root">${staticGuide(tool, guides.TOOL_GUIDES[tool.id].id)}</div>`)
          this.emitFile({ type: 'asset', fileName: `${tool.route.slice(1)}/index.html`, source: page })
        }

        const paths = ['/', ...registry.getActiveTools().map((tool) => tool.route)]
        const sitemap = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...paths.map((path) => `  <url><loc>${SITE_URL}${path}</loc></url>`),
          '</urlset>',
          '',
        ].join('\n')
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap })
        const robots = ['User-agent: *', 'Allow: /', 'Disallow: /models/', '', `Sitemap: ${SITE_URL}/sitemap.xml`, '']
        this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots.join('\n') })

        let notFound = replaceOnce(html, /<title>[^<]*<\/title>/, '<title>404 — JunTools</title>')
        notFound = replaceOnce(notFound, /<link rel="canonical" href="[^"]*" \/>/, '')
        notFound = setMeta(notFound, 'name', 'robots', 'noindex')
        this.emitFile({ type: 'asset', fileName: '404.html', source: notFound })
      },
    },
  }
}

export default defineConfig({
  base: '/',
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(version),
  },
  server: {
    headers: ISOLATION_HEADERS,
  },
  preview: {
    headers: ISOLATION_HEADERS,
  },
  plugins: [
    react(),
    tailwindcss(),
    cspMetaPlugin(),
    siteAddressPlugin(),
    routePagesPlugin(),
    VitePWA({
      // The app registers the worker itself and asks before switching versions (src/core/app-update.ts)
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: '/',
        name: 'JunTools — PDF, Foto, KTP & Video di Browser',
        short_name: 'JunTools',
        description:
          'Gratis & 100% di browser: kompres PDF, tanda tangan PDF, watermark KTP, pas foto & KTP siap cetak, gambar ke PDF, scan dokumen, kompres foto & video, plus super resolution.',
        lang: 'id',
        theme_color: '#0A0A0C',
        background_color: '#0A0A0C',
        display: 'standalone',
        orientation: 'any',
        scope: '/',
        start_url: '/',
        // Android only, once installed. Answered by public/share-target.js in the service worker.
        share_target: {
          action: '/share-target',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            files: [
              {
                name: 'files',
                accept: ['application/pdf', '.pdf', 'image/*', '.heic', '.heif', 'video/*', '.mkv', 'audio/*', '.opus'],
              },
            ],
          },
        },
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        importScripts: ['/sw-migrate.js', '/share-target.js'],
        // Precache only lightweight app shell, CSS, icons, and core JS — NEVER giant WASM/AI models.
        // Of the HTML files only the shell: it answers every route when offline.
        globPatterns: ['index.html', '**/*.{js,css,svg,png,ico,woff2}'],
        globIgnores: [
          '**/models/**',
          '**/ort.*.js',
          '**/heic-to-*.js',
          // pdf.js: useless without its worker, which is not precached either
          '**/pdf-????????.js',
          '**/ffmpeg-core-*.js',
          // Pictures for shared links are for crawlers only
          'og-image.png',
          'og/*',
          'sw-migrate.js',
          'share-target.js',
          // Letters that Indonesian and English do not use, and the handwriting faces of Tanda Tangan
          // PDF: cached on first use instead
          '**/*-latin-ext-*.woff2',
          '**/caveat-*.woff2',
          '**/dancing-script-*.woff2',
          '**/great-vibes-*.woff2',
        ],
        cleanupOutdatedCaches: true,
        // Controls the page from the first visit on. A later release still waits for the user.
        clientsClaim: true,
        skipWaiting: false,
        navigateFallback: 'index.html',
        // Real files (robots.txt, licences, …) must come from the server, not the app shell
        navigateFallbackDenylist: [/\/[^/?]+\.[^/?]+$/],
        runtimeCaching: [
          {
            // Self-hosted heavy lazy engines (FFmpeg ST/MT WASM, ONNX Runtime Web WASM/MJS, HEIC decoder, PDF.js)
            urlPattern: ({ url }) =>
              /\/assets\/.+\.(?:wasm|mjs)$/i.test(url.pathname) ||
              /\/assets\/(?:heic-to|ort(?:\.wasm)?\.bundle\.min|pdf|ffmpeg-core(?:\.worker)?)-[\w-]{8}\.js$/i.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'juntools-heavy-engines-v2',
              expiration: {
                maxEntries: 24,
                maxAgeSeconds: 60 * 60 * 24 * 30,
                purgeOnQuotaError: true,
              },
              cacheableResponse: {
                statuses: [200],
              },
            },
          },
          {
            // Self-hosted fonts outside the precache (hashed, immutable) once a page has used them
            urlPattern: /\/assets\/(?:caveat|dancing-script|great-vibes|.+-latin-ext)-.+\.woff2$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'juntools-fonts-v1',
              expiration: {
                maxEntries: 12,
                maxAgeSeconds: 60 * 60 * 24 * 365,
                purgeOnQuotaError: true,
              },
              cacheableResponse: {
                statuses: [200],
              },
            },
          },
          {
            // Scripts of an earlier release, wanted by a tab that is still open. Must stay the last route.
            urlPattern: /\/assets\/[^/]+\.js$/,
            handler: ({ request }) => (globalThis as unknown as OldTabWorker).serveOldScript(request),
          },
        ],
      },
    }),
  ],
  build: {
    // Copyright notices of every bundled npm package, linked from public/licenses/
    license: { fileName: 'licenses/npm-packages.md' },
    assetsInlineLimit(filePath) {
      if (filePath.includes('ffmpeg-core') || filePath.includes('ort-wasm')) {
        return false
      }
      return undefined
    },
  },
  optimizeDeps: {
    exclude: [
      '@ffmpeg/ffmpeg',
      '@ffmpeg/core',
      '@ffmpeg/core-mt',
      'onnxruntime-web',
    ],
  },
  worker: {
    format: 'es',
  },
})
