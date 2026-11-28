import { useEffect, useState } from 'react'
import { cached, remember } from './geo'
import { cityImage } from './wiki'

export function useCityImage(city: string) {
  const key = `tabi:cityimg:${city.toLowerCase()}`
  const [url, setUrl] = useState(() => {
    const hit = cached<string>(key)
    return hit && hit !== 'none' ? hit : ''
  })

  useEffect(() => {
    if (cached<string>(key) || !navigator.onLine) return
    let live = true
    cityImage(city)
      .then((u) => {
        remember(key, u ?? 'none')
        if (live && u) setUrl(u)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [city, key])

  return url
}
