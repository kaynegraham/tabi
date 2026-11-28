// A speed bump per person and per endpoint. It lives in one server instance's memory, so it is not a hard cap (a busy site runs
// several instances); set a spend limit with each provider as well.
const uses = new Map<string, number[]>()

export function limited(key: string, perHour: number): boolean {
  const now = Date.now()
  const recent = (uses.get(key) ?? []).filter((t) => now - t < 3_600_000)
  if (recent.length >= perHour) return true
  uses.set(key, [...recent, now])
  // keep the map from growing without end on a long-lived instance
  if (uses.size > 5000) for (const [k, v] of uses) if (!v.some((t) => now - t < 3_600_000)) uses.delete(k)
  return false
}

export const tooMany = () => Response.json({ error: 'slow down' }, { status: 429 })
