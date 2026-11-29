import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/fraunces'
import './index.css'
import { registerSW } from 'virtual:pwa-register'
import { analytics, isConfigured } from './config'
import { applySavedTheme } from './lib/theme'

// with autoUpdate this also reloads the page once a new version has been installed
registerSW({ immediate: true })

applySavedTheme()

// a screen's code from before the latest deploy is gone: reload to get the new version rather than fail
window.addEventListener('vite:preloadError', (e) => {
  e.preventDefault()
  import('./lib/reloadOnce').then((m) => m.reloadOnce())
})

// Page counts only, from Vercel Web Analytics (no cookies). Trip, share and invite codes are taken out of the address
// before anything is sent.
if (analytics) {
  type Va = (...args: unknown[]) => void
  const w = window as Window & { va?: Va; vaq?: unknown[] }
  w.va = (...args: unknown[]) => (w.vaq = w.vaq ?? []).push(args)
  w.va('beforeSend', (e: { url: string }) => ({ ...e, url: e.url.replace(/\/(t|s|join)\/[^/?#]+/, '/$1/[id]').replace(/[?#].*$/, '') }))
  const script = document.createElement('script')
  script.src = '/_vercel/insights/script.js'
  script.defer = true
  document.head.appendChild(script)
}

const root = createRoot(document.getElementById('root')!)

if (isConfigured) {
  import('./App').then(({ default: App }) =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
} else {
  root.render(
    <div className="mx-auto max-w-md p-6">
      <h1 className="mb-2 text-xl font-semibold">Tabi needs a Firebase project</h1>
      <p className="text-muted">
        Copy <code>.env.example</code> to <code>.env.local</code>, fill in your Firebase web app config and restart. The README has the steps.
      </p>
    </div>,
  )
}
