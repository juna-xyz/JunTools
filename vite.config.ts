import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const ISOLATION_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
} as const

const ORT_DIST_FILES = [
  'ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.jsep.wasm',
] as const

function ortWasmAssetsPlugin(): Plugin {
  const ortDistDir = resolve(process.cwd(), 'node_modules/onnxruntime-web/dist')
  const allowed = new Set<string>(ORT_DIST_FILES)

  const createOrtMiddleware = () => {
    return (
      req: { url?: string },
      res: {
        statusCode: number
        setHeader: (name: string, value: string) => void
        end: (data?: Buffer | string) => void
      },
      next: () => void,
    ) => {
      const urlPath = req.url?.split('?')[0] ?? ''
      if (!urlPath.startsWith('/ort/')) {
        next()
        return
      }
      const fileName = urlPath.slice('/ort/'.length)
      if (!allowed.has(fileName)) {
        next()
        return
      }
      const absPath = resolve(ortDistDir, fileName)
      if (!existsSync(absPath)) {
        res.statusCode = 404
        res.end('Not Found')
        return
      }
      res.setHeader(
        'Content-Type',
        fileName.endsWith('.wasm') ? 'application/wasm' : 'text/javascript; charset=utf-8',
      )
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
      res.setHeader('Cross-Origin-Opener-Policy', ISOLATION_HEADERS['Cross-Origin-Opener-Policy'])
      res.setHeader('Cross-Origin-Embedder-Policy', ISOLATION_HEADERS['Cross-Origin-Embedder-Policy'])
      res.setHeader('Cross-Origin-Resource-Policy', ISOLATION_HEADERS['Cross-Origin-Resource-Policy'])
      res.end(readFileSync(absPath))
    }
  }

  return {
    name: 'juntools-ort-wasm-assets',
    configureServer(server) {
      server.middlewares.use(createOrtMiddleware())
    },
    configurePreviewServer(server) {
      server.middlewares.use(createOrtMiddleware())
    },
    writeBundle(options) {
      const outDir = options.dir ? resolve(options.dir, 'ort') : resolve(process.cwd(), 'dist/ort')
      mkdirSync(outDir, { recursive: true })
      for (const fileName of ORT_DIST_FILES) {
        const src = resolve(ortDistDir, fileName)
        if (existsSync(src)) {
          copyFileSync(src, resolve(outDir, fileName))
        }
      }
    },
  }
}

export default defineConfig({
  base: '/',
  server: {
    headers: ISOLATION_HEADERS,
  },
  preview: {
    headers: ISOLATION_HEADERS,
  },
  plugins: [
    ortWasmAssetsPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script',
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
        // Precache only lightweight app shell, CSS, icons, and core JS — NEVER giant WASM/AI models
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        globIgnores: [
          '**/*.wasm',
          '**/*.onnx',
          '**/models/**',
          '**/ort/**',
          '**/ort-wasm-*',
          '**/ort.bundle*.js',
          '**/heic-to-*.js',
          '**/ffmpeg-core-*.js',
          '**/ffmpeg-core.worker-*.js',
          '**/pdf.worker.min-*.mjs',
          // Social-preview image is for link crawlers only
          'og-image.png',
        ],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/(models|ort)\//],
        runtimeCaching: [
          {
            // Self-hosted heavy lazy engines (FFmpeg ST/MT WASM, ONNX Runtime Web WASM/MJS, HEIC decoder, PDF.js worker)
            urlPattern: ({ url }) =>
              !url.pathname.startsWith('/models/') &&
              (/\.(?:wasm|mjs)$/i.test(url.pathname) ||
                url.pathname.startsWith('/ort/') ||
                /\/assets\/(?:heic-to|ort\.bundle\.min|ffmpeg-core(?:\.worker)?)-.+\.js$/i.test(url.pathname)),
            handler: 'CacheFirst',
            options: {
              cacheName: 'juntools-heavy-engines-v2',
              expiration: {
                maxEntries: 24,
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
      if (filePath.includes('ffmpeg-core') || filePath.includes('ort-wasm')) {
        return false
      }
      return undefined
    },
  },
  optimizeDeps: {
    exclude: [
      '@ffmpeg/ffmpeg',
      '@ffmpeg/util',
      '@ffmpeg/core',
      '@ffmpeg/core-mt',
      'onnxruntime-web',
    ],
  },
  worker: {
    format: 'es',
  },
})
