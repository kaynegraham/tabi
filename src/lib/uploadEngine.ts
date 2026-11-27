// Sends one file to the bucket. Knows nothing about the page or Firebase, so it can be tested on its own.
//
// Small files go up in one signed PUT. Big ones are cut into 16 MB parts that upload a few at a time; each part
// retries by itself, so a dropped connection costs one part, not the file. R2 remembers finished parts, so after a
// reload only the missing ones are sent. When every byte has arrived the server checks the stored size matches.

export interface StartAnswer {
  done?: boolean
  mode?: 'single' | 'multipart'
  key: string
  url?: string
  uploadId?: string
  partSize?: number
  count?: number
  // the Content-Type the link was signed for, which the PUT must repeat exactly
  type?: string
  previewUrl?: string
}

export interface Api {
  start(args: { photoId: string; name: string; size: number; type: string; preview: boolean; uploadId?: string }): Promise<StartAnswer & { done?: boolean | { n: number; etag: string; size: number }[] }>
  sign(args: { photoId: string; name: string; uploadId: string; parts: number[] }): Promise<Record<number, string>>
  complete(args: { photoId: string; name: string; size: number; uploadId?: string; parts?: { n: number; etag: string }[] }): Promise<void>
  abort(args: { photoId: string; name: string; uploadId: string }): Promise<void>
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message = `Upload answered ${status}`,
  ) {
    super(message)
  }
}

export interface Transport {
  // Sends the bytes. Reports how many have gone as it goes. Resolves with the ETag R2 returned, if the browser could read it.
  put(url: string, body: Blob, opts: { headers?: Record<string, string>; onProgress: (sent: number) => void; signal: AbortSignal }): Promise<{ etag?: string }>
}

export interface Deps {
  api: Api
  transport: Transport
  // limits how many PUTs are in flight across ALL files, so three big files do not open thirty connections
  slot: <T>(run: () => Promise<T>, signal: AbortSignal) => Promise<T>
  online: () => Promise<void>
  sleep: (ms: number, signal: AbortSignal) => Promise<void>
  memory: { get(id: string): string | null; set(id: string, uploadId: string): void; clear(id: string): void }
}

export interface Job {
  photoId: string
  size: number
  // The bytes from start up to end. A local file slices itself; a Google Drive file fetches that range.
  read: (start: number, end: number, signal: AbortSignal) => Promise<Blob>
  name: string
  type: string
  preview?: Blob
  signal: AbortSignal
  // bytes of the original that have reached R2 so far
  onProgress: (sent: number) => void
  onStatus?: (note: string) => void
}

export interface Result {
  key: string
  previewKey?: string
}

const ATTEMPTS = 6
const SIGN_BATCH = 32
const PARTS_AT_ONCE = 4 // per file; the shared slot limit caps the total

// Errors from our own API (anything with a status that is not an HttpError) are answers, and mostly not worth repeating.
// A refused signed link (403, or 400 for one that expired) is worth another go with a fresh link, but only from the bucket.
const retryable = (e: unknown) => {
  const status = (e as { status?: unknown }).status
  if (typeof status === 'number') return status === 408 || status === 425 || status === 429 || status >= 500 || (e instanceof HttpError && (status === 400 || status === 403))
  return !(e instanceof DOMException && e.name === 'AbortError') // a network error has no status
}
const aborted = (e: unknown) => e instanceof DOMException && e.name === 'AbortError'

