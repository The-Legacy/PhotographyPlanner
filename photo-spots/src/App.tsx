import { useEffect, useMemo, useState } from 'react'
import { Bookmark, CalendarPlus, ChevronDown, ChevronUp, Layers, LocateFixed, Mountain, Navigation, Trash2 } from 'lucide-react'
import MapView, { type BaseMap, type Ray } from './components/MapView'
import Dial from './components/Dial'
import Timeline from './components/Timeline'
import SearchBar from './components/SearchBar'
import LightTab from './components/LightTab'
import NightTab from './components/NightTab'
import SpotsTab from './components/SpotsTab'
import PlansTab from './components/PlansTab'
import { COLORS, coreAt, getDay, getNight, moonAt, phaseAt, sunAt, type Day, type LatLng, type Phase } from './lib/sun'
import { KINDS, merge, newId, useStored, type Plan, type Spot } from './lib/store'
import { addDays, deviceTz, fmtDay, fmtSpan, fmtTime, isoIn, minutesIn, zoned } from './lib/time'
import { hourAt, useWeather } from './lib/weather'
import { usePlaceName } from './lib/geo'
import './App.css'

const START = { lat: 42.2808, lng: -83.743 }
const NAMES: Record<Phase, string> = { night: 'Night', blue: 'Blue hour', golden: 'Golden hour', day: 'Daylight' }
const TABS = [['light', 'Light'], ['night', 'Night'], ['spots', 'Spots'], ['plans', 'Shoots']] as const
type Tab = (typeof TABS)[number][0]
const BASES: [BaseMap, string][] = [['streets', 'Streets'], ['satellite', 'Satellite'], ['dark', 'Dark']]
const NO_SPOTS: Spot[] = []
const NO_PLANS: Plan[] = []

const wideQuery = matchMedia('(min-width: 860px)')

