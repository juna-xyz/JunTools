import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin, type ResolvedConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

function normalizeBasePath(raw?: string): string {
  if (!raw || raw.trim() === '' || raw.trim() === '/') {
    return '/'
  }
  const trimmed = raw.trim()
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`
}

/**
 * Injects the resolved Vite `base` path into `dist/404.html` after build
 * so GitHub Pages SPA deep-link redirects work both on custom domains (`/`)
 * and on project subpaths (e.g., `/JunTools/`).
 */
function spaFallbackBasePathPlugin(): Plugin {
  let resolvedConfig: ResolvedConfig | null = null

  return {
    name: 'juntools-spa-404-base-path',
    apply: 'build',
    configResolved(config) {
      resolvedConfig = config
    },
    async closeBundle() {
      if (!resolvedConfig) return
      const outDir = path.resolve(resolvedConfig.root, resolvedConfig.build.outDir)
      const fallbackPath = path.join(outDir, '404.html')
      try {
        const html = await readFile(fallbackPath, 'utf-8')
        const updated = html.replace('__JUNTOOLS_BASE_PATH__', resolvedConfig.base)
        await writeFile(fallbackPath, updated, 'utf-8')
      } catch {
        // 404.html not present; skip safely
      }
    },
  }
}

const resolvedBasePath = normalizeBasePath(process.env.VITE_BASE_PATH)

export default defineConfig({
  base: resolvedBasePath,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script',
      manifest: {
        id: resolvedBasePath,
        name: 'JunTools — JunFiles, JunPicts & JunNet',
        short_name: 'JunTools',
        description:
          'Ekosistem utilitas web privacy-first untuk PDF, arsip ZIP, gambar, video, serta diagnostik jaringan JunNet (speedtest, DoH, network optimizer, CIDR).',
        lang: 'id',
        theme_color: '#0A0A0C',
        background_color: '#0A0A0C',
        display: 'standalone',
        orientation: 'any',
        scope: resolvedBasePath,
        start_url: resolvedBasePath,
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        // Precache only lightweight app shell, CSS, icons, and core JS — NEVER giant WASM/heavy engines
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        globIgnores: [
          '**/404.html',
          '**/*.wasm',
          '**/heic-to-*.js',
          '**/ffmpeg-core-*.js',
          '**/pdf.worker.min-*.mjs',
        ],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/\/404\.html$/],
        runtimeCaching: [
          {
            // Self-hosted heavy lazy engines (FFmpeg WASM ~32 MB, HEIC decoder, PDF.js worker)
            urlPattern: ({ url }) =>
              /\.(?:wasm|mjs)$/i.test(url.pathname) ||
              /\/assets\/(?:heic-to|ffmpeg-core)-.+\.js$/i.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'juntools-heavy-engines',
              expiration: {
                maxEntries: 12,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            // Optional pinned CDN WASM assets if ever fetched
            urlPattern: /^https:\/\/(?:unpkg\.com|cdn\.jsdelivr\.net)\/.+/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'juntools-cdn-runtime',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            // Google Fonts stylesheets
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'juntools-google-fonts-css',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            // Google Fonts webfont binaries
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'juntools-google-fonts-bin',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
    spaFallbackBasePathPlugin(),
  ],
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util', '@ffmpeg/core'],
  },
  worker: {
    format: 'es',
  },
})