export async function uploadFile(job: Job, deps: Deps): Promise<Result> {
  const { photoId, name, signal, size } = job
  const type = job.type || 'application/octet-stream'
  const check = () => {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError')
  }

  // Runs one network step with retries. A signed link that expired or was refused is asked for again by `refresh`.
  async function attempt<T>(label: string, run: (n: number) => Promise<T>, refresh?: () => Promise<void>): Promise<T> {
    for (let n = 0; ; n++) {
      check()
      await deps.online()
      try {
        return await run(n)
      } catch (e) {
        if (aborted(e) || signal.aborted) throw new DOMException('Cancelled', 'AbortError')
        if (!retryable(e) || n + 1 >= ATTEMPTS) throw e
        job.onStatus?.(`${label} did not go through, trying again`)
        await deps.sleep(Math.min(30_000, 800 * 2 ** n) * (0.6 + Math.random() * 0.8), signal)
        if (refresh && e instanceof HttpError && (e.status === 403 || e.status === 400)) await refresh()
      }
    }
  }

  const start = await attempt('Starting', () => deps.api.start({ photoId, name, size, type, preview: Boolean(job.preview), uploadId: deps.memory.get(photoId) ?? undefined }))
  let previewKey: string | undefined

  const sendPreview = async (url: string) => {
    if (!job.preview) return
    try {
      await attempt('Preview', () => deps.transport.put(url, job.preview!, { headers: { 'content-type': 'image/jpeg' }, onProgress: () => {}, signal }))
      previewKey = `${start.key.slice(0, start.key.lastIndexOf('/') + 1)}preview.jpg`
    } catch (e) {
      if (aborted(e)) throw e
      // The photo matters more than its viewing copy; it will show as a plain tile.
    }
  }

  if (start.done === true) {
    job.onProgress(size)
    if (start.previewUrl) await sendPreview(start.previewUrl)
    deps.memory.clear(photoId)
    return { key: start.key, previewKey }
  }

  if (start.mode === 'single') {
    let url = start.url!
    await attempt(
      'Upload',
      async () => {
        const body = await job.read(0, size, signal)
        return deps.slot(() => deps.transport.put(url, body, { headers: { 'content-type': start.type ?? type }, onProgress: job.onProgress, signal }), signal)
      },
      async () => {
        const again = await deps.api.start({ photoId, name, size, type, preview: false })
        if (again.url) url = again.url
      },
    )
    job.onProgress(size)
    if (start.previewUrl) await sendPreview(start.previewUrl)
    await attempt('Finishing', () => deps.api.complete({ photoId, name, size }))
    return { key: start.key, previewKey }
  }

  // ---- multipart ----
  const uploadId = start.uploadId!
  const partSize = start.partSize!
  const count = start.count!
  deps.memory.set(photoId, uploadId)
  const lenOf = (n: number) => (n === count ? size - (count - 1) * partSize : partSize)
  const etags = new Map<number, string>()
  const have = Array.isArray(start.done) ? start.done : []
  for (const p of have) if (p.size === lenOf(p.n)) etags.set(p.n, p.etag) // a part of the wrong size is sent again
  const inFlight = new Map<number, number>()
  let finished = 0
  for (const n of etags.keys()) finished += lenOf(n)
  const report = () => job.onProgress(Math.min(size, finished + [...inFlight.values()].reduce((a, b) => a + b, 0)))
  report()
  if (have.length && etags.size) job.onStatus?.(`Carrying on, ${etags.size} of ${count} parts already there`)

  const urls = new Map<number, string>()
  const missing = () => Array.from({ length: count }, (_, i) => i + 1).filter((n) => !etags.has(n))
  async function sign(nums: number[]) {
    const got = await attempt('Signing', () => deps.api.sign({ photoId, name, uploadId, parts: nums }))
    for (const n of nums) if (got[n]) urls.set(n, got[n])
  }

  const queue = missing()
  let signing: Promise<void> | undefined
  async function urlFor(n: number) {
    if (!urls.has(n)) {
      // sign the next few parts together; the first worker to need one does it for everybody
      signing ??= sign([n, ...queue.filter((q) => q !== n && !urls.has(q) && !etags.has(q))].slice(0, SIGN_BATCH)).finally(() => (signing = undefined))
      await signing
      if (!urls.has(n)) await sign([n])
    }
    return urls.get(n)!
  }

  async function sendPart(n: number) {
    const r = await attempt(
      `Part ${n} of ${count}`,
      async () => {
        const url = await urlFor(n)
        const body = await job.read((n - 1) * partSize, (n - 1) * partSize + lenOf(n), signal)
        inFlight.set(n, 0)
        try {
          return await deps.slot(
            () =>
              deps.transport.put(url, body, {
                onProgress: (s) => {
                  inFlight.set(n, s)
                  report()
                },
                signal,
              }),
            signal,
          )
        } finally {
          inFlight.delete(n) // a failed attempt must not count its bytes twice when it is retried
        }
      },
      async () => void urls.delete(n),
    )
    // A part that is done counts for good, so progress never goes backwards.
    finished += lenOf(n)
    etags.set(n, r.etag ?? '')
    report()
  }

  let failure: unknown
  const worker = async () => {
    while (!failure) {
      const n = queue.shift()
      if (n === undefined) return
      try {
        await sendPart(n)
      } catch (e) {
        failure ??= e
        return
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARTS_AT_ONCE, queue.length) }, worker))
  if (failure) throw failure

  // If the browser could not read the ETag headers (the bucket's CORS does not expose them), R2 can say what it holds.
  if ([...etags.values()].some((e) => !e)) {
    const listed = await attempt('Checking', () => deps.api.start({ photoId, name, size, type, preview: false, uploadId }))
    for (const p of Array.isArray(listed.done) ? listed.done : []) etags.set(p.n, p.etag)
  }
  if (etags.size !== count || [...etags.values()].some((e) => !e)) throw new Error('Some parts did not arrive, please try again')

  if (start.previewUrl) await sendPreview(start.previewUrl)
  await attempt('Finishing', () =>
    deps.api.complete({ photoId, name, size, uploadId, parts: [...etags].map(([n, etag]) => ({ n, etag })) }),
  )
  deps.memory.clear(photoId)
  job.onProgress(size)
  return { key: start.key, previewKey }
}

// ---- real-world pieces the page plugs in ----

export function limiter(max: number) {
  let active = 0
  const waiting: (() => void)[] = []
  const next = () => {
    while (active < max && waiting.length) {
      active++
      waiting.shift()!()
    }
  }
  return async function slot<T>(run: () => Promise<T>, signal: AbortSignal): Promise<T> {
    if (active >= max) {
      await new Promise<void>((resolve, reject) => {
        const go = () => (signal.removeEventListener('abort', gone), resolve())
        const gone = () => {
          const i = waiting.indexOf(go)
          if (i >= 0) waiting.splice(i, 1)
          reject(new DOMException('Cancelled', 'AbortError'))
        }
        signal.addEventListener('abort', gone, { once: true })
        waiting.push(go)
        next()
      })
    } else active++
    try {
      return await run()
    } finally {
      active--
      next()
    }
  }
}

export const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Cancelled', 'AbortError'))
    const t = setTimeout(() => (signal.removeEventListener('abort', stop), resolve()), ms)
    const stop = () => (clearTimeout(t), reject(new DOMException('Cancelled', 'AbortError')))
    signal.addEventListener('abort', stop, { once: true })
  })
