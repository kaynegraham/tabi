import type { ReactNode } from 'react'
import { useAuth } from '../auth'
import Login from '../pages/Login'

export default function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth()
  if (!ready) return <p className="p-6 text-muted">Loading…</p>
  return user ? <>{children}</> : <Login />
}
