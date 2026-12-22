import { useEffect, useState } from 'react'
import type { LatLng } from './sun'

export type Hit = LatLng & { name: string; detail: string }
type Feature = { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> }

const toHit = (f: Feature): Hit => {
  const p = f.properties
  const street = [p.housenumber, p.street].filter(Boolean).join(' ')
  const name = p.name || street || p.city || p.county || 'Unnamed place'
  const detail = [p.city, p.state, p.country].filter((x) => x && x !== name).join(', ')
  return { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], name, detail }
}

// Landmarks and landscape features make good spot names; the nearest shop or flat doesn't.
const areaName = (f: Feature) => {
  const p = f.properties
  const landmark = ['natural', 'place', 'leisure', 'historic', 'waterway', 'man_made', 'highway'].includes(p.osm_key ?? '') || p.osm_value === 'attraction' || p.osm_value === 'viewpoint'
  return (landmark && p.name) || p.street || p.locality || p.city || toHit(f).name
}

export function parseCoords(q: string): Hit | null {
  const m = q.trim().match(/^(-?\d{1,2}(?:\.\d+)?)[,\s]+(-?\d{1,3}(?:\.\d+)?)$/)
  if (!m || Math.abs(+m[1]) > 85 || Math.abs(+m[2]) > 180) return null
  return { lat: +m[1], lng: +m[2], name: `${m[1]}, ${m[2]}`, detail: 'Coordinates' }
}

export async function search(q: string, near: LatLng, signal: AbortSignal): Promise<Hit[]> {
  try {
    return await searchPhoton(q, near, signal)
  } catch (err) {
    if (signal.aborted) throw err
    return searchBackup(q, signal)
  }
}

/** Towns, parks and peaks only, but it covers for Photon when that's down. */
async function searchBackup(q: string, signal: AbortSignal): Promise<Hit[]> {
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6`, { signal })
  if (!res.ok) throw new Error(String(res.status))
  type Result = { name: string; latitude: number; longitude: number; admin1?: string; country?: string }
  return (((await res.json()).results ?? []) as Result[]).map((r) => ({
    lat: r.latitude, lng: r.longitude, name: r.name, detail: [r.admin1, r.country].filter(Boolean).join(', '),
  }))
}

async function searchPhoton(q: string, near: LatLng, signal: AbortSignal): Promise<Hit[]> {
  const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&lat=${near.lat.toFixed(1)}&lon=${near.lng.toFixed(1)}`, { signal })
  if (!res.ok) throw new Error(String(res.status))
  return ((await res.json()).features as Feature[]).map(toHit)
}

/** Nearest place name, or null while unknown. */
export function usePlaceName(p: LatLng) {
  const key = `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`
  const [found, setFound] = useState({ key: '', name: '' })
  useEffect(() => {
    const ctl = new AbortController()
    const wait = setTimeout(async () => {
      const [lat, lon] = key.split(',')
      try {
        const res = await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}`, { signal: ctl.signal })
        const f = (await res.json()).features?.[0] as Feature | undefined
        if (f) setFound({ key, name: areaName(f) })
      } catch {
        // Offline or no match: the coordinates are shown instead.
      }
    }, 400)
    return () => {
      clearTimeout(wait)
      ctl.abort()
    }
  }, [key])
  return found.key === key ? found.name : null
}
