// Serves the public settings of this copy as /env.js, read at runtime so one built image works for every install.
// Only values that are safe in a browser go here: the Firebase web config is public by design.
import { publicFlags } from './_lib/settings.js'
import type { PublicFlags } from './_lib/plugins.js'
const pick = (...names: string[]) => names.map((n) => process.env[n]).find((v) => v !== undefined && v !== '') ?? ''

export function publicEnv() {
  return {
    firebase: {
      apiKey: pick('FIREBASE_API_KEY', 'VITE_FIREBASE_API_KEY'),
      authDomain: pick('FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_AUTH_DOMAIN'),
      projectId: pick('FIREBASE_PROJECT_ID', 'VITE_FIREBASE_PROJECT_ID'),
      appId: pick('FIREBASE_APP_ID', 'VITE_FIREBASE_APP_ID'),
    },
    appCheckSiteKey: pick('APPCHECK_SITE_KEY', 'VITE_APPCHECK_SITE_KEY'),
    googleClientId: pick('GOOGLE_CLIENT_ID', 'VITE_GOOGLE_CLIENT_ID'),
    demo: /^(1|true|yes)$/i.test(pick('DEMO_MODE', 'VITE_DEMO_MODE')),
    demoAllowSignIn: /^(1|true|yes)$/i.test(pick('DEMO_ALLOW_SIGNIN')),
    demoButton: !/^(0|false|no)$/i.test(pick('DEMO_BUTTON')),
    // Firebase sends only 5 sign-in link emails a day on the free plan, so the option shows only when asked for, or
    // when this copy sends its own emails
    emailLink: /^(1|true|yes)$/i.test(pick('EMAIL_LINK_SIGNIN')) || Boolean(pick('RESEND_API_KEY')),
    contactEmail: pick('CONTACT_EMAIL', 'VITE_CONTACT_EMAIL'),
    operatorName: pick('OPERATOR_NAME', 'VITE_OPERATOR_NAME'),
    appUrl: pick('APP_URL', 'VITE_APP_URL'),
    repoUrl: pick('REPO_URL') || 'https://github.com/kaynegraham/tabi',
    analytics: pick('ANALYTICS'),
  }
}

export async function GET() {
  const env: ReturnType<typeof publicEnv> & { plugins?: PublicFlags } = publicEnv()
  try {
    env.plugins = await publicFlags()
    if (env.plugins.googleClientId) env.googleClientId = env.plugins.googleClientId
  } catch (e) {
    console.error('Could not read plugin settings:', (e as Error).message)
  }
  return new Response(`window.__TABI__=${JSON.stringify(env)};`, {
    headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache' },
  })
}
