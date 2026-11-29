// A page opened before a deploy can ask for code files the new version has replaced. One reload picks up the new
// version. The time check stops a reload loop if something else is wrong.
export const STALE_CODE = /dynamically imported module|Importing a module script failed|Failed to fetch|MIME type|error loading dynamically|Unable to preload/i

export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem('tabi:stale-reload') ?? 0)
    if (Date.now() - last < 20_000) return false
    sessionStorage.setItem('tabi:stale-reload', String(Date.now()))
  } catch {
    // storage unavailable: still reload once, as the error screen offers anyway
  }
  window.location.reload()
  return true
}
