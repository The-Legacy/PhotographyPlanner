import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import Nav from './components/Nav'
import MapPage, { type View } from './pages/MapPage'
import TodayPage from './pages/TodayPage'
import BucketPage, { FindPage } from './pages/BucketPage'
import SpotsPage from './pages/SpotsPage'
import SpotPage from './pages/SpotPage'
import ShootsPage from './pages/ShootsPage'
import AccountPage from './pages/AccountPage'
import { remoteFor, useUser } from './lib/auth'
import { lastRank } from './lib/bucket'
import { usePlaceName } from './lib/geo'
import { GUEST, Library } from './lib/library'
import type { Photo } from './lib/photos'
import { go, useRoute } from './lib/router'
import { newId, useStored, type Spot } from './lib/store'
import { phaseAt, type LatLng, type Phase } from './lib/sun'
import { fmtDay, fmtTime, isoIn, minutesIn } from './lib/time'
import { useWeather } from './lib/weather'
import './App.css'

const START = { lat: 42.2808, lng: -83.743 }
const guest = new Library(GUEST, null)

function useLibrary(userId: string | null) {
  const library = useMemo(() => (userId ? new Library(userId, remoteFor(userId)) : guest), [userId])
  useEffect(() => {
    if (library !== guest) library.adopt(guest)
    const sync = () => {
      if (document.visibilityState === 'visible') void library.sync()
    }
    const stored = (e: StorageEvent) => Library.isKeyOf(e.key, library.owner) && e.newValue && library.reload()
    sync()
    document.addEventListener('visibilitychange', sync)
    addEventListener('online', sync)
    addEventListener('storage', stored)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      removeEventListener('online', sync)
      removeEventListener('storage', stored)
    }
  }, [library])
  return [library, useSyncExternalStore(library.subscribe, library.snapshot)] as const
}

export default function App() {
  const { page, id } = useRoute()
  const { user, recovering, doneRecovering } = useUser()
  const [library, { spots, plans }] = useLibrary(user?.id ?? null)
  const [now, setNow] = useState(() => new Date())
  const [last, setLast] = useStored<LatLng>('photo-spots:last:v1', START)
  const [rest, setRest] = useState<Omit<View, 'place'>>({ spotId: null, when: null, flyTo: null })
  const [notice, setNotice] = useState<{ text: string; link?: [string, string] } | null>(null)
  const [mapPhase, setMapPhase] = useState<Phase | null>(null)
  // The map loads the first time it's opened, then stays alive behind the other pages.
  const [mapUsed, setMapUsed] = useState(page === 'map')
  if (page === 'map' && !mapUsed) setMapUsed(true)

  useEffect(() => {
    const tick = () => setNow(new Date())
    const timer = setInterval(tick, 20_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (recovering) go('account')
  }, [recovering])

  const view: View = { place: last, ...rest }
  const onView = ({ place, ...patch }: Partial<View>) => {
    if (place) setLast(place)
    setRest((r) => ({ ...r, ...patch }))
  }

  const weather = useWeather(last)
  const placeName = usePlaceName(last)
  const spot = spots.find((s) => s.id === rest.spotId) ?? null
  const title = spot?.name || placeName || `${last.lat.toFixed(4)}, ${last.lng.toFixed(4)}`

  const phase = page === 'map' && mapPhase ? mapPhase : phaseAt(now, last)
  useEffect(() => {
    document.documentElement.dataset.phase = phase
  }, [phase])
  const onPhase = useCallback((p: Phase) => setMapPhase(p), [])

  const show = (p: LatLng, at: Date | null, tz: string, spotId?: string) => {
    const place = { lat: p.lat, lng: p.lng }
    onView({ place, flyTo: place, spotId: spotId ?? null, when: at && { iso: isoIn(at, tz), minutes: minutesIn(at, tz) } })
    go('map')
  }
  const plan = (p: LatLng & { name: string }, at: Date, tz: string, spotId?: string) => {
    library.putPlan({ id: newId(), name: p.name, lat: p.lat, lng: p.lng, at: at.getTime(), tz, spotId })
    setNotice({ text: `Shoot planned for ${fmtDay(at, tz)}, ${fmtTime(at, tz)}`, link: ['View', '#/shoots'] })
  }
  const save = (name: string) => {
    const s: Spot = { id: newId(), name, notes: '', ...last, createdAt: Date.now() }
    library.putSpot(s)
    onView({ spotId: s.id })
    setNotice({ text: 'Spot saved', link: ['Add notes', `#/spots/${s.id}`] })
  }

  const addToBucket = ({ thumb, large, page, credit, license, licenseUrl, lat, lng }: Photo, name: string) => {
    const rank = lastRank(spots)
    library.putSpot({
      id: newId(), name, notes: '', lat, lng, createdAt: Date.now(),
      bucket: { rank, photo: { thumb, large, page, credit, license, licenseUrl } },
    })
  }

  const addPlace = ({ lat, lng }: LatLng, name: string) => {
    library.putSpot({ id: newId(), name, notes: '', lat, lng, createdAt: Date.now(), bucket: { rank: lastRank(spots) } })
  }

  return (
    <div className="app">
      {mapUsed && (
        <MapPage
          view={view} now={now} spots={spots} spot={spot} title={title} weather={weather} hidden={page !== 'map'}
          onView={onView} onPhase={onPhase} onNotice={(text) => setNotice({ text })} placeName={placeName} onSave={save} onAdd={addToBucket}
          onNow={() => { setNow(new Date()); onView({ when: null }) }}
          onPlan={(at, tz) => plan({ ...last, name: title }, at, tz, spot?.id)}
        />
      )}
      {page === 'today' && <TodayPage {...{ now, title, weather, spots, plans }} place={last} onShow={show} />}
      {page === 'bucket' && (id === 'find'
        ? <FindPage near={last} nearName={title} onAdd={addPlace} />
        : <BucketPage spots={spots} onSave={library.putSpot} />)}
      {page === 'spots' && !id && <SpotsPage spots={spots} />}
      {page === 'spots' && id && (
        <SpotPage
          key={id} spot={spots.find((s) => s.id === id)} now={now} nextRank={lastRank(spots)} onEdit={library.putSpot} onShow={show}
          onDelete={(s) => { library.removeSpot(s); go('spots') }}
          onPlan={(s, at, tz) => plan(s, at, tz, s.id)}
        />
      )}
      {page === 'shoots' && <ShootsPage plans={plans} spots={spots} now={now} onShow={show} onDelete={library.removePlan} />}
      {page === 'account' && <AccountPage key={user?.id ?? GUEST} {...{ user, recovering, doneRecovering, library }} />}
      {notice && <p className={page === 'map' ? 'notice on-map' : 'notice'} role="status">{notice.text}{notice.link && <a href={notice.link[1]} onClick={() => setNotice(null)}>{notice.link[0]}</a>}</p>}
      <Nav page={page} />
    </div>
  )
}
