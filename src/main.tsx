import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/fraunces'
import './index.css'
import { registerSW } from 'virtual:pwa-register'
import { isConfigured } from './config'

// with autoUpdate this also reloads the page once a new version has been installed
registerSW({ immediate: true })

try {
  if (localStorage.getItem('tabi:theme') === 'light') document.documentElement.classList.add('light')
} catch {
  // storage unavailable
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
