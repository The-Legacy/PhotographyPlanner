import { useEffect, useState } from 'react'
import type { LatLng } from './sun'
import { deviceTz } from './time'

type Series = Record<'cloud_cover' | 'cloud_cover_low' | 'cloud_cover_mid' | 'cloud_cover_high' | 'precipitation_probability' | 'temperature_2m' | 'wind_speed_10m', (number | null)[]>
export type Forecast = { tz: string; savedAt: number; hourly: Series & { time: number[] } }
export type Hour = { cloud: number; low: number; mid: number; high: number; rain: number; temp: number; wind: number }

export const imperial = navigator.language.endsWith('-US')
const FIELDS = 'cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation_probability,temperature_2m,wind_speed_10m'
const STORE = 'photo-spots:weather:v1'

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
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&hourly=${FIELDS}&timezone=auto&timeformat=unixtime&forecast_days=16${units}`,
      { signal },
    )
    if (!res.ok) throw new Error(String(res.status))
    const json = await res.json()
    const fresh: Forecast = { tz: json.timezone, hourly: json.hourly, savedAt: Date.now() }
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

/** Forecast and time zone for a place. `status` tells loading from unavailable. */
export function useWeather(p: LatLng) {
  const key = `${p.lat.toFixed(2)},${p.lng.toFixed(2)}`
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
    rain: n(h.precipitation_probability), temp: n(h.temperature_2m), wind: n(h.wind_speed_10m),
  }
}

/** Rule of thumb: mid and high cloud catches colour, low cloud blocks the sun. */
export function outlook(h: Hour): { text: string; good: boolean } {
  const canvas = Math.max(h.mid, h.high)
  if (h.rain >= 60) return { text: 'Rain likely', good: false }
  if (h.low >= 70) return { text: 'Low cloud may block the sun', good: false }
  if (h.low < 40 && canvas >= 25 && canvas <= 80) return { text: 'Good chance of color', good: true }
  if (h.cloud < 20) return { text: 'Clear sky', good: true }
  if (h.cloud > 85) return { text: 'Overcast, soft light', good: false }
  return { text: 'Mixed cloud', good: false }
}
