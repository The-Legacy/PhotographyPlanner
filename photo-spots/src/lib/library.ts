import type { ChallengeDay, ChallengeSettings } from './challenge.ts'
import type { Plan, Spot } from './store.ts'

// Spots and shoots live on the device first and sync when they can. Each change
// is stamped, the newest stamp wins, and deletions are kept as markers so another
// device doesn't bring the item back.

export type Item = Spot | Plan | ChallengeSettings | ChallengeDay
export type Row = { kind: 'spot' | 'plan' | 'challenge'; id: string; data: Item; updatedAt: number; deleted: boolean; dirty: boolean }
export type Remote = { pull: () => Promise<Omit<Row, 'dirty'>[]>; push: (rows: Row[]) => Promise<void> }
export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'failed'
type Rows = Record<string, Row>
type Snapshot = { spots: Spot[]; plans: Plan[]; challenge: ChallengeSettings | null; days: Map<string, ChallengeDay>; status: SyncStatus; unsynced: number; full: boolean }

const PREFIX = 'photo-spots:items:v2:'
export const GUEST = 'guest'
const keyOf = (r: { kind: string; id: string }) => `${r.kind}:${r.id}`

function parse(raw: string | null): Rows | null {
  try {
    return raw ? (JSON.parse(raw) as Rows) : null
  } catch {
    return null
  }
}

/** Items saved before accounts existed. The old copies are left in place. */
function fromV1(): Rows {
  const rows: Rows = {}
  const read = (key: string, kind: Row['kind']) => {
    const list = parse(localStorage.getItem(key)) as unknown
    if (!Array.isArray(list)) return
    for (const data of list as (Spot | Plan)[]) {
      const updatedAt = 'createdAt' in data ? data.createdAt : Date.now()
      rows[keyOf({ kind, id: data.id })] = { kind, id: data.id, data, updatedAt, deleted: false, dirty: true }
    }
  }
  read('photo-spots:v1', 'spot')
  read('photo-spots:plans:v1', 'plan')
  return rows
}

export class Library {
  owner: string
  remote: Remote | null
  private rows: Rows
  private status: SyncStatus = 'idle'
  private full = false
  private listeners = new Set<() => void>()
  private snap: Snapshot | null = null
  private running: Promise<boolean> | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private closed = false

  constructor(owner: string, remote: Remote | null) {
    this.owner = owner
    this.remote = remote
    this.rows = parse(localStorage.getItem(PREFIX + owner)) ?? (owner === GUEST ? fromV1() : {})
    this.save()
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }

  snapshot = (): Snapshot => {
    if (!this.snap) {
      const live = Object.values(this.rows).filter((r) => !r.deleted)
      this.snap = {
        spots: live.filter((r) => r.kind === 'spot').map((r) => r.data as Spot).sort((a, b) => b.createdAt - a.createdAt),
        plans: live.filter((r) => r.kind === 'plan').map((r) => r.data as Plan),
        challenge: (live.find((r) => r.kind === 'challenge' && r.id === 'settings')?.data as ChallengeSettings | undefined) ?? null,
        days: new Map(live.filter((r) => r.kind === 'challenge' && r.id !== 'settings').map((r) => [r.id, r.data as ChallengeDay])),
        status: this.status,
        unsynced: Object.values(this.rows).filter((r) => r.dirty).length,
        full: this.full,
      }
    }
    return this.snap
  }

  private changed() {
    this.snap = null
    this.listeners.forEach((fn) => fn())
  }

  private save() {
    if (this.closed) return
    try {
      localStorage.setItem(PREFIX + this.owner, JSON.stringify(this.rows))
      this.full = false
    } catch {
      this.full = true
    }
  }

