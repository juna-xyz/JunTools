import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin, type ResolvedConfig } from 'vite'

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

export default defineConfig({
  base: normalizeBasePath(process.env.VITE_BASE_PATH),
  plugins: [react(), tailwindcss(), spaFallbackBasePathPlugin()],
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util', '@ffmpeg/core'],
  },
  worker: {
    format: 'es',
  },
})
