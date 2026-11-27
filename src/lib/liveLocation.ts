import { useEffect, useState } from 'react'
import { distanceKm } from './geo'
import { shareLocation, stopSharingLocation } from './db'

const key = (tripId: string) => `tabi:share:${tripId}`

export const isSharing = (tripId: string) => {
  try {
    return localStorage.getItem(key(tripId)) === '1'
  } catch {
    return false
  }
}

export function setSharing(tripId: string, uid: string, on: boolean) {
  try {
    localStorage.setItem(key(tripId), on ? '1' : '0')
  } catch {
    // storage unavailable: it will turn off after a reload
  }
  if (!on) stopSharingLocation(tripId, uid)
  window.dispatchEvent(new Event('tabi:share'))
}

export function useSharing(tripId: string) {
  const [on, setOn] = useState(() => isSharing(tripId))
  useEffect(() => {
    const sync = () => setOn(isSharing(tripId))
    window.addEventListener('tabi:share', sync)
    return () => window.removeEventListener('tabi:share', sync)
  }, [tripId])
  return on
}

// While sharing is on and the app is open, tells the trip where this phone is, at most once a minute and only after moving.
export function useBroadcast(tripId: string, uid: string) {
  const on = useSharing(tripId)
  useEffect(() => {
    if (!on || !('geolocation' in navigator)) return
    let last: { lat: number; lon: number; at: number } | null = null
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const here = { lat: p.coords.latitude, lon: p.coords.longitude, at: Date.now() }
        if (last && here.at - last.at < 60_000) return
        if (last && distanceKm(last, here) < 0.03 && here.at - last.at < 10 * 60_000) return
        last = here
        shareLocation(tripId, uid, here.lat, here.lon)
      },
      () => {},
      { enableHighAccuracy: false, maximumAge: 30_000, timeout: 20_000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [on, tripId, uid])
}
