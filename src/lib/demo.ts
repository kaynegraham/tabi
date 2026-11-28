// The demo runs on an in-memory database with no sign-in. Nothing it does leaves the browser, and a reload ends it.
export const DEMO_UID = 'demo-you'

let on = false
export const isDemo = () => on
export const markDemo = () => {
  on = true
}
