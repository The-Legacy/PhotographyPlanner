import { driveItem, type DriveItem } from './drive.ts'
import { addDays } from './time.ts'

export type ChallengeSettings = { id: 'settings'; lenses: number[]; from: number; to: number; start: string; seed: string }
/** A day that was done, swapped or written about. Its prompt is kept, so later settings changes don't rewrite it. */
export type ChallengeDay = { id: string; focal: number; minutes: number; done: boolean; swapped?: boolean; note: string; drive?: DriveItem; link?: string }
export type Prompt = { focal: number; minutes: number }

export const COMMON_LENSES = [14, 16, 20, 24, 28, 35, 40, 50, 70, 85, 100, 135, 200, 300]
const STEP = 5

/** The same text always gives the same number from 0 up to 1, on every device. */
function chance(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 16), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export const dayNumber = (iso: string, start: string) => Math.round((Date.parse(iso) - Date.parse(start)) / 86400000)

function shuffled(s: ChallengeSettings, round: number) {
  const list = [...s.lenses].sort((a, b) => a - b)
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(chance(`${s.seed}|lens|${round}|${i}`) * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

/** Every lens comes up once per round, so each gets equal use, and never twice in a row. */
export function promptFor(s: ChallengeSettings, iso: string): Prompt {
  const n = dayNumber(iso, s.start)
  const size = s.lenses.length
  const slots = Math.floor((s.to - s.from) / STEP) + 1
  const minutes = s.from + Math.floor(chance(`${s.seed}|time|${iso}`) * slots) * STEP
  const round = Math.floor(n / size)
  const order = shuffled(s, round)
  // With two lenses, strict turns are the only way to avoid repeats.
  if (size === 2) return { focal: shuffled(s, 0)[((n % 2) + 2) % 2], minutes }
  if (size > 2 && order[0] === lastOf(s, round - 1)) [order[0], order[1]] = [order[1], order[0]]
  return { focal: order[((n % size) + size) % size], minutes }
}
// The swap above never touches the last place when there are three or more lenses.
const lastOf = (s: ChallengeSettings, round: number) => shuffled(s, round)[s.lenses.length - 1]

/** A different lens and, while there's time left today, a later time. */
export function swap(s: ChallengeSettings, now: Prompt, minute: number): Prompt {
  const others = s.lenses.filter((l) => l !== now.focal)
  const focal = others.length ? others[Math.floor(Math.random() * others.length)] : now.focal
  const from = Math.max(s.from, Math.ceil((minute + 10) / STEP) * STEP)
  if (from > s.to) return { focal, minutes: now.minutes }
  return { focal, minutes: from + Math.floor(Math.random() * (Math.floor((s.to - from) / STEP) + 1)) * STEP }
}

export function streaks(days: Map<string, ChallengeDay>, start: string, today: string) {
  let run = 0
  let best = 0
  let total = 0
  for (let iso = start; iso <= today; iso = addDays(iso, 1)) {
    if (days.get(iso)?.done) {
      total++
      best = Math.max(best, ++run)
    } else if (iso !== today) run = 0 // today isn't missed until it's over
  }
  return { current: run, best, total, days: Math.max(0, dayNumber(today, start) + 1) }
}

const isIso = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x))
const isFocal = (x: unknown): x is number => typeof x === 'number' && x >= 1 && x <= 2000
const isMinute = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < 1440

export const webLink = (text: string) => {
  try {
    const u = new URL(text.trim())
    return u.protocol === 'https:' ? u.href : null
  } catch {
    return null
  }
}

/** Checks an item from a backup file. */
export function challengeItem(x: Record<string, unknown>): ChallengeSettings | ChallengeDay | null {
  if (x.id === 'settings') {
    const lenses = Array.isArray(x.lenses) ? x.lenses.filter(isFocal) : []
    if (!lenses.length || !isMinute(x.from) || !isMinute(x.to) || x.to < x.from || !isIso(x.start) || typeof x.seed !== 'string') return null
    return { id: 'settings', lenses, from: x.from, to: x.to, start: x.start, seed: x.seed }
  }
  if (!isIso(x.id) || !isFocal(x.focal) || !isMinute(x.minutes)) return null
  const drive = driveItem((x.drive ?? {}) as Record<string, unknown>) ?? undefined
  const link = typeof x.link === 'string' ? webLink(x.link) ?? undefined : undefined
  return { id: x.id, focal: x.focal, minutes: x.minutes, done: x.done === true, swapped: x.swapped === true, note: typeof x.note === 'string' ? x.note : '', drive, link }
}
