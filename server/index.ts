// The Docker server: serves the built app and the same /api handlers Vercel runs, with the same headers.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { extname, join, normalize, sep } from 'node:path'
import { Readable } from 'node:stream'
import vercel from '../vercel.json' with { type: 'json' }
import * as ai from '../api/ai.ts'
import * as authEmail from '../api/auth-email.ts'
import * as config from '../api/config.ts'
import * as discover from '../api/discover.ts'
import * as env from '../api/env.ts'
import * as flight from '../api/flight.ts'
import * as photos from '../api/photos.ts'
import * as preview from '../api/preview.ts'
import * as backup from '../api/cron/backup.ts'

type Handler = (request: Request) => Response | Promise<Response>
type Module = Partial<Record<'GET' | 'POST' | 'PUT' | 'DELETE', Handler>>

const routes: Record<string, Module> = {
  '/api/ai': ai,
  '/api/auth-email': authEmail,
  '/api/config': config,
  '/api/discover': discover,
  '/api/env': env,
  '/env.js': env,
  '/api/flight': flight,
  '/api/photos': photos,
  '/api/preview': preview,
  '/api/cron/backup': backup,
}

const root = join(process.cwd(), 'dist')
const port = Number(process.env.PORT ?? 3000)

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
}
const compressible = new Set(['.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg', '.txt', '.xml'])

// vercel.json sources look like "/(.*)" or "/assets/(.*)"; later rules win, as on Vercel.
const headerRules = vercel.headers.map((h) => ({ test: new RegExp(`^${h.source.replace(/\(\.\*\)/g, '.*')}$`), headers: h.headers }))
function headersFor(path: string) {
  const out: Record<string, string> = {}
  for (const rule of headerRules) if (rule.test.test(path)) for (const h of rule.headers) out[h.key] = h.value
  return out
}

const cache = new Map<string, { body: Buffer; gz?: Buffer }>()
async function file(path: string) {
  const hit = cache.get(path)
  if (hit) return hit
  const body = await readFile(path)
  const entry = { body, gz: compressible.has(extname(path)) && body.length > 1024 ? gzipSync(body) : undefined }
  if (body.length < 5_000_000) cache.set(path, entry)
  return entry
}

async function serveStatic(req: IncomingMessage, res: ServerResponse, pathname: string) {
  let path = normalize(join(root, decodeURIComponent(pathname)))
  if (path !== root && !path.startsWith(root + sep)) return send(res, 400, 'Bad request')
  const info = await stat(path).catch(() => null)
  let route = pathname
  if (!info?.isFile()) {
    // anything that looks like a file and is missing is a real 404; everything else is a page of the app
    if (extname(pathname)) return send(res, 404, 'Not found', headersFor(pathname))
    path = join(root, 'index.html')
    route = '/index.html'
  }
  const { body, gz } = await file(path)
  const useGz = gz && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))
  res.writeHead(200, {
    ...headersFor(pathname),
    ...(route !== pathname ? headersFor(route) : {}),
    'content-type': types[extname(path)] ?? 'application/octet-stream',
    'content-length': String(useGz ? gz.length : body.length),
    ...(useGz ? { 'content-encoding': 'gzip', vary: 'accept-encoding' } : {}),
  })
  res.end(req.method === 'HEAD' ? undefined : useGz ? gz : body)
}

function send(res: ServerResponse, status: number, text: string, headers: Record<string, string> = {}) {
  res.writeHead(status, { ...headers, 'content-type': 'text/plain; charset=utf-8' })
  res.end(text)
}

async function toRequest(req: IncomingMessage, url: URL): Promise<Request> {
  const headers = new Headers()
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v)
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
  const chunks: Buffer[] = []
  if (hasBody) for await (const c of req) chunks.push(c as Buffer)
  return new Request(url, { method: req.method, headers, body: hasBody ? Buffer.concat(chunks) : undefined })
}

async function runApi(req: IncomingMessage, res: ServerResponse, url: URL, mod: Module) {
  const handler = mod[(req.method ?? 'GET') as keyof Module] ?? (req.method === 'HEAD' ? mod.GET : undefined)
  if (!handler) return send(res, 405, 'Method not allowed')
  const response = await handler(await toRequest(req, url))
  const headers: Record<string, string> = { ...headersFor(url.pathname) }
  response.headers.forEach((v, k) => (headers[k] = v))
  res.writeHead(response.status, headers)
  if (!response.body || req.method === 'HEAD') return res.end()
  Readable.fromWeb(response.body as import('node:stream/web').ReadableStream).pipe(res)
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
  if (process.env.TRUST_PROXY !== 'false' && req.headers['x-forwarded-proto'] === 'https') url.protocol = 'https:'
  try {
    if (url.pathname === '/healthz') return send(res, 200, 'ok')
    const mod = routes[url.pathname]
    if (mod) return await runApi(req, res, url, mod)
    if (url.pathname.startsWith('/api/')) return send(res, 404, 'Not found')
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed')
    await serveStatic(req, res, url.pathname)
  } catch (e) {
    console.error(e)
    if (!res.headersSent) send(res, 500, 'Something went wrong')
    else res.end()
  }
})

server.listen(port, () => console.log(`Tabi is running on http://localhost:${port}`))

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)))
