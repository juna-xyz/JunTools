import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const ISOLATION_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
} as const

export default defineConfig({
  base: '/',
  server: {
    headers: ISOLATION_HEADERS,
  },
  preview: {
    headers: ISOLATION_HEADERS,
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script',
      manifest: {
        id: '/',
        name: 'JunTools — JunFiles, JunPicts, JunSR & JunNet',
        short_name: 'JunTools',
        description:
          'Ekosistem utilitas web privacy-first untuk PDF, arsip ZIP, konversi & kompresi media, Super Resolution 3-level (JunSR), serta diagnostik jaringan JunNet.',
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
        // Precache only lightweight app shell, CSS, icons, and core JS — NEVER giant WASM/heavy engines
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        globIgnores: [
          '**/*.wasm',
          '**/heic-to-*.js',
          '**/ffmpeg-core-*.js',
          '**/ffmpeg-core.worker-*.js',
          '**/pdf.worker.min-*.mjs',
        ],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            // Self-hosted heavy lazy engines (FFmpeg ST/MT WASM, HEIC decoder, PDF.js worker)
            urlPattern: ({ url }) =>
              /\.(?:wasm|mjs)$/i.test(url.pathname) ||
              /\/assets\/(?:heic-to|ffmpeg-core(?:\.worker)?)-.+\.js$/i.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'juntools-heavy-engines-v2',
              expiration: {
                maxEntries: 16,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [200],
              },
            },
          },
          {
            // Google Fonts stylesheets (strict CORS 200 only so COEP: require-corp is respected)
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'juntools-google-fonts-css-v2',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [200],
              },
            },
          },
          {
            // Google Fonts webfont binaries (strict CORS 200 only)
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'juntools-google-fonts-bin-v2',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365,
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
    assetsInlineLimit(filePath) {
      if (filePath.includes('ffmpeg-core')) {
        return false
      }
      return undefined
    },
  },
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util', '@ffmpeg/core', '@ffmpeg/core-mt'],
  },
  worker: {
    format: 'es',
  },
})
