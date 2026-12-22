import type { Spot } from './store.ts'

export type Listed = Spot & { bucket: NonNullable<Spot['bucket']> }

const listed = (spots: Spot[]) => spots.filter((s): s is Listed => !!s.bucket)
// Ties can happen when two devices add places while offline; the id settles them.
const byRank = (a: Listed, b: Listed) => a.bucket.rank - b.bucket.rank || (a.id < b.id ? -1 : 1)

export const toGo = (spots: Spot[]) => listed(spots).filter((s) => !s.bucket.done).sort(byRank)
export const beenTo = (spots: Spot[]) => listed(spots).filter((s) => s.bucket.done).sort(byRank)
export const lastRank = (spots: Spot[]) => Math.max(0, ...listed(spots).map((s) => s.bucket.rank)) + 1

/**
 * Moves the item at `from` to position `to` and returns the spots to save. Ranks
 * are fractional, so a move normally changes one item and syncs cleanly.
 */
export function move(list: Listed[], from: number, to: number): Listed[] {
  if (from === to || !list[from]) return []
  const next = list.filter((_, i) => i !== from)
  const at = Math.max(0, Math.min(next.length, to))
  const item = list[from]
  const before = next[at - 1]?.bucket.rank
  const after = next[at]?.bucket.rank
  const rank = before === undefined ? (after ?? 1) - 1 : after === undefined ? before + 1 : (before + after) / 2
  const fits = (before === undefined || rank > before) && (after === undefined || rank < after)
  const set = (s: Listed, r: number): Listed => ({ ...s, bucket: { ...s.bucket, rank: r } })
  if (fits) return [set(item, rank)]
  next.splice(at, 0, item) // no room left between neighbours: number everything afresh
  return next.map((s, i) => set(s, i + 1))
}
