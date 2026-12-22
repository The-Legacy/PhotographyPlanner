import * as SunCalc from 'suncalc'
import { addDays, offsetAt, zoned } from './time.ts'

// Blue hour: sun from -6° to -4°. Golden hour: -4° to +6°. SunCalc already
// knows -6° and +6°; this adds the boundary between them.
SunCalc.addTime(-4, 'blueHourEnd', 'blueHourStart')

export type LatLng = { lat: number; lng: number }
export type Sky = { bearing: number; altitude: number }
export type Phase = 'night' | 'blue' | 'golden' | 'day'
export type LightWindow = { id: string; label: string; kind: 'blue' | 'golden'; start: Date; end: Date }

export const middle = (w: LightWindow) => new Date((w.start.getTime() + w.end.getTime()) / 2)

export const COLORS = {
  sunrise: '#f79a1e',
  sunset: '#e5484d',
  sun: '#ffce3a',
  moon: '#86aef0',
  core: '#c79bff',
}

// Custom times are loosely typed by SunCalc; missing events become null.
const valid = (d: unknown) => (d instanceof Date && !Number.isNaN(d.getTime()) ? d : null)

export const sunAt = (t: Date, p: LatLng): Sky => {
  const s = SunCalc.getPosition(t, p.lat, p.lng)
  return { bearing: s.azimuth, altitude: s.altitude }
}
export const moonAt = (t: Date, p: LatLng): Sky => {
  const s = SunCalc.getMoonPosition(t, p.lat, p.lng)
  return { bearing: s.azimuth, altitude: s.altitude }
}

const rad = Math.PI / 180

/** Position of the Milky Way's bright core (Sagittarius A*). */
export function coreAt(t: Date, p: LatLng): Sky {
  const days = t.getTime() / 86400000 + 2440587.5 - 2451545
  const H = (280.46061837 + 360.98564736629 * days + p.lng - 266.417) * rad
  const dec = -29.008 * rad
  const lat = p.lat * rad
  const altitude = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H)) / rad
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat)) / rad
  return { bearing: (az + 540) % 360, altitude }
}

/**
 * Sun altitude without atmospheric refraction. Light windows are defined by this
 * one; `sunAt` gives the apparent altitude, up to half a degree higher.
 */
function trueAltitude(t: Date, p: LatLng) {
  const a = sunAt(t, p).altitude
  return a < 0.484 ? a - 0.484 : a - 1 / 60 / Math.tan((a + 7.31 / (a + 4.4)) * rad)
}

export function phaseAt(t: Date, p: LatLng): Phase {
  const a = trueAltitude(t, p)
  return a < -6 ? 'night' : a < -4 ? 'blue' : a < 6 ? 'golden' : 'day'
}

/** Everything about one calendar day at a place, on that place's own clock. */
export function getDay(iso: string, p: LatLng, tz: string) {
  const noon = zoned(iso, 720, tz)
  const offset = offsetAt(noon, tz)
  const t = SunCalc.getTimes(noon, p.lat, p.lng, 0, offset)
  const m = SunCalc.getMoonTimes(noon, p.lat, p.lng, offset)
  const lit = SunCalc.getMoonIllumination(noon)

  const windows: LightWindow[] = []
  const push = (id: string, label: string, kind: 'blue' | 'golden', a: unknown, b: unknown) => {
    const start = valid(a)
    const end = valid(b)
    if (start && end && end > start) windows.push({ id, label, kind, start, end })
  }
  // Far north or south the sun can stay low, so one window spans midday.
  if (t.blueHourEnd || t.blueHourStart) {
    push('am-blue', 'Blue hour', 'blue', t.dawn, t.blueHourEnd)
    if (t.goldenHourEnd || t.goldenHour) {
      push('am-gold', 'Golden hour', 'golden', t.blueHourEnd, t.goldenHourEnd)
      push('pm-gold', 'Golden hour', 'golden', t.goldenHour, t.blueHourStart)
    } else push('mid-gold', 'Golden hour', 'golden', t.blueHourEnd, t.blueHourStart)
    push('pm-blue', 'Blue hour', 'blue', t.blueHourStart, t.dusk)
  } else push('mid-blue', 'Blue hour', 'blue', t.dawn, t.dusk)

  return {
    windows,
    sunrise: valid(t.sunrise),
    sunset: valid(t.sunset),
    noon: t.solarNoon,
    moon: { rise: valid(m.rise), set: valid(m.set), fraction: lit.fraction, phase: lit.phase, name: moonName(lit.phase) },
  }
}
export type Day = ReturnType<typeof getDay>

