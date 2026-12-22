import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { FeatureCollection } from 'geojson'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { destination, type LatLng } from '../lib/sun'
import type { Spot } from '../lib/store'

// Vite needs to be told where MapLibre's background worker lives.
maplibregl.setWorkerUrl(workerUrl)

export type Ray = { bearing: number; color: string; faint?: boolean }
export type BaseMap = 'streets' | 'satellite' | 'dark'

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services'
const STYLES: Record<BaseMap, string | maplibregl.StyleSpecification> = {
  streets: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
  satellite: {
    version: 8,
    sources: {
      imagery: {
        type: 'raster', tileSize: 256, maxzoom: 19, tiles: [`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`],
        attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
      },
      labels: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: [`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`] },
    },
    layers: [
      { id: 'imagery', type: 'raster', source: 'imagery' },
      { id: 'labels', type: 'raster', source: 'labels' },
    ],
  },
}

type Props = {
  selected: LatLng
  spots: Spot[]
  activeId: string | null
  rays: Ray[]
  base: BaseMap
  terrain: boolean
  /** A new object moves the map there. */
  flyTo: LatLng | null
  padding: { bottom: number; left: number }
  /** Drawn on the ground around the selected point. */
  children: ReactNode
  onPick: (p: LatLng) => void
  onSpotClick: (s: Spot) => void
}

function rayData(p: LatLng, rays: Ray[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: rays.map((r) => ({
      type: 'Feature',
      properties: { color: r.color, opacity: r.faint ? 0.3 : 1 },
      geometry: { type: 'LineString', coordinates: [[p.lng, p.lat], destination(p, r.bearing, 15)] },
    })),
  }
}

export default function MapView(props: Props) {
  const { selected, spots, activeId, rays, base, terrain, flyTo, padding, children, onSpotClick } = props
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const pin = useRef<maplibregl.Marker | null>(null)
  const shownBase = useRef(base)
  const pinEl = useMemo(() => {
    const d = document.createElement('div')
    d.className = 'dial-anchor'
    return d
  }, [])

  // Latest props for map callbacks that are registered once.
  const latest = useRef(props)
  useEffect(() => {
    latest.current = props
  })

  useEffect(() => {
    const now = latest.current
    const m = new maplibregl.Map({
      container: el.current!,
      style: STYLES[now.base],
      center: [now.selected.lng, now.selected.lat],
      zoom: 13.5,
      maxPitch: 75,
      attributionControl: { compact: true },
    })
    m.setPadding({ top: 60, right: 0, ...now.padding })
    // Runs for the first style and again each time the base map is switched.
    m.on('style.load', () => {
      const { selected: p, rays: r, terrain: t } = latest.current
      m.addSource('rays', { type: 'geojson', data: rayData(p, r) })
      m.addLayer({
        id: 'rays-casing', type: 'line', source: 'rays', layout: { 'line-cap': 'round' },
        paint: { 'line-color': '#0b1026', 'line-width': 5, 'line-opacity': ['*', 0.45, ['get', 'opacity']] },
      })
      m.addLayer({
        id: 'rays', type: 'line', source: 'rays', layout: { 'line-cap': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': 2.5, 'line-opacity': ['get', 'opacity'] },
      })
      applyTerrain(m, t)
    })
    m.on('click', (e) => latest.current.onPick({ lat: e.lngLat.lat, lng: e.lngLat.wrap().lng }))
    pin.current = new maplibregl.Marker({ element: pinEl, pitchAlignment: 'map', rotationAlignment: 'map', opacityWhenCovered: '1' })
      .setLngLat([now.selected.lng, now.selected.lat])
      .addTo(m)
    map.current = m
    shownBase.current = now.base
    return () => {
      m.remove()
      map.current = null
    }
  }, [pinEl])

  useEffect(() => {
    if (shownBase.current === base) return
    shownBase.current = base
    map.current?.setStyle(STYLES[base], { diff: false })
  }, [base])

  useEffect(() => {
    const m = map.current
    if (!m?.getSource('rays')) return // style.load will apply it
    applyTerrain(m, terrain)
    m.easeTo({ pitch: terrain ? 62 : 0, duration: 900 })
  }, [terrain])

  useEffect(() => {
    pin.current?.setLngLat([selected.lng, selected.lat])
    map.current?.getSource<maplibregl.GeoJSONSource>('rays')?.setData(rayData(selected, rays))
  }, [selected, rays])

  useEffect(() => {
    const m = map.current
    if (!m) return
    const markers = spots.map((s) => {
      const dot = document.createElement('button')
      dot.className = s.id === activeId ? 'spot-dot on' : 'spot-dot'
      dot.setAttribute('aria-label', s.name)
      const name = document.createElement('span')
      name.textContent = s.name
      dot.append(name)
      dot.addEventListener('click', (ev) => {
        ev.stopPropagation()
        onSpotClick(s)
      })
      return new maplibregl.Marker({ element: dot }).setLngLat([s.lng, s.lat]).addTo(m)
    })
    return () => markers.forEach((k) => k.remove())
    // onSpotClick only calls state setters, so an older copy behaves the same.
  }, [spots, activeId]) // oxlint-disable-line react-hooks/exhaustive-deps

  const { bottom, left } = padding
  useEffect(() => {
    map.current?.easeTo({ padding: { top: 60, right: 0, bottom, left }, duration: 300 })
  }, [bottom, left])

  useEffect(() => {
    const m = map.current
    if (flyTo && m) m.flyTo({ center: [flyTo.lng, flyTo.lat], zoom: Math.max(m.getZoom(), 13), padding: { top: 60, right: 0, ...latest.current.padding } })
  }, [flyTo])

  return (
    <>
      <div ref={el} className="map" />
      {createPortal(children, pinEl)}
    </>
  )
}

function applyTerrain(m: maplibregl.Map, on: boolean) {
  if (!on) {
    m.setTerrain(null)
    if (m.getLayer('hills')) m.removeLayer('hills')
    return
  }
  for (const id of ['dem', 'dem-shade']) {
    if (!m.getSource(id)) {
      m.addSource(id, {
        type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 14,
        tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
        attribution: 'Terrain: Mapzen, USGS, SRTM',
      })
    }
  }
  if (!m.getLayer('hills')) {
    m.addLayer({ id: 'hills', type: 'hillshade', source: 'dem-shade', paint: { 'hillshade-exaggeration': 0.35 } }, 'rays-casing')
  }
  m.setTerrain({ source: 'dem', exaggeration: 1.2 })
}
