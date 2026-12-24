import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Nav from './components/Nav'
import MapPage, { type View } from './pages/MapPage'
import TodayPage from './pages/TodayPage'
import BucketPage, { FindPage } from './pages/BucketPage'
import DailyPage from './pages/DailyPage'
import SpotsPage from './pages/SpotsPage'
import SpotPage from './pages/SpotPage'
import ShootsPage from './pages/ShootsPage'
import AccountPage from './pages/AccountPage'
import { remoteFor, supabase, useUser } from './lib/auth'
import { lastRank } from './lib/bucket'
import { promptFor } from './lib/challenge'
import { usePlaceName } from './lib/geo'
import { GUEST, Library } from './lib/library'
import type { Photo } from './lib/photos'
import { go, useRoute } from './lib/router'
import { newId, useStored, type Spot } from './lib/store'
import { phaseAt, type LatLng, type Phase } from './lib/sun'
import { deviceTz, fmtDay, fmtTime, isoIn, minutesIn } from './lib/time'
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
  const [library, { spots, plans, challenge, days }] = useLibrary(user?.id ?? null)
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

  // Making things needs an account, once accounts are set up. The action waits here
  // while the person signs in, then runs and takes them back to where they were.
  const [pending, setPending] = useState<{ why: string; back: string; run: (l: Library) => void } | null>(null)
  const signedIn = !supabase || !!user
  const whenSignedIn = (why: string, run: (l: Library) => void) => {
    if (signedIn) return run(library)
    setPending({ why, back: location.hash.replace(/^#\//, ''), run })
    go('account')
  }
  useEffect(() => {
    // Going anywhere else instead drops it.
    const moved = () => {
      if (!location.hash.startsWith('#/account')) setPending(null)
    }
    addEventListener('hashchange', moved)
    return () => removeEventListener('hashchange', moved)
  }, [])
  const resumed = useRef<unknown>(null)
  useEffect(() => {
    if (!pending || !user || library.owner !== user.id || resumed.current === pending) return
    resumed.current = pending
    pending.run(library)
    go(pending.back)
  }, [pending, user, library])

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
    whenSignedIn('Sign in to plan shoots', (l) => {
      l.putPlan({ id: newId(), name: p.name, lat: p.lat, lng: p.lng, at: at.getTime(), tz, spotId })
      setNotice({ text: `Shoot planned for ${fmtDay(at, tz)}, ${fmtTime(at, tz)}`, link: ['View', '#/shoots'] })
    })
  }
  const save = (name: string) => {
    const s: Spot = { id: newId(), name, notes: '', ...last, createdAt: Date.now() }
    library.putSpot(s)
    onView({ spotId: s.id })
    setNotice({ text: 'Spot saved', link: ['Add notes', `#/spots/${s.id}`] })
  }

  const addToBucket = ({ thumb, large, page, credit, license, licenseUrl, lat, lng }: Photo, name: string) => {
    whenSignedIn('Sign in to start your bucket list', (l) => {
      l.putSpot({
        id: newId(), name, notes: '', lat, lng, createdAt: Date.now(),
        bucket: { rank: lastRank(l.snapshot().spots), photo: { thumb, large, page, credit, license, licenseUrl } },
      })
      setNotice({ text: `${name} is on your bucket list`, link: ['View', '#/bucket'] })
    })
  }

  const addPlace = ({ lat, lng }: LatLng, name: string) => {
    whenSignedIn('Sign in to start your bucket list', (l) => {
      l.putSpot({ id: newId(), name, notes: '', lat, lng, createdAt: Date.now(), bucket: { rank: lastRank(l.snapshot().spots) } })
      // The page confirms this itself, unless signing in came between.
      if (!signedIn) setNotice({ text: `${name} is on your bucket list`, link: ['View', '#/bucket'] })
    })
  }

  const todayIso = isoIn(now, deviceTz)
  const todayDone = days.get(todayIso)
  const daily = challenge && todayIso >= challenge.start ? { done: false, ...(todayDone ?? promptFor(challenge, todayIso)) } : null

  return (
    <div className="app">
      {mapUsed && (
        <MapPage
          view={view} now={now} spots={spots} spot={spot} title={title} weather={weather} hidden={page !== 'map'}
          onView={onView} onPhase={onPhase} onNotice={(text) => setNotice({ text })} placeName={placeName} onStartSave={(start) => whenSignedIn('Sign in to save spots', start)} onSave={save} onAdd={addToBucket}
          onNow={() => { setNow(new Date()); onView({ when: null }) }}
          onPlan={(at, tz) => plan({ ...last, name: title }, at, tz, spot?.id)}
        />
      )}
      {page === 'today' && <TodayPage {...{ now, title, weather, spots, plans, daily }} place={last} onShow={show} />}
      {page === 'daily' && (
        <DailyPage
          settings={challenge} days={days} now={now} onSave={library.putChallenge}
          onStart={(c) => whenSignedIn('Sign in to start your challenge', (l) => {
            // An existing account may already have one running on another device.
            if (!l.snapshot().challenge) l.putChallenge(c)
          })}
        />
      )}
      {page === 'bucket' && (id === 'find'
        ? <FindPage near={last} nearName={title} onAdd={addPlace} />
        : <BucketPage spots={spots} onSave={library.putSpot} onDelete={library.removeSpot} />)}
      {page === 'spots' && !id && <SpotsPage spots={spots} onDelete={library.removeSpot} />}
      {page === 'spots' && id && (
        <SpotPage
          key={id} spot={spots.find((s) => s.id === id)} now={now} nextRank={lastRank(spots)} onEdit={library.putSpot} onShow={show}
          onDelete={(s) => { library.removeSpot(s); go('spots') }}
          onPlan={(s, at, tz) => plan(s, at, tz, s.id)}
        />
      )}
      {page === 'shoots' && <ShootsPage plans={plans} spots={spots} now={now} onShow={show} onDelete={library.removePlan} />}
      {page === 'account' && <AccountPage key={user?.id ?? GUEST} {...{ user, recovering, doneRecovering, library }} why={pending?.why} />}
      {notice && <p className={page === 'map' ? 'notice on-map' : 'notice'} role="status">{notice.text}{notice.link && <a href={notice.link[1]} onClick={() => setNotice(null)}>{notice.link[0]}</a>}</p>}
      <Nav page={page} />
    </div>
  )
}
