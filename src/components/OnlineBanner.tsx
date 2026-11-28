import { useEffect, useRef } from 'react'
import { useOnline } from '../lib/useOnline'
import { toast } from '../lib/toast'
import { auth } from '../firebase'

export default function OnlineBanner() {
  const online = useOnline()
  const wasOffline = useRef(!online)

  useEffect(() => {
    if (online && wasOffline.current) toast('Back online. Syncing your changes')
    wasOffline.current = !online
  }, [online])

  if (online) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex justify-center px-4 pt-[calc(0.5rem+env(safe-area-inset-top))]">
      <div className="pointer-events-auto flex animate-[sheet-up_.2s_ease-out] items-center gap-2 rounded-full bg-keen px-4 py-2 text-sm font-semibold text-black shadow-xl">
        <span className="h-2 w-2 animate-pulse rounded-full bg-black/70" />
        {auth.currentUser?.isAnonymous ? 'You are offline. The demo still works from what has loaded.' : 'You are offline. Changes save on this device and sync later.'}
      </div>
    </div>
  )
}