  private write(kind: Row['kind'], data: Item, deleted: boolean) {
    const key = keyOf({ kind, id: data.id })
    const updatedAt = Math.max(Date.now(), (this.rows[key]?.updatedAt ?? 0) + 1)
    this.rows = { ...this.rows, [key]: { kind, id: data.id, data, updatedAt, deleted, dirty: true } }
    this.save()
    this.changed()
    if (this.remote) {
      clearTimeout(this.timer)
      this.timer = setTimeout(() => void this.sync(), 1500)
    }
  }

  putSpot = (s: Spot) => this.write('spot', s, false)
  putPlan = (p: Plan) => this.write('plan', p, false)
  putChallenge = (c: ChallengeSettings | ChallengeDay) => this.write('challenge', c, false)
  removeSpot = (s: Spot) => this.write('spot', s, true)
  removePlan = (p: Plan) => this.write('plan', p, true)

  /** Adds restored items, leaving anything already here untouched. */
  add(spots: Spot[], plans: Plan[], challenge: (ChallengeSettings | ChallengeDay)[] = []) {
    const count = () => Object.values(this.rows).filter((r) => !r.deleted).length
    const before = count()
    const has = (kind: string, id: string) => this.rows[`${kind}:${id}`]?.deleted === false
    spots.filter((s) => !has('spot', s.id)).forEach(this.putSpot)
    plans.filter((p) => !has('plan', p.id)).forEach(this.putPlan)
    challenge.filter((c) => !has('challenge', c.id)).forEach(this.putChallenge)
    return count() - before
  }

  /** Newest stamp wins; ties keep the local copy. */
  private merge(incoming: Row[]) {
    const next = { ...this.rows }
    for (const r of incoming) {
      const mine = next[keyOf(r)]
      if (!mine || r.updatedAt > mine.updatedAt) next[keyOf(r)] = r
    }
    this.rows = next
    this.save()
  }

  /** Another tab saved changes. */
  reload() {
    this.merge(Object.values(parse(localStorage.getItem(PREFIX + this.owner)) ?? {}))
    this.changed()
  }

  /** Resolves true once everything here is on the server. */
  sync(): Promise<boolean> {
    if (!this.remote || this.closed) return Promise.resolve(false)
    this.running ??= this.exchange(this.remote).finally(() => {
      this.running = null
    })
    return this.running
  }

  private async exchange(remote: Remote) {
    this.status = 'syncing'
    this.changed()
    try {
      const pulled = await remote.pull()
      if (this.closed) return false
      this.merge(pulled.map((r) => ({ ...r, dirty: false })))
      this.changed()
      // Challenge items go last and separately: if the database hasn't been updated
      // to accept them yet, spots and shoots still sync.
      const waiting = () => {
        const all = Object.values(this.rows).filter((r) => r.dirty)
        const main = all.filter((r) => r.kind !== 'challenge')
        return main.length ? main : all
      }
      let dirty = waiting()
      while (dirty.length) {
        await remote.push(dirty)
        if (this.closed) return false
        const next = { ...this.rows }
        // An edit made during the upload has a newer stamp and stays unsynced.
        for (const r of dirty) if (next[keyOf(r)].updatedAt === r.updatedAt) next[keyOf(r)] = { ...r, dirty: false }
        this.rows = next
        this.save()
        dirty = waiting()
      }
      this.status = 'synced'
      this.changed()
      return true
    } catch (err) {
      console.warn('Sync failed', err)
      this.status = 'failed'
      this.changed()
      return false
    }
  }

  /** Moves items saved while signed out into this account. */
  adopt(guest: Library) {
    const moving = Object.values(guest.rows).filter((r) => !r.deleted)
    if (!moving.length) return
    this.merge(moving.map((r) => ({ ...r, dirty: true })))
    if (this.full) return // keep the guest copies if they couldn't be stored here
    guest.rows = {}
    guest.save()
    guest.changed()
    this.changed()
  }

  /** Clears this account's copy from the device. */
  forget() {
    this.closed = true
    clearTimeout(this.timer)
    localStorage.removeItem(PREFIX + this.owner)
  }

  static isKeyOf(key: string | null, owner: string) {
    return key === PREFIX + owner
  }
}
