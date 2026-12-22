import { useCallback, useEffect, useRef, useState } from 'react'
import type { LatLng } from './sun.ts'

/** A Wikimedia Commons photo. Its licence requires the credit to be shown with it. */
export type Photo = { id: number; title: string; thumb: string; large: string; page: string; credit: string; license: string; licenseUrl: string; ratio: number; lat: number; lng: number }

export const THEMES = [
  ['', 'All'], ['sunset OR sunrise', 'Sunset'], ['night', 'Night'], ['river OR lake OR beach OR waterfall', 'Water'], ['snow OR winter', 'Winter'],
] as const

type Page = {
  pageid: number; index: number; title: string
  coordinates?: { lat: number; lon: number }[]
  imageinfo?: { thumburl: string; url: string; descriptionurl: string; width: number; height: number; extmetadata?: Record<string, { value: string } | undefined> }[]
}

const API = 'https://commons.wikimedia.org/w/api.php'
const COUNT = 30

// Credits arrive as HTML. A parsed document never runs scripts; only its text is used.
const plain = (html = '') => (new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '').replace(/\s+/g, ' ').trim()
const https = (u = '') => (/^https?:\/\//.test(u) ? u.replace(/^http:/, 'https:') : '')

function toPhoto(p: Page): Photo[] {
  const info = p.imageinfo?.[0]
  const c = p.coordinates?.[0]
  if (!info?.thumburl || !c || Math.max(info.width, info.height) < 1000) return []
  const meta = info.extmetadata ?? {}
  return [{
    id: p.pageid,
    title: p.title.replace(/^File:/, '').replace(/\.\w+$/, '').replace(/_/g, ' '),
    thumb: info.thumburl,
    large: info.width > 1280 ? info.thumburl.replace(/\/500px-/, '/1280px-') : info.url,
    page: info.descriptionurl,
    credit: plain(meta.Artist?.value).slice(0, 120) || 'Unknown photographer',
    license: plain(meta.LicenseShortName?.value) || 'See source',
    licenseUrl: https(meta.LicenseUrl?.value),
    ratio: info.width / info.height,
    lat: c.lat, lng: c.lon,
  }]
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function fetchPhotos(near: string, theme: string, offset: number, signal: AbortSignal) {
  const q = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', origin: '*',
    generator: 'search', gsrnamespace: '6', gsrlimit: String(COUNT), gsroffset: String(offset),
    gsrsearch: `filetype:bitmap nearcoord:15km,${near} ${theme}`.trim(),
    prop: 'imageinfo|coordinates', colimit: 'max', iiprop: 'url|size|extmetadata', iiurlwidth: '500',
    iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl',
  })
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${API}?${q}`, { signal })
    if (!res.ok) throw new Error(String(res.status))
    const json = await res.json()
    if (json.error) {
      // Commons limits simultaneous searches; a short wait usually clears it.
      if (attempt < 2 && json.error.code === 'cirrussearch-too-busy-error') {
        await pause(700 * (attempt + 1))
        signal.throwIfAborted()
        continue
      }
      throw new Error(json.error.code)
    }
    const pages = ((json.query?.pages ?? []) as Page[]).sort((a, b) => a.index - b.index)
    return { photos: pages.flatMap(toPhoto), next: (json.continue?.gsroffset as number | undefined) ?? null }
  }
}

/** Photos taken within 15 km, highest rated first. */
export function usePhotos(place: LatLng, theme: string) {
  const near = `${place.lat.toFixed(3)},${place.lng.toFixed(3)}`
  const key = `${near}|${theme}`
  const [state, setState] = useState<{ key: string; photos: Photo[]; next: number | null; failed: boolean }>({ key: '', photos: [], next: null, failed: false })
  const [tries, setTries] = useState(0)
  const [busy, setBusy] = useState(false)
  const ctl = useRef<AbortController | null>(null)

  useEffect(() => {
    const c = new AbortController()
    ctl.current = c
    // Waits a moment so tapping around the map doesn't search every point.
    const wait = setTimeout(() => {
      fetchPhotos(near, theme, 0, c.signal).then(
        (r) => setState({ key, ...r, failed: false }),
        () => !c.signal.aborted && setState({ key, photos: [], next: null, failed: true }),
      )
    }, 300)
    return () => {
      clearTimeout(wait)
      c.abort()
    }
  }, [key, near, theme, tries])

  const { next } = state
  const more = useCallback(async () => {
    const signal = ctl.current?.signal
    if (next === null || !signal) return
    setBusy(true)
    try {
      const r = await fetchPhotos(near, theme, next, signal)
      setState((s) => {
        if (s.key !== key) return s
        const have = new Set(s.photos.map((p) => p.id))
        return { ...s, photos: [...s.photos, ...r.photos.filter((p) => !have.has(p.id))], next: r.next }
      })
    } catch {
      // The button stays, so it can be pressed again.
    }
    setBusy(false)
  }, [key, near, theme, next])

  const ready = state.key === key
  return {
    photos: ready ? state.photos : [], loading: !ready, failed: ready && state.failed, hasMore: ready && next !== null, busy, more,
    retry: () => { setState((s) => ({ ...s, key: '' })); setTries((n) => n + 1) },
  }
}
