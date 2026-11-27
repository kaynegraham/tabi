import { initializeApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { appCheckSiteKey, firebaseConfig, useEmulators } from './config'

export const app = initializeApp(firebaseConfig)

// Must run before Firestore or Auth send their first request, or those first requests go out without a token.
if (appCheckSiteKey) {
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey), isTokenAutoRefreshEnabled: true })
}

export const auth = getAuth(app)
if (useEmulators) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
