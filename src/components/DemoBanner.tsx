import { useAuth } from '../auth'
import { isDemo } from '../lib/demo'

export default function DemoBanner() {
  const { user, signOut } = useAuth()
  if (!user || !isDemo()) return null
  return (
    <div role="status" className="relative z-40 bg-fg px-4 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] text-center text-[13px] text-bg">
      Demo: change anything you like. It all disappears when you leave.{' '}
      <button className="underline underline-offset-2" onClick={signOut}>
        Make an account
      </button>
    </div>
  )
}
