import { Suspense, lazy, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth'
import RequireAuth from './components/RequireAuth'
const Trips = lazy(() => import('./pages/Trips'))
const Join = lazy(() => import('./pages/Join'))
const Share = lazy(() => import('./pages/Share'))
const TripLayout = lazy(() => import('./pages/TripLayout'))
const Today = lazy(() => import('./pages/Today'))
const Ideas = lazy(() => import('./pages/Ideas'))
const Days = lazy(() => import('./pages/Days'))
const RouteTab = lazy(() => import('./pages/Route'))
const Phrases = lazy(() => import('./pages/Phrases'))
const Offline = lazy(() => import('./pages/Offline'))
const Money = lazy(() => import('./pages/Money'))
const Journal = lazy(() => import('./pages/Journal'))
const Packing = lazy(() => import('./pages/Packing'))
const FunLayer = lazy(() => import('./components/FunLayer'))
const Spots = lazy(() => import('./pages/Spots'))
const Lens = lazy(() => import('./pages/Lens'))
const Ask = lazy(() => import('./pages/Ask'))
const SharedTrip = lazy(() => import('./pages/SharedTrip'))
const Legal = lazy(() => import('./pages/Legal'))
const Tips = lazy(() => import('./pages/Tips'))
const Trains = lazy(() => import('./pages/Trains'))
const Handy = lazy(() => import('./pages/Handy'))
const Itinerary = lazy(() => import('./pages/Itinerary'))
const Tidy = lazy(() => import('./pages/Tidy'))
const People = lazy(() => import('./pages/People'))
const Backup = lazy(() => import('./pages/Backup'))
const Recap = lazy(() => import('./pages/Recap'))
const Photos = lazy(() => import('./pages/Photos'))
const MapPage = lazy(() => import('./pages/MapPage'))
const More = lazy(() => import('./pages/More'))
const Config = lazy(() => import('./pages/Config'))
const NotFound = lazy(() => import('./pages/NotFound'))
const AuthAction = lazy(() => import('./pages/AuthAction'))
const Profile = lazy(() => import('./pages/Profile'))
const PersonPage = lazy(() => import('./pages/Profile').then((m) => ({ default: m.PersonPage })))
import Toaster from './components/Toaster'
import OnlineBanner from './components/OnlineBanner'
import DemoBanner from './components/DemoBanner'
import ErrorBoundary from './components/ErrorBoundary'

// Shows a spinner only if the screen is slow to arrive, so quick screens do not flash one
function Wait() {
  const [late, setLate] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setLate(true), 220)
    return () => clearTimeout(t)
  }, [])
  return late ? <div className="flex h-[40dvh] items-center justify-center"><div className="h-7 w-7 animate-spin rounded-full border-2 border-surface3 border-t-accent" /></div> : <div className="h-[40dvh]" />
}

function PrivateRoutes() {
  return (
          <Routes>
            <Route path="/" element={<Trips />} />
            <Route path="/join/:code" element={<Join />} />
            <Route path="/share" element={<Share />} />
            <Route path="/t/:tripId" element={<TripLayout />}>
              <Route index element={<Navigate to="today" replace />} />
              <Route path="today" element={<Today />} />
              <Route path="ideas" element={<Ideas />} />
              <Route path="days" element={<Days />} />
              <Route path="route" element={<RouteTab />} />
              <Route path="map" element={<MapPage />} />
              <Route path="phrases" element={<Phrases />} />
              <Route path="money" element={<Money />} />
              <Route path="journal" element={<Journal />} />
              <Route path="spots" element={<Spots />} />
              <Route path="lens" element={<Lens />} />
              <Route path="ask" element={<Ask />} />
              <Route path="tips" element={<Tips />} />
              <Route path="trains" element={<Trains />} />
              <Route path="info" element={<Handy />} />
              <Route path="japan" element={<Navigate to="../info" replace />} />
              <Route path="itinerary" element={<Itinerary />} />
              <Route path="tidy" element={<Tidy />} />
              <Route path="people" element={<People />} />
              <Route path="backup" element={<Backup />} />
              <Route path="recap" element={<Recap />} />
              <Route path="photos" element={<Photos />} />
              <Route path="packing" element={<Packing />} />
              <Route path="offline" element={<Offline />} />
              <Route path="more" element={<More />} />
            </Route>
            <Route path="/config" element={<Config />} />
            <Route path="/me" element={<Profile />} />
            <Route path="/u/:uid" element={<PersonPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <DemoBanner />
      <BrowserRouter>
        <ErrorBoundary>
        <Suspense fallback={<Wait />}>
          <Routes>
            <Route path="/s/:token" element={<SharedTrip />} />
            <Route path="/privacy" element={<Legal kind="privacy" />} />
            <Route path="/terms" element={<Legal kind="terms" />} />
            <Route path="/auth/action" element={<AuthAction />} />
            <Route
              path="*"
              element={
                <RequireAuth>
                  <PrivateRoutes />
                </RequireAuth>
              }
            />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </BrowserRouter>
      <Suspense fallback={null}>
        <FunLayer />
      </Suspense>
      <OnlineBanner />
      <Toaster />
    </AuthProvider>
  )
}