/** A useful moment to open a day at: evening golden hour, or noon where there isn't one. */
export function lightOn(iso: string, p: LatLng, tz: string) {
  return getDay(iso, p, tz).windows.find((w) => w.id === 'pm-gold')?.start ?? zoned(iso, 720, tz)
}

/** The night that begins on the evening of `iso`, noon to noon. */
export function getNight(iso: string, p: LatLng, tz: string) {
  const start = zoned(iso, 720, tz).getTime()
  const end = zoned(addDays(iso, 1), 720, tz).getTime()
  const darkTimes: Date[] = []
  const samples: { t: Date; sky: Sky; moonUp: boolean }[] = []
  for (let ms = start; ms <= end; ms += 5 * 60000) {
    const t = new Date(ms)
    if (trueAltitude(t, p) >= -18) continue
    darkTimes.push(t)
    const sky = coreAt(t, p)
    if (sky.altitude >= 10) samples.push({ t, sky, moonUp: moonAt(t, p).altitude > 0 })
  }
  const fraction = SunCalc.getMoonIllumination(new Date((start + end) / 2)).fraction
  const dark = darkTimes.length ? { start: darkTimes[0], end: darkTimes[darkTimes.length - 1] } : null
  if (!samples.length) return { dark, core: null, moonShare: 0, fraction }
  const best = samples.reduce((a, b) => (b.sky.altitude > a.sky.altitude ? b : a))
  return {
    dark,
    core: { start: samples[0].t, end: samples[samples.length - 1].t, peak: best.t, peakSky: best.sky },
    moonShare: samples.filter((x) => x.moonUp).length / samples.length,
    fraction,
  }
}
export type Night = ReturnType<typeof getNight>

export function destination(p: LatLng, bearing: number, km: number): [number, number] {
  const d = km / 6371
  const b = bearing * rad
  const lat1 = p.lat * rad
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b))
  const lng2 = p.lng * rad + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2))
  return [lng2 / rad, lat2 / rad]
}

const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
export const compass = (b: number) => DIRS[Math.round(b / 22.5) % 16]

function moonName(phase: number) {
  if (phase < 0.03 || phase > 0.97) return 'New moon'
  if (phase < 0.22) return 'Waxing crescent'
  if (phase < 0.28) return 'First quarter'
  if (phase < 0.47) return 'Waxing gibbous'
  if (phase < 0.53) return 'Full moon'
  if (phase < 0.72) return 'Waning gibbous'
  if (phase < 0.78) return 'Last quarter'
  return 'Waning crescent'
}

// Sky colour near the horizon for a given sun altitude.
const SKY: [number, number[]][] = [
  [-18, [11, 16, 38]], [-12, [22, 34, 77]], [-6, [40, 76, 160]], [-3.5, [126, 112, 170]],
  [-1, [224, 121, 90]], [2, [243, 165, 80]], [6, [244, 200, 140]], [13, [160, 200, 226]], [45, [96, 164, 214]],
]
export function skyColor(alt: number) {
  if (alt <= SKY[0][0]) return `rgb(${SKY[0][1].join()})`
  for (let i = 1; i < SKY.length; i++) {
    const [a1, c1] = SKY[i]
    if (alt > a1) continue
    const [a0, c0] = SKY[i - 1]
    const k = (alt - a0) / (a1 - a0)
    return `rgb(${c0.map((v, j) => Math.round(v + (c1[j] - v) * k)).join()})`
  }
  return `rgb(${SKY[SKY.length - 1][1].join()})`
}
