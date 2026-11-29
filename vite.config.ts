import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// In development /env.js is built from .env files, the same way the server builds it from real environment variables.
const envScript = (vars: Record<string, string>): Plugin => {
  const serve = (server: { middlewares: { use: (path: string, fn: (req: unknown, res: { setHeader: (k: string, v: string) => void; end: (b: string) => void }) => void) => void } }) => {
    server.middlewares.use('/env.js', async (_req, res) => {
      Object.assign(process.env, vars, process.env)
      const { GET } = await import('./api/env.ts')
      res.setHeader('content-type', 'text/javascript; charset=utf-8')
      res.end(await (await GET()).text())
    })
  }
  return { name: 'tabi-env', configureServer: serve, configurePreviewServer: serve }
}

// The on-device photo sorter's WebAssembly runtime ships inside @mediapipe/tasks-vision. It is served from /mediapipe
// (copied into the build, and straight from node_modules in development) so nothing loads from another site.
const MEDIAPIPE = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']
const mediapipe = (): Plugin => ({
  name: 'tabi-mediapipe',
  configureServer(server) {
    server.middlewares.use('/mediapipe', async (req, res, next) => {
      const name = (req.url ?? '').replace(/^\//, '').split('?')[0]
      if (!MEDIAPIPE.includes(name)) return next()
      const { readFile } = await import('node:fs/promises')
      res.setHeader('content-type', name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript')
      res.end(await readFile(`node_modules/@mediapipe/tasks-vision/wasm/${name}`))
    })
  },
  async generateBundle() {
    const { readFile } = await import('node:fs/promises')
    for (const name of MEDIAPIPE) this.emitFile({ type: 'asset', fileName: `mediapipe/${name}`, source: await readFile(`node_modules/@mediapipe/tasks-vision/wasm/${name}`) })
  },
})

export default defineConfig(({ mode }) => {
  const vars = loadEnv(mode, process.cwd(), '')
  const appUrl = vars.APP_URL || vars.VITE_APP_URL || 'https://tabi.com.au'
  const build = (process.env.VERCEL_GIT_COMMIT_SHA ?? 'dev').slice(0, 7)
  return {
  define: { __BUILD__: JSON.stringify(build) },
  // `npm run dev` serves the app; `npm start` in another terminal serves /api, which this forwards to.
  server: { proxy: { '^/api/(?!_lib/)': vars.API_ORIGIN || 'http://localhost:3000' } },
  plugins: [
    envScript(vars),
    mediapipe(),
    { name: 'app-url', transformIndexHtml: (html: string) => html.replaceAll('__APP_URL__', appUrl.replace(/\/$/, '')) },
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Tabi',
        short_name: 'Tabi',
        description: 'Plan a trip with friends: one shared pool of ideas, a day by day plan, and it works offline.',
        theme_color: '#f3efe7',
        background_color: '#f3efe7',
        categories: ['travel', 'productivity'],
        display: 'standalone',
        start_url: '/',
        share_target: {
          action: '/share',
          method: 'GET',
          params: { title: 'title', text: 'text', url: 'url' },
        },
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/__\//, /^\/api\//, /^\/_vercel\//, /\.(xml|txt)$/],
        // the Latin fonts are part of the app shell; the other scripts download only if a page needs them
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}', 'assets/*-latin-wght-normal-*.woff2'],
        // The HEIC decoder is 3 MB and only needed when a HEIC photo is added in a browser that cannot show it, so it
        // is fetched on first use (and then kept) instead of being downloaded by everyone at install.
        globIgnores: ['**/heic-to-*.js', 'mediapipe/**'],
        runtimeCaching: [
          {
            urlPattern: ({ url }: { url: URL }) => url.pathname === '/env.js',
            handler: 'NetworkFirst',
            options: { cacheName: 'tabi-env', networkTimeoutSeconds: 3, cacheableResponse: { statuses: [200] } },
          },
          {
            // the photo sorter's runtime and models, about 15 MB, fetched the first time photos are sorted and then kept
            urlPattern: ({ url }: { url: URL }) => url.pathname.startsWith('/mediapipe/') || url.pathname.startsWith('/models/'),
            handler: 'CacheFirst',
            options: { cacheName: 'tabi-photo-sorter', expiration: { maxEntries: 8 }, cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: /\/assets\/heic-to-.*\.js$/,
            handler: 'CacheFirst',
            options: { cacheName: 'tabi-heic', expiration: { maxEntries: 2 }, cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: /^https:\/\/upload\.wikimedia\.org\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'place-photos',
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/server\.arcgisonline\.com\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'tabi-satellite',
              expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\/(planet\/|fonts\/|sprites\/)/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'tabi-map',
              expiration: { maxEntries: 6000, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  }
})
