import { useAuth } from '../auth'
import { repoUrl } from '../config'

export default function DemoBanner() {
  const { user } = useAuth()
  if (!user?.isAnonymous) return null
  return (
    <div role="status" className="relative z-40 bg-accent px-4 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] text-center text-sm font-medium text-white">
      You're viewing a demo. Changes are disabled. Want your own?{' '}
      <a className="underline underline-offset-2" href={`${repoUrl}#readme`} target="_blank" rel="noreferrer">
        Self-host it free
      </a>
    </div>
  )
}
