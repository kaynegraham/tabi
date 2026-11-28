const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

export function findDupe<T extends { id: string; title: string }>(items: T[], title: string, ignoreId?: string) {
  const t = norm(title)
  return t.length < 3 ? undefined : items.find((i) => i.id !== ignoreId && norm(i.title) === t)
}
