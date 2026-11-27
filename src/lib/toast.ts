export type ToastKind = 'ok' | 'error'

export const toast = (message: string, kind: ToastKind = 'ok') =>
  window.dispatchEvent(new CustomEvent('tabi:toast', { detail: { message, kind } }))