export default function App() {
  const [spots, setSpots] = useStored<Spot[]>('photo-spots:v1', NO_SPOTS)
  const [plans, setPlans] = useStored<Plan[]>('photo-spots:plans:v1', NO_PLANS)
  const [place, setPlace] = useStored<LatLng>('photo-spots:last:v1', START)
  const [base, setBase] = useStored<BaseMap>('photo-spots:base:v1', 'streets')
  const [spotId, setSpotId] = useState<string | null>(null)
  const [flyTo, setFlyTo] = useState<LatLng | null>(null)
  const [terrain, setTerrain] = useState(false)
  const [layersOpen, setLayersOpen] = useState(false)
  const [tab, setTab] = useState<Tab>('light')
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [wide, setWide] = useState(wideQuery.matches)
  const [now, setNow] = useState(() => new Date())
  // null follows the clock; otherwise a wall-clock moment at the chosen place.
  const [when, setWhen] = useState<{ iso: string; minutes: number } | null>(null)

  useEffect(() => {
    const tick = () => setNow(new Date())
    const id = setInterval(tick, 20_000)
    document.addEventListener('visibilitychange', tick)
    const resize = () => setWide(wideQuery.matches)
    wideQuery.addEventListener('change', resize)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
      wideQuery.removeEventListener('change', resize)
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 5000)
    return () => clearTimeout(id)
  }, [notice])

  const { forecast, status, tz } = useWeather(place)
  const placeName = usePlaceName(place)
  const spot = spots.find((s) => s.id === spotId) ?? null
  const coords = `${place.lat.toFixed(4)}, ${place.lng.toFixed(4)}`
  const title = spot?.name || placeName || coords

  const iso = when?.iso ?? isoIn(now, tz)
  const minutes = when?.minutes ?? minutesIn(now, tz)
  const at = useMemo(() => zoned(iso, minutes, tz), [iso, minutes, tz])

  const day = useMemo(() => getDay(iso, place, tz), [iso, place, tz])
  const tomorrow = useMemo(() => getDay(addDays(iso, 1), place, tz), [iso, place, tz])
  const night = useMemo(() => getNight(iso, place, tz), [iso, place, tz])
  const { sunPath, moonPath, hours } = useMemo(() => {
    const steps = Array.from({ length: 97 }, (_, i) => zoned(iso, i * 15, tz))
    return {
      sunPath: steps.map((t) => sunAt(t, place)),
      moonPath: steps.map((t) => moonAt(t, place)),
      hours: steps.filter((_, i) => i % 4 === 2),
    }
  }, [iso, place, tz])
  const clouds = useMemo(() => hours.map((t) => hourAt(forecast, t)?.cloud ?? null), [hours, forecast])

  const { sun, moon, core } = useMemo(() => ({ sun: sunAt(at, place), moon: moonAt(at, place), core: coreAt(at, place) }), [at, place])
  const phase = phaseAt(at, place)
  const showCore = sun.altitude < -12 && core.altitude > 0
  const sunrise = day.sunrise && sunAt(day.sunrise, place).bearing
  const sunset = day.sunset && sunAt(day.sunset, place).bearing

  const rays = useMemo(() => {
    const r: Ray[] = []
    if (sunrise !== null) r.push({ bearing: sunrise, color: COLORS.sunrise })
    if (sunset !== null) r.push({ bearing: sunset, color: COLORS.sunset })
    if (moon.altitude > 0) r.push({ bearing: moon.bearing, color: COLORS.moon })
    if (showCore) r.push({ bearing: core.bearing, color: COLORS.core })
    if (sun.altitude > -6) r.push({ bearing: sun.bearing, color: COLORS.sun, faint: sun.altitude < 0 })
    return r
  }, [sunrise, sunset, sun, moon, core, showCore])

  useEffect(() => {
    document.documentElement.dataset.phase = phase
  }, [phase])

  const jump = (t: Date) => setWhen({ iso: isoIn(t, tz), minutes: minutesIn(t, tz) })
  const go = (p: LatLng, id: string | null = null) => {
    const next = { lat: p.lat, lng: p.lng }
    setPlace(next)
    setSpotId(id)
    setFlyTo(next)
  }

  const locate = () => {
    if (!window.isSecureContext) return setNotice('Finding your location needs the https version of the app.')
    navigator.geolocation.getCurrentPosition(
      (g) => go({ lat: g.coords.latitude, lng: g.coords.longitude }),
      (e) => setNotice(e.code === 1 ? 'Location is turned off for this app. You can allow it in your browser settings.' : 'Couldn’t get your location. Try again in the open.'),
      { enableHighAccuracy: true, timeout: 12_000 },
    )
  }

  const saveSpot = () => {
    const s: Spot = { id: newId(), name: placeName ?? 'New spot', notes: '', ...place, createdAt: Date.now() }
    setSpots((all) => [s, ...all])
    setSpotId(s.id)
    setTab('spots')
    setOpen(true)
  }
  const editSpot = (patch: Partial<Spot>) => setSpots((all) => all.map((s) => (s.id === spotId ? { ...s, ...patch } : s)))
  const planShoot = () => {
    setPlans((all) => [...all, { id: newId(), name: title, ...place, at: at.getTime(), tz, spotId: spotId ?? undefined }])
    setTab('plans')
    setOpen(true)
  }

  const expanded = open || wide
  return (
    <main className="app">
      <MapView
        selected={place} spots={spots} activeId={spotId} rays={rays} base={base} terrain={terrain} flyTo={flyTo}
        padding={wide ? { bottom: 0, left: 420 } : { bottom: 300, left: 0 }}
        onPick={(p) => { setPlace(p); setSpotId(null); setLayersOpen(false) }}
        onSpotClick={(s) => go(s, s.id)}
      >
        <Dial sunPath={sunPath} moonPath={moonPath} sun={sun} moon={moon} core={showCore ? core : null} sunrise={sunrise} sunset={sunset} />
      </MapView>

      <SearchBar near={place} onPick={(h) => go(h)} />

      <div className="tools">
        <button onClick={() => setLayersOpen((o) => !o)} aria-label="Map type" aria-expanded={layersOpen}><Layers size={20} /></button>
        <button onClick={() => setTerrain((t) => !t)} aria-label="3D terrain" aria-pressed={terrain}><Mountain size={20} /></button>
        <button onClick={locate} aria-label="Go to my location"><LocateFixed size={20} /></button>
        {layersOpen && (
          <div className="layers">
            {BASES.map(([id, label]) => (
              <button key={id} aria-pressed={base === id} onClick={() => { setBase(id); setLayersOpen(false) }}>{label}</button>
            ))}
          </div>
        )}
      </div>

      {notice && <p className="notice" role="status">{notice}</p>}

      <section className={expanded ? 'panel open' : 'panel'} aria-label="Light planner">
        {!wide && (
          <button className="handle" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? 'Show less' : 'Show more'}>
            {open ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
          </button>
        )}

        <header className="head">
          <div className="head-row">
            <h1>{title}</h1>
            <span className="when">
              <label className="date">
                {fmtDay(at, tz)}
                <input type="date" value={iso} aria-label="Date" onClick={(e) => { try { e.currentTarget.showPicker() } catch { /* opens natively */ } }}
                  onChange={(e) => e.target.value && setWhen({ iso: e.target.value, minutes })} />
              </label>
              {when && <button className="now" onClick={() => { setNow(new Date()); setWhen(null) }}>Now</button>}
            </span>
          </div>
          <div className="clock">
            <time dateTime={at.toISOString()}>{fmtTime(at, tz)}</time>
            <p><b>{NAMES[phase]}</b><span>{nextLight(at, day, tomorrow, tz)}</span></p>
          </div>
        </header>

        <Timeline
          sunPath={sunPath} moonPath={moonPath} clouds={clouds} minutes={minutes} timeText={fmtTime(at, tz)} altitude={sun.altitude}
          onScrub={(m) => setWhen({ iso, minutes: m })}
        />

        <div className="actions main-actions">
          {!spot && <button className="primary" onClick={saveSpot}><Bookmark size={16} /> Save spot</button>}
          <button className={spot ? 'primary' : ''} onClick={planShoot}><CalendarPlus size={16} /> Plan shoot</button>
          <a href={`https://maps.apple.com/?daddr=${place.lat},${place.lng}`} target="_blank" rel="noreferrer"><Navigation size={16} /> Directions</a>
        </div>

        <nav className="tabs">
          {TABS.map(([id, label]) => (
            <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); setOpen(true) }}>{label}</button>
          ))}
        </nav>

        {expanded && (
          <div className="body" key={tab}>
            {tab === 'light' && <LightTab {...{ day, place, tz, at, sun, moon, forecast, status }} onJump={jump} />}
            {tab === 'night' && <NightTab night={night} tz={tz} forecast={forecast} onJump={(t) => { jump(t); setOpen(false) }} />}
            {tab === 'spots' && (
              <>
                {spot && (
                  <div className="editor">
                    <label>Name<input value={spot.name} onChange={(e) => editSpot({ name: e.target.value })} /></label>
                    <div className="chips" role="group" aria-label="Type of photo">
                      {KINDS.map((k) => (
                        <button key={k} className={spot.kind === k ? 'on' : ''} aria-pressed={spot.kind === k} onClick={() => editSpot({ kind: spot.kind === k ? undefined : k })}>{k}</button>
                      ))}
                    </div>
                    <label>Notes<textarea rows={3} value={spot.notes} placeholder="Parking, lens, access, tides" onChange={(e) => editSpot({ notes: e.target.value })} /></label>
                    <button className="danger" onClick={() => {
                      if (!confirm(`Delete “${spot.name}”?`)) return
                      setSpots((all) => all.filter((s) => s.id !== spot.id))
                      setSpotId(null)
                    }}><Trash2 size={16} /> Delete spot</button>
                  </div>
                )}
                <SpotsTab spots={spots} plans={plans} activeId={spotId} onOpen={(s) => { go(s, s.id); setOpen(false) }}
                  onImport={(b) => { setSpots((a) => merge(a, b.spots)); setPlans((a) => merge(a, b.plans)) }} />
              </>
            )}
            {tab === 'plans' && (
              <PlansTab plans={plans} spots={spots} now={now}
                onOpen={(p) => {
                  go(p, spots.find((s) => s.id === p.spotId)?.id ?? null)
                  setOpen(false)
                  const t = new Date(p.at)
                  setWhen({ iso: isoIn(t, p.tz), minutes: minutesIn(t, p.tz) })
                }}
                onDelete={(p) => confirm(`Delete the shoot at “${p.name}”?`) && setPlans((all) => all.filter((x) => x.id !== p.id))} />
            )}
            <p className="hint foot">
              {status === 'unavailable' ? 'Times use this device’s time zone.' : tz === deviceTz ? '' : `Times are local to this place (${tz.replaceAll('_', ' ')}). `}
              Weather by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>, search by <a href="https://photon.komoot.io/" target="_blank" rel="noreferrer">Photon</a>.
            </p>
          </div>
        )}
      </section>
    </main>
  )
}

function nextLight(at: Date, day: Day, tomorrow: Day, tz: string) {
  const current = day.windows.find((w) => at >= w.start && at < w.end)
  if (current) return `until ${fmtTime(current.end, tz)}, ${fmtSpan(current.end.getTime() - at.getTime())} left`
  const today = day.windows.find((w) => w.start > at)
  const next = today ?? tomorrow.windows[0]
  return next ? `${next.label} ${today ? 'at' : 'tomorrow,'} ${fmtTime(next.start, tz)}` : 'No golden or blue hour soon'
}
