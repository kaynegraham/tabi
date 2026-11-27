import { originalDownload } from './photoStore'
import type { Photo } from '../types'

type Dir = { getDirectoryHandle: (n: string, o?: { create: boolean }) => Promise<Dir>; getFileHandle: (n: string, o?: { create: boolean }) => Promise<{ getFile: () => Promise<File>; createWritable: () => Promise<WritableStream & { close: () => Promise<void>; abort: () => Promise<void> }> }> }

export const canSaveToFolder = typeof window !== 'undefined' && 'showDirectoryPicker' in window

const safe = (s: string) => s.replace(/[\\/:*?"<>|]/g, '_').trim() || 'Other'
const fileName = (p: Photo) => safe(p.name || `${p.day}-${p.id}`)

export type Progress = { done: number; failed: number; bytes: number; total: number; skipped: number }

// Saves the originals into a folder the person picks, one subfolder per category. Files already there at the right size are
// skipped, so it can be stopped and run again. Three at a time keeps it quick without choking a phone or a slow line.
export async function saveToFolder(tripId: string, list: Photo[], on: (p: Progress) => void, stop: () => boolean) {
  const root = await (window as unknown as { showDirectoryPicker: (o: { mode: 'readwrite' }) => Promise<Dir> }).showDirectoryPicker({ mode: 'readwrite' })
  const todo = list.filter((p) => p.key)
  const st: Progress = { done: 0, failed: 0, bytes: 0, total: todo.length, skipped: 0 }
  const dirs = new Map<string, Dir>()
  const queue = [...todo]
  const one = async (p: Photo) => {
    const cat = safe(p.category)
    let dir = dirs.get(cat)
    if (!dir) dirs.set(cat, (dir = await root.getDirectoryHandle(cat, { create: true })))
    const name = fileName(p)
    const have = await dir.getFileHandle(name).then((h) => h.getFile()).catch(() => null)
    if (have && have.size === p.bytes) return void st.skipped++
    const res = await fetch(await originalDownload(tripId, p))
    if (!res.ok || !res.body) throw new Error(String(res.status))
    const out = await (await dir.getFileHandle(name, { create: true })).createWritable()
    try {
      await res.body.pipeTo(out)
    } catch (e) {
      await out.abort().catch(() => {})
      throw e
    }
    st.bytes += p.bytes
  }
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let p = queue.shift(); p && !stop(); p = queue.shift()) {
        try {
          await one(p)
          st.done++
        } catch {
          st.failed++
        }
        on({ ...st })
      }
    }),
  )
  return st
}

// For browsers that cannot write to a folder: the originals as ordinary downloads, one after another
export async function downloadOneByOne(tripId: string, list: Photo[], on: (p: Progress) => void, stop: () => boolean) {
  const todo = list.filter((p) => p.key)
  const st: Progress = { done: 0, failed: 0, bytes: 0, total: todo.length, skipped: 0 }
  for (const p of todo) {
    if (stop()) break
    try {
      const a = document.createElement('a')
      a.href = await originalDownload(tripId, p)
      a.download = fileName(p)
      document.body.appendChild(a)
      a.click()
      a.remove()
      st.done++
      st.bytes += p.bytes
    } catch {
      st.failed++
    }
    on({ ...st })
    await new Promise((r) => setTimeout(r, 900))
  }
  return st
}
