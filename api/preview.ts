import { authenticate } from './_lib/auth.js'
import { limited, tooMany } from './_lib/limit.js'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

const MAX_BYTES = 400_000
const MAX_HOPS = 4

const privateIp = (raw: string) => {
  const ip = raw.toLowerCase().replace(/^::ffff:/, '')
  return /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|198\.1[89]\.|2[2-5]\d\.|::1$|::$|f[cd]|fe[89ab])/.test(ip)
}

async function assertPublic(host: string) {
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true })
  if (addrs.some((a) => privateIp(a.address))) throw new Error('blocked')
}

const meta = (html: string, names: string[]) => {
  for (const name of names) {
    const re = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, 'i')
    const tag = html.match(re)?.[0]
    const content = tag?.match(/content=["']([^"']*)["']/i)?.[1]
    // &amp; goes last, so "&amp;quot;" stays the text &quot; instead of becoming a quote mark
    if (content) return content.replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim()
  }
  return ''
}

async function readCapped(res: Response) {
  const reader = res.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let size = 0
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    size += value.length
  }
  reader.cancel().catch(() => {})
  return new TextDecoder().decode(Buffer.concat(chunks))
}

export async function GET(request: Request) {
  // Only the signed-in app may call this, so it cannot be used as a general-purpose proxy.
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return new Response('Forbidden', { status: 403 })
  const who = await authenticate(request)
  if (who instanceof Response) return who
  if (limited('preview:' + who.uid, 200)) return tooMany()

  const target = new URL(request.url).searchParams.get('url') ?? ''
  let url: URL
  try {
    url = new URL(target)
    if (!/^https?:$/.test(url.protocol)) throw new Error('scheme')
  } catch {
    return Response.json({ error: 'bad url' }, { status: 400 })
  }

  try {
    let res: Response | undefined
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      await assertPublic(url.hostname)
      res = await fetch(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(6000),
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; TabiPreview/1.0)', accept: 'text/html' },
      })
      const next = res.headers.get('location')
      if (res.status >= 300 && res.status < 400 && next) {
        url = new URL(next, url)
        if (!/^https?:$/.test(url.protocol)) throw new Error('scheme')
        continue
      }
      break
    }
    // Google can answer from a consent page that holds the real address in its `continue` parameter
    if (/^consent\./i.test(url.hostname)) {
      const real = url.searchParams.get('continue')
      if (real) {
        try {
          url = new URL(real)
        } catch {
          // keep the consent address
        }
      }
    }
    if (!res || !res.ok) return Response.json({ error: 'unreachable' }, { status: 502 })
    const html = await readCapped(res)

    const title = meta(html, ['og:title', 'twitter:title']) || html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() || ''
    const image = meta(html, ['og:image', 'twitter:image'])
    return Response.json(
      {
        title,
        description: meta(html, ['og:description', 'description']),
        image: image ? new URL(image, url).toString() : '',
        url: url.toString(),
      },
      { headers: { 'cache-control': 'public, s-maxage=86400, stale-while-revalidate=604800' } },
    )
  } catch {
    return Response.json({ error: 'failed' }, { status: 502 })
  }
}
