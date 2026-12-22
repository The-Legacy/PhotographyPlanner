// Wall-clock helpers for the time zone of the place being viewed, which is
// often not the time zone of the phone.

export const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone

const cache = new Map<string, Intl.DateTimeFormat>()
function partsFormatter(tz: string) {
  let f = cache.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    })
    cache.set(tz, f)
  }
  return f
}

function wall(d: Date, tz: string) {
  const p: Record<string, string> = {}
  for (const { type, value } of partsFormatter(tz).formatToParts(d)) p[type] = value
  return p
}

export const isoIn = (d: Date, tz: string) => {
  const p = wall(d, tz)
  return `${p.year}-${p.month}-${p.day}`
}

export const minutesIn = (d: Date, tz: string) => {
  const p = wall(d, tz)
  return Number(p.hour) * 60 + Number(p.minute)
}

/** Minutes the zone is ahead of UTC at that instant. */
export function offsetAt(d: Date, tz: string) {
  const p = wall(d, tz)
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute)
  return Math.round((asUtc - d.getTime()) / 60000)
}

/** The instant when clocks in `tz` read `iso` plus `minutes` past midnight. */
export function zoned(iso: string, minutes: number, tz: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const utc = Date.UTC(y, m - 1, d, 0, minutes)
  // Second pass settles the hours around a daylight-saving change.
  const first = utc - offsetAt(new Date(utc), tz) * 60000
  return new Date(utc - offsetAt(new Date(first), tz) * 60000)
}

export function addDays(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

export const fmtTime = (d: Date | null, tz: string) =>
  d ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: tz }) : 'None'

export const fmtDay = (d: Date, tz: string) =>
  d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', timeZone: tz })

export function fmtSpan(ms: number) {
  const min = Math.max(0, Math.round(ms / 60000))
  if (min < 60) return `${min} min`
  return min % 60 ? `${Math.floor(min / 60)} hr ${min % 60} min` : `${min / 60} hr`
}
