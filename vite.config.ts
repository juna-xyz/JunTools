import { createReadStream, readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, runnerImport, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const SITE_URL = 'https://juntools.vercel.app'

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

/**
 * `vite dev` adds an `import` statement to every script with a dynamic `import()`. FFmpeg's pthread
 * worker is a classic worker and cannot run that, so video jobs never finished in development.
 * This serves that one file untouched, as the production build does.
 */
function rawFfmpegWorkerPlugin(): Plugin {
  const workerFile = '@ffmpeg/core-mt/dist/esm/ffmpeg-core.worker.js'
  return {
    name: 'juntools-raw-ffmpeg-worker',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const [path, query = ''] = (req.url ?? '').split('?')
        // With ?url the request is for the module that exports the address, not for the file itself
        if (!path.endsWith(workerFile) || new URLSearchParams(query).has('url')) return next()
        res.writeHead(200, { ...ISOLATION_HEADERS, 'Content-Type': 'text/javascript' })
        createReadStream(new URL(`./node_modules/${workerFile}`, import.meta.url)).pipe(res)
      })
    },
  }
}

/** The parts of `src/core/registry.ts` that the static pages need. */
interface RegistryModule {
  getActiveTools: () => readonly { route: string; name: string; tagline: string; suite: string }[]
  getSuiteById: (id: string) => { name: string }
}

function setMeta(html: string, attribute: 'name' | 'property', key: string, content: string): string {
  return replaceOnce(
    html,
    new RegExp(`<meta\\s+${attribute}="${key}"\\s+content="[^"]*"\\s*/?>`),
    `<meta ${attribute}="${key}" content="${escapeHtml(content)}" />`,
  )
}

/**
 * Writes one HTML file per tool route, each with its own title, description and canonical URL, so
 * search engines and link previews see the tool instead of the homepage. `404.html` is served by
 * Vercel with a real 404 status for every other path. The app itself is the same in all of them.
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

        for (const tool of registry.getActiveTools()) {
          const title = `${tool.name} — ${registry.getSuiteById(tool.suite).name} | JunTools`
          const url = SITE_URL + tool.route
          let page = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`)
          page = replaceOnce(page, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`)
          page = setMeta(page, 'name', 'description', tool.tagline)
          page = setMeta(page, 'property', 'og:title', title)
          page = setMeta(page, 'property', 'og:description', tool.tagline)
          page = setMeta(page, 'property', 'og:url', url)
          page = setMeta(page, 'name', 'twitter:title', title)
          page = setMeta(page, 'name', 'twitter:description', tool.tagline)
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
    rawFfmpegWorkerPlugin(),
    cspMetaPlugin(),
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
        importScripts: ['/sw-migrate.js'],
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
          '**/ffmpeg-core.worker-*.js',
          // Social-preview image is for link crawlers only
          'og-image.png',
          'sw-migrate.js',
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
