import { useEffect, useMemo, useState } from 'react'
import { Bookmark, CalendarPlus, ChevronDown, ChevronUp, Layers, LocateFixed, Mountain, Navigation, Pencil } from 'lucide-react'
import MapView, { type BaseMap, type Ray } from '../components/MapView'
import Dial from '../components/Dial'
import Timeline from '../components/Timeline'
import SearchBar from '../components/SearchBar'
import LightTab from '../components/LightTab'
import NightTab from '../components/NightTab'
import AreaPhotos, { type AddToBucket } from '../components/AreaPhotos'
import { COLORS, coreAt, getDay, getNight, moonAt, phaseAt, sunAt, type Day, type LatLng, type Phase } from '../lib/sun'
import { useStored, type Spot } from '../lib/store'
import { addDays, deviceTz, fmtDay, fmtSpan, fmtTime, isoIn, minutesIn, zoned } from '../lib/time'
import { hourAt, useWeather } from '../lib/weather'

export type When = { iso: string; minutes: number } | null
export type View = { place: LatLng; spotId: string | null; when: When; flyTo: LatLng | null }

const NAMES: Record<Phase, string> = { night: 'Night', blue: 'Blue hour', golden: 'Golden hour', day: 'Daylight' }
const TABS = [['light', 'Light'], ['night', 'Night'], ['photos', 'Photos']] as const
const BASES: [BaseMap, string][] = [['streets', 'Streets'], ['satellite', 'Satellite'], ['dark', 'Dark']]
const wideQuery = matchMedia('(min-width: 860px)')

// The panel and navigation cover part of the map; keep the pin in what's left.
const WIDE_PADDING = { bottom: 0, left: 500 }
const PHONE_PADDING = { bottom: 350, left: 0 }

type Props = {
  view: View
  now: Date
  spots: Spot[]
  spot: Spot | null
  title: string
  weather: ReturnType<typeof useWeather>
  hidden: boolean
  onView: (patch: Partial<View>) => void
  onNow: () => void
  onPhase: (p: Phase) => void
  onNotice: (text: string) => void
  placeName: string | null
  /** Runs the action now, or after signing in when that's needed first. */
  onStartSave: (start: () => void) => void
  onSave: (name: string) => void
  onAdd: AddToBucket
  onPlan: (at: Date, tz: string) => void
}

export default function MapPage({ view, now, spots, spot, title, weather, hidden, onView, onNow, onPhase, onNotice, placeName, onStartSave, onSave, onAdd, onPlan }: Props) {
  const { place, when, flyTo } = view
  const { forecast, status, tz } = weather
  const [base, setBase] = useStored<BaseMap>('photo-spots:base:v1', 'streets')
  const [terrain, setTerrain] = useState(false)
  const [layersOpen, setLayersOpen] = useState(false)
  const [tab, setTab] = useState<'light' | 'night' | 'photos'>('light')
  const [open, setOpen] = useState(false)
  // The name being typed for a new spot, or null when not saving one.
  const [naming, setNaming] = useState<string | null>(null)
  const [wide, setWide] = useState(wideQuery.matches)

  useEffect(() => {
    const resize = () => setWide(wideQuery.matches)
    wideQuery.addEventListener('change', resize)
    return () => wideQuery.removeEventListener('change', resize)
  }, [])

  const iso = when?.iso ?? isoIn(now, tz)
  const minutes = when?.minutes ?? minutesIn(now, tz)
  const at = useMemo(() => zoned(iso, minutes, tz), [iso, minutes, tz])
  const setWhen = (w: When) => onView({ when: w })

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

  useEffect(() => onPhase(phase), [phase, onPhase])

  const jump = (t: Date) => setWhen({ iso: isoIn(t, tz), minutes: minutesIn(t, tz) })
  const go = (p: LatLng, spotId: string | null = null) => {
    const next = { lat: p.lat, lng: p.lng }
    setNaming(null)
    onView({ place: next, spotId, flyTo: next })
  }

  const locate = () => {
    if (!window.isSecureContext) return onNotice('Finding your location needs the https version of the app.')
    navigator.geolocation.getCurrentPosition(
      (g) => go({ lat: g.coords.latitude, lng: g.coords.longitude }),
      (e) => onNotice(e.code === 1 ? 'Location is turned off for this app. You can allow it in your browser settings.' : 'Couldn’t get your location. Try again in the open.'),
      { enableHighAccuracy: true, timeout: 12_000 },
    )
  }

  const expanded = open || wide
  return (
    <main className="map-page" inert={hidden}>
      <MapView
        selected={place} spots={spots} activeId={spot?.id ?? null} rays={rays} base={base} terrain={terrain} flyTo={flyTo}
        padding={wide ? WIDE_PADDING : PHONE_PADDING}
        onPick={(p) => { onView({ place: p, spotId: null }); setLayersOpen(false); setNaming(null) }}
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
              {when && <button className="now" onClick={onNow}>Now</button>}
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

        {naming !== null && !spot ? (
          <form className="name-form" onSubmit={(e) => { e.preventDefault(); if (!naming.trim()) return; onSave(naming.trim()); setNaming(null) }}>
            <label className="sr" htmlFor="new-spot-name">Name this spot</label>
            <input id="new-spot-name" autoFocus value={naming} maxLength={120} placeholder="Name this spot" autoComplete="off" enterKeyHint="done"
              onFocus={(e) => e.currentTarget.select()} onChange={(e) => setNaming(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setNaming(null)} />
            <button className="primary" disabled={!naming.trim()}>Save</button>
            <button type="button" onClick={() => setNaming(null)}>Cancel</button>
          </form>
        ) : <div className="actions main-actions">
          {spot
            ? <a href={`#/spots/${spot.id}`}><Pencil size={16} /> Edit spot</a>
            : <button className="primary" onClick={() => onStartSave(() => setNaming(placeName ?? ''))}><Bookmark size={16} /> Save spot</button>}
          <button className={spot ? 'primary' : ''} onClick={() => onPlan(at, tz)}><CalendarPlus size={16} /> Plan shoot</button>
          <a href={`https://maps.apple.com/?daddr=${place.lat},${place.lng}`} target="_blank" rel="noreferrer"><Navigation size={16} /> Directions</a>
        </div>}

        <nav className="tabs">
          {TABS.map(([id, label]) => (
            <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); setOpen(true) }}>{label}</button>
          ))}
        </nav>

        {expanded && (
          <div className="body" key={tab}>
            {tab === 'light' && <LightTab {...{ day, place, tz, at, sun, moon, forecast, status }} onJump={jump} />}
            {tab === 'night' && <NightTab night={night} tz={tz} forecast={forecast} onJump={(t) => { jump(t); setOpen(false) }} />}
            {/* Unmounted while hidden, so an open photo can't block the page in front. */}
            {tab === 'photos' && !hidden && <AreaPhotos place={place} placeName={title} spots={spots} onAdd={onAdd} />}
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
