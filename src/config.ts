// Settings come from /env.js at runtime (Docker, Vercel), with build-time VITE_ values as the fallback for `npm run dev`.
interface RuntimeEnv {
  firebase?: { apiKey?: string; authDomain?: string; projectId?: string; appId?: string }
  appCheckSiteKey?: string
  googleClientId?: string
  demo?: boolean
  demoAllowSignIn?: boolean
  demoButton?: boolean
  emailLink?: boolean
  contactEmail?: string
  operatorName?: string
  appUrl?: string
  repoUrl?: string
  analytics?: string
  plugins?: { ai: boolean; flights: boolean; photos: boolean; google: boolean; discover: boolean }
}

declare global {
  interface Window {
    __TABI__?: RuntimeEnv
  }
}

const rt: RuntimeEnv = (typeof window !== 'undefined' && window.__TABI__) || {}
const env = (v: unknown) => (typeof v === 'string' && v ? v : undefined)
const flag = (v: unknown) => /^(1|true|yes)$/i.test(String(v ?? ''))

export const firebaseConfig = {
  apiKey: env(rt.firebase?.apiKey) ?? env(import.meta.env.VITE_FIREBASE_API_KEY),
  authDomain: env(rt.firebase?.authDomain) ?? env(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: env(rt.firebase?.projectId) ?? env(import.meta.env.VITE_FIREBASE_PROJECT_ID),
  appId: env(rt.firebase?.appId) ?? env(import.meta.env.VITE_FIREBASE_APP_ID),
}

export const isConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId)

// reCAPTCHA Enterprise site key for Firebase App Check. Leave unset to run without App Check.
export const appCheckSiteKey = env(rt.appCheckSiteKey) ?? env(import.meta.env.VITE_APPCHECK_SITE_KEY)

export const googleClientId = env(rt.googleClientId) ?? env(import.meta.env.VITE_GOOGLE_CLIENT_ID)

// A demo-only copy. The demo runs in the browser with no sign-in and saves nothing.
export const demoMode = rt.demo ?? flag(import.meta.env.VITE_DEMO_MODE)
export const demoAllowSignIn = rt.demoAllowSignIn ?? false
// "Try the demo" next to sign-up. On unless DEMO_BUTTON=false.
// "Email link" sign-in. Off unless EMAIL_LINK_SIGNIN=true or the copy sends its own emails (see .env.example).
export const emailLink = rt.emailLink ?? flag(import.meta.env.VITE_EMAIL_LINK_SIGNIN)
export const demoButton = !demoMode && (rt.demoButton ?? !/^(0|false|no)$/i.test(String(import.meta.env.VITE_DEMO_BUTTON ?? '')))

// Shown on the privacy and terms pages of your own copy.
export const contactEmail = env(rt.contactEmail) ?? env(import.meta.env.VITE_CONTACT_EMAIL) ?? ''
export const operatorName = env(rt.operatorName) ?? env(import.meta.env.VITE_OPERATOR_NAME) ?? ''
// Which optional extras this copy has switched on (set at /config). Unknown means on, so `npm run dev` shows everything.
export const plugins = rt.plugins ?? { ai: true, flights: true, photos: true, google: Boolean(env(import.meta.env.VITE_GOOGLE_CLIENT_ID)), discover: true }

// The main address of this copy, used for links in emails so www and the bare domain do not split sign-ins.
export const appUrl = env(rt.appUrl) ?? env(import.meta.env.VITE_APP_URL) ?? (typeof window !== 'undefined' ? window.location.origin : 'https://tabi.com.au')

// Cookie-free page counts from Vercel Web Analytics. Off unless ANALYTICS=vercel.
export const analytics = env(rt.analytics) === 'vercel' || flag(import.meta.env.VITE_ANALYTICS === 'vercel')

export const repoUrl = env(rt.repoUrl) ?? 'https://github.com/kaynegraham/tabi'

// Emulators for local development and tests (npm run dev:emulators)
export const useEmulators = flag(import.meta.env.VITE_USE_EMULATORS)
