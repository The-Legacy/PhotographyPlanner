import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import * as SunCalc from 'suncalc'

// Vite needs to be told where MapLibre's background worker lives.
maplibregl.setWorkerUrl(workerUrl)

const ANN_ARBOR = { lat: 42.2808, lng: -83.743 }

// SunCalc returns null where the sun never rises or sets that day.
const time = (d: Date | null) =>
  d ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'none'

export default function App() {
  const mapEl = useRef<HTMLDivElement>(null)
  const sun = SunCalc.getTimes(new Date(), ANN_ARBOR.lat, ANN_ARBOR.lng)

  useEffect(() => {
    const map = new maplibregl.Map({
      container: mapEl.current!,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [ANN_ARBOR.lng, ANN_ARBOR.lat],
      zoom: 13,
    })
    return () => map.remove()
  }, [])

  return (
    <main style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: '#fff', color: '#1c1c1c' }}>
      <div ref={mapEl} style={{ flex: 1 }} />
      <section style={{ padding: '20px 16px 32px', textAlign: 'left' }}>
        <div>Golden hour today</div>
        <strong style={{ fontSize: 28 }}>
          {time(sun.goldenHour)} to {time(sun.sunset)}
        </strong>
      </section>
    </main>
  )
}