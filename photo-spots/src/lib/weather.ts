import { useEffect, useMemo, useState } from 'react'
import type { LatLng } from './sun'
import { deviceTz, isoIn } from './time'

type Series = Record<'cloud_cover' | 'cloud_cover_low' | 'cloud_cover_mid' | 'cloud_cover_high' | 'precipitation_probability' | 'temperature_2m' | 'wind_speed_10m' | 'weather_code', (number | null)[]>
type Days = Record<'time' | 'weather_code' | 'temperature_2m_max' | 'temperature_2m_min' | 'precipitation_probability_max', (number | null)[]>
export type Forecast = { tz: string; savedAt: number; hourly: Series & { time: number[] }; daily: Days }
export type Hour = { cloud: number; low: number; mid: number; high: number; rain: number; temp: number; wind: number; code: number }
export type DayForecast = { iso: string; noon: Date; code: number; min: number; max: number; rain: number }
export type Condition = { text: string; icon: 'clear' | 'partly' | 'cloud' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm' }

export const imperial = navigator.language.endsWith('-US')
const FIELDS = 'cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation_probability,temperature_2m,wind_speed_10m,weather_code'
const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
const STORE = 'photo-spots:weather:v2'

function readCache(): Record<string, Forecast> {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '{}')
  } catch {
    return {}
  }
}

