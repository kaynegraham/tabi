import { Component, type ReactNode } from 'react'
import { reloadOnce, STALE_CODE } from '../lib/reloadOnce'

interface State {
  error: Error | null
}

// Keeps a crash in one screen from leaving a blank page, and offers the two things that usually fix it.
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error(error)
    // old code after a deploy: fetch the new version straight away instead of showing an error
    if (STALE_CODE.test(error.message)) reloadOnce()
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    // a new version was deployed while this tab was open, so an old screen file is gone
    const stale = STALE_CODE.test(error.message)
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
        <h1 className="display text-3xl font-semibold">{stale ? 'Tabi has been updated' : 'Something went wrong'}</h1>
        <p className="text-muted">
          {stale
            ? 'A newer version is ready. Reload to get it. Anything you already saved is safe.'
            : 'This screen hit a problem. Your trip data is safe: reloading usually sorts it out.'}
        </p>
        {!stale && <pre className="overflow-x-auto rounded-2xl bg-surface p-3 text-xs text-muted">{error.message}</pre>}
        <div className="flex gap-3">
          <button className="btn btn-white" onClick={() => window.location.reload()}>
            Reload
          </button>
          <a className="btn" href="/">
            Back to trips
          </a>
        </div>
      </main>
    )
  }
}
