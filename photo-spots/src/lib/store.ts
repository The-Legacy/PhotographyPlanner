import { useEffect, useState } from 'react'
import { challengeItem, type ChallengeDay, type ChallengeSettings } from './challenge.ts'
import { driveItem, type DriveItem } from './drive.ts'
import type { Photo } from './photos.ts'

export const KINDS = ['Landscape', 'City', 'Water', 'Portrait', 'Wildlife', 'Night'] as const
export type Kind = (typeof KINDS)[number]
/** Present on spots that are on the bucket list. Lower ranks come first. */
export type Bucket = { rank: number; done?: boolean; photo?: Cover }
export type Cover = Pick<Photo, 'thumb' | 'large' | 'page' | 'credit' | 'license' | 'licenseUrl'>
export type Spot = { id: string; name: string; notes: string; lat: number; lng: number; createdAt: number; kind?: Kind; bucket?: Bucket; drive?: DriveItem[] }
export type Plan = { id: string; name: string; lat: number; lng: number; at: number; tz: string; spotId?: string }

// randomUUID only exists on https/localhost; the phone may use the dev server over plain http.
export const newId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`

export function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      console.warn(`Could not save ${key}`)
    }
  }, [key, value])
  return [value, setValue] as const
}

const record = (x: unknown) => (typeof x === 'object' && x !== null ? (x as Record<string, unknown>) : null)
const located = (o: Record<string, unknown>) =>
  typeof o.id === 'string' && typeof o.name === 'string' &&
  typeof o.lat === 'number' && Math.abs(o.lat) <= 90 && typeof o.lng === 'number' && Math.abs(o.lng) <= 180

/** Reads a backup file, dropping anything that isn't a usable spot or plan. */
export function parseBackup(text: string): { spots: Spot[]; plans: Plan[]; challenge: (ChallengeSettings | ChallengeDay)[] } {
  const o = record(JSON.parse(text))
  if (!o || !Array.isArray(o.spots)) throw new Error('Not a Photo Spots backup')
  const spots = o.spots.map(record).filter((s) => s !== null).filter(located).map((s) => ({
    id: s.id as string, name: s.name as string, lat: s.lat as number, lng: s.lng as number,
    notes: typeof s.notes === 'string' ? s.notes : '',
    createdAt: typeof s.createdAt === 'number' ? s.createdAt : 0,
    kind: KINDS.find((k) => k === s.kind),
    bucket: bucketFrom(s.bucket),
    drive: Array.isArray(s.drive) ? s.drive.flatMap((d) => driveItem(record(d) ?? {}) ?? []) : undefined,
  }))
  const plans = (Array.isArray(o.plans) ? o.plans : []).map(record).filter((p) => p !== null)
    .filter((p) => located(p) && typeof p.at === 'number' && validTz(p.tz))
    .map((p) => p as unknown as Plan)
  const challenge = (Array.isArray(o.challenge) ? o.challenge : []).flatMap((c) => challengeItem(record(c) ?? {}) ?? [])
  return { spots, plans, challenge }
}

function bucketFrom(x: unknown): Bucket | undefined {
  const b = record(x)
  if (!b || typeof b.rank !== 'number' || !Number.isFinite(b.rank)) return undefined
  const p = record(b.photo)
  const text = (k: string) => (typeof p?.[k] === 'string' ? (p[k] as string) : '')
  const from = (k: string) => /^https:\/\/([a-z]+\.)*wikimedia\.org\//.test(text(k))
  const licenseUrl = text('licenseUrl').startsWith('https://') ? text('licenseUrl') : ''
  const photo = from('thumb') && from('large') && from('page')
    ? { thumb: text('thumb'), large: text('large'), page: text('page'), credit: text('credit'), license: text('license'), licenseUrl } : undefined
  return { rank: b.rank, done: b.done === true, photo }
}

function validTz(tz: unknown) {
  try {
    return typeof tz === 'string' && !!new Intl.DateTimeFormat('en', { timeZone: tz })
  } catch {
    return false
  }
}
