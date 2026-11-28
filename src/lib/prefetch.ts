// Once the app has settled, fetch the screens people go to next, so a tab opens at once instead of after a download.
// The map is left out (it is the one big download), and nothing is fetched when the phone is saving data or on a slow line.
export function prefetchTabs() {
  const net = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  if (net?.saveData || /(^|-)2g$/.test(net?.effectiveType ?? '')) return
  const run = () => {
    void import('../pages/Today')
    void import('../pages/Ideas')
    void import('../pages/Days')
    void import('../pages/Photos')
    void import('../pages/More')
  }
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 2000)
}