async function load(key: string, signal: AbortSignal): Promise<Forecast | null> {
  const cached = readCache()[key]
  if (cached && Date.now() - cached.savedAt < 3600_000) return cached
  const [lat, lng] = key.split(',')
  const units = imperial ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : ''
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&hourly=${FIELDS}&daily=${DAILY}&timezone=auto&timeformat=unixtime&forecast_days=16${units}`,
      { signal },
    )
    if (!res.ok) throw new Error(String(res.status))
    const json = await res.json()
    const fresh: Forecast = { tz: json.timezone, hourly: json.hourly, daily: json.daily, savedAt: Date.now() }
    const recent = Object.entries({ ...readCache(), [key]: fresh }).sort((a, b) => b[1].savedAt - a[1].savedAt).slice(0, 25)
    try {
      localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(recent)))
    } catch {
      // Storage full: the forecast still works for this session.
    }
    return fresh
  } catch (err) {
    if (signal.aborted) throw err
    return cached ?? null // offline: an older forecast still carries the time zone
  }
}

const keyOf = (p: LatLng) => `${p.lat.toFixed(2)},${p.lng.toFixed(2)}`

/** Forecasts for several places. `get` gives undefined while loading, null if unavailable. */
export function useForecasts(places: LatLng[]) {
  const keys = [...new Set(places.map(keyOf))].join(';')
  const [found, setFound] = useState<Record<string, Forecast | null>>({})
  useEffect(() => {
    if (!keys) return
    const ctl = new AbortController()
    for (const k of keys.split(';')) load(k, ctl.signal).then((f) => setFound((all) => ({ ...all, [k]: f })), () => {})
    return () => ctl.abort()
  }, [keys])
  return useMemo(() => ({ get: (p: LatLng): Forecast | null | undefined => found[keyOf(p)] }), [found])
}

/** Forecast and time zone for a place. `status` tells loading from unavailable. */
export function useWeather(p: LatLng) {
  const key = keyOf(p)
  const [state, setState] = useState<{ key: string; data: Forecast | null }>(() => ({ key: '', data: readCache()[key] ?? null }))
  useEffect(() => {
    const ctl = new AbortController()
    load(key, ctl.signal).then((data) => setState({ key, data }), () => {})
    return () => ctl.abort()
  }, [key])
  const current = state.key === key
  return {
    forecast: current ? state.data : null,
    status: !current ? 'loading' : state.data ? 'ready' : 'unavailable',
    tz: state.data?.tz ?? deviceTz,
  } as const
}

export function hourAt(f: Forecast | null, t: Date): Hour | null {
  if (!f) return null
  const i = Math.round((t.getTime() / 1000 - f.hourly.time[0]) / 3600)
  const h = f.hourly
  if (i < 0 || i >= h.time.length || h.cloud_cover[i] == null) return null
  const n = (s: (number | null)[]) => s[i] ?? 0
  return {
    cloud: n(h.cloud_cover), low: n(h.cloud_cover_low), mid: n(h.cloud_cover_mid), high: n(h.cloud_cover_high),
    rain: n(h.precipitation_probability), temp: n(h.temperature_2m), wind: n(h.wind_speed_10m), code: n(h.weather_code),
  }
}

/** Rule of thumb: mid and high cloud catches colour, low cloud blocks the sun. */
export function outlook(h: Hour, dark = false): { text: string; good: boolean } {
  const canvas = Math.max(h.mid, h.high)
  if (h.rain >= 60) return { text: 'Rain likely', good: false }
  if (dark) return h.cloud < 20 ? { text: 'Clear sky', good: true } : { text: h.cloud > 85 ? 'Overcast' : 'Some cloud', good: false }
  if (h.low >= 70) return { text: 'Low cloud', good: false }
  if (h.low < 40 && canvas >= 25 && canvas <= 80) return { text: 'Good for color', good: true }
  if (h.cloud < 20) return { text: 'Clear sky', good: true }
  if (h.cloud > 85) return { text: 'Overcast', good: false }
  return { text: 'Mixed cloud', good: false }
}

export function hoursFrom(f: Forecast, now: Date, count: number) {
  const start = Math.floor(now.getTime() / 3600_000) * 3600_000
  return Array.from({ length: count }, (_, i) => new Date(start + i * 3600_000))
    .flatMap((time) => {
      const h = hourAt(f, time)
      return h ? [{ time, ...h }] : []
    })
}

/** Daily forecasts from today on, dated on the place's own calendar. */
export function daysFrom(f: Forecast | null | undefined, now: Date, count: number): DayForecast[] {
  if (!f) return []
  const today = isoIn(now, f.tz)
  const d = f.daily
  return d.time.flatMap((t, i) => {
    const code = d.weather_code[i]
    const min = d.temperature_2m_min[i]
    const max = d.temperature_2m_max[i]
    if (t == null || code == null || min == null || max == null) return []
    const noon = new Date((t + 12 * 3600) * 1000)
    return [{ iso: isoIn(noon, f.tz), noon, code, min, max, rain: d.precipitation_probability_max[i] ?? 0 }]
  }).filter((x) => x.iso >= today).slice(0, count)
}

/** Plain words for the WMO weather codes the forecast uses. */
export function condition(code: number): Condition {
  if (code === 0) return { text: 'Clear', icon: 'clear' }
  if (code === 1) return { text: 'Mostly clear', icon: 'partly' }
  if (code === 2) return { text: 'Partly cloudy', icon: 'partly' }
  if (code === 45 || code === 48) return { text: 'Fog', icon: 'fog' }
  if (code >= 51 && code <= 55) return { text: 'Drizzle', icon: 'drizzle' }
  if ([56, 57, 66, 67].includes(code)) return { text: 'Freezing rain', icon: 'rain' }
  if (code === 61) return { text: 'Light rain', icon: 'rain' }
  if (code === 63) return { text: 'Rain', icon: 'rain' }
  if (code === 65) return { text: 'Heavy rain', icon: 'rain' }
  if (code === 71 || code === 77) return { text: 'Light snow', icon: 'snow' }
  if (code === 73) return { text: 'Snow', icon: 'snow' }
  if (code === 75) return { text: 'Heavy snow', icon: 'snow' }
  if (code >= 80 && code <= 82) return { text: 'Showers', icon: 'rain' }
  if (code === 85 || code === 86) return { text: 'Snow showers', icon: 'snow' }
  if (code >= 95) return { text: 'Thunderstorm', icon: 'storm' }
  return { text: 'Cloudy', icon: 'cloud' }
}
