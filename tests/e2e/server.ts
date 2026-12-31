// Serves `dist` the way Vercel does: the same headers from vercel.json, one HTML file per route, a real 404.
import { createReadStream, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, sep } from 'node:path'

interface HeaderRule {
  source: string
  headers: { key: string; value: string }[]
}

interface RedirectRule {
  source: string
  destination: string
  statusCode: number
}

const TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
}

const root = join(import.meta.dirname, '../../dist')
const config = JSON.parse(readFileSync(join(root, '../vercel.json'), 'utf8')) as {
  headers: HeaderRule[]
  redirects: RedirectRule[]
}
const rules = config.headers.map((rule) => ({ ...rule, pattern: new RegExp(`^${rule.source}$`) }))

function findFile(path: string): string | undefined {
  return [join(root, path), join(root, path, 'index.html')].find(
    (file) => file.startsWith(root + sep) && statSync(file, { throwIfNoEntry: false })?.isFile(),
  )
}

function decodePath(url: string): string {
  try {
    return decodeURIComponent(new URL(url, 'http://localhost').pathname)
  } catch {
    return '/404'
  }
}

const server = createServer((request, response) => {
  const path = decodePath(request.url ?? '/')
  const redirect = config.redirects.find((rule) => rule.source === path)
  if (redirect) {
    request.resume()
    response.writeHead(redirect.statusCode, { Location: redirect.destination }).end()
    return
  }
  const found = findFile(path)
  const file = found ?? join(root, '404.html')
  response.statusCode = found ? 200 : 404
  response.setHeader('Cache-Control', 'public, max-age=0, must-revalidate')
  response.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream')
  for (const rule of rules) {
    if (rule.pattern.test(path)) for (const { key, value } of rule.headers) response.setHeader(key, value)
  }
  createReadStream(file).pipe(response)
})

const port = Number(process.env.PORT)
server.listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`))
