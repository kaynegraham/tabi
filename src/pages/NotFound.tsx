import { Link } from 'react-router-dom'
import Logo from '../components/Logo'

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <Logo size={48} />
      <h1 className="display text-3xl font-semibold">迷子 Lost the trail</h1>
      <p className="text-muted">That page is not part of Tabi, or the link is out of date.</p>
      <Link className="btn btn-white" to="/">
        Back to your trips
      </Link>
    </main>
  )
}
