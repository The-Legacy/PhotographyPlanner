import { useMemo } from 'react'
import { Aperture, ChevronRight, CircleUser, Map as MapIcon } from 'lucide-react'
import { Daily, Hourly } from '../components/Forecast'
import Verdict from '../components/Verdict'
import { getDay, middle, getNight, lightOn, phaseAt, skyColor, sunAt, type LatLng, type LightWindow } from '../lib/sun'
import type { Plan, Spot } from '../lib/store'
import { addDays, deviceTz, fmtDay, fmtSpan, fmtTime, isoIn, zoned } from '../lib/time'
import { daysFrom, hourAt, outlook, useForecasts, type useWeather } from '../lib/weather'

type Props = {
  now: Date
  place: LatLng
  title: string
  weather: ReturnType<typeof useWeather>
  spots: Spot[]
  plans: Plan[]
  daily: { focal: number; minutes: number; done: boolean } | null
  onShow: (p: LatLng, at: Date | null, tz: string, spotId?: string) => void
}

const MAX_SPOTS = 12

export default function TodayPage({ now, place, title, weather, spots, plans, daily, onShow }: Props) {
  const { tz, forecast, status } = weather
  const iso = isoIn(now, tz)
  const { windows, night, strip } = useMemo(() => ({
    windows: [...getDay(iso, place, tz).windows, ...getDay(addDays(iso, 1), place, tz).windows],
    night: getNight(iso, place, tz),
    strip: `linear-gradient(to right, ${Array.from({ length: 49 }, (_, i) => skyColor(sunAt(zoned(iso, i * 30, tz), place).altitude)).join()})`,
  }), [iso, place, tz])

  const live = windows.find((w) => now >= w.start && now < w.end)
  const next = live ?? windows.find((w) => w.start > now)
  const headline = live
    ? `${live.label} now, ${fmtSpan(live.end.getTime() - now.getTime())} left`
    : next ? `${next.label} in ${fmtSpan(next.start.getTime() - now.getTime())}` : 'No golden or blue hour today'

  const upcoming = plans.filter((p) => p.at > now.getTime() - 3600_000).sort((a, b) => a.at - b.at).slice(0, 3)
  // Far-off bucket list places only fill whatever room is left.
  const wish = (s: Spot) => Number(!!s.bucket && !s.bucket.done)
  const checked = [...spots].sort((a, b) => wish(a) - wish(b)).slice(0, MAX_SPOTS)
  const forecasts = useForecasts([...checked, ...upcoming])
  const ranked = checked.map((s) => {
    const f = forecasts.get(s)
    const zone = f?.tz ?? deviceTz
    const w = nextGolden(s, zone, now)
    const h = w && hourAt(f ?? null, middle(w))
    return { s, f, zone, w, good: !!h && outlook(h).good }
  }).sort((a, b) => Number(b.good) - Number(a.good))

  const days = daysFrom(forecast, now, 10)

  return (
    <main className="page">
      <div className="title-row">
        <h1>{headline}</h1>
        {/* Phones have no room for Account in the bar at the bottom. */}
        <a className="icon phone-only" href="#/account" aria-label="Account"><CircleUser size={26} /></a>
      </div>
      <p className="sub">{title}, {fmtDay(now, tz)}</p>

      {daily && (
        <a className="daily-card" href="#/daily">
          <Aperture size={24} aria-hidden="true" />
          <span><b>{daily.done ? 'Today’s photo is done' : `${daily.focal}mm at ${fmtTime(zoned(isoIn(now, deviceTz), daily.minutes, deviceTz), deviceTz)}`}</b><small>Photo of the day</small></span>
          <ChevronRight size={20} aria-hidden="true" />
        </a>
      )}

      <div className="now-card">
        <div className="sky-strip" style={{ background: strip }} aria-hidden="true" />
        <div>
          <ul className="lines">
            {windows.filter((w) => w.end > now).slice(0, 4).map((w) => (
              <li key={w.start.getTime()}>
                <button className="line" onClick={() => onShow(place, w.start, tz)}>
                  <b>{w.label}</b>
                  <span>{isoIn(w.start, tz) === iso ? '' : 'Tomorrow, '}{fmtTime(w.start, tz)} to {fmtTime(w.end, tz)}</span>
                </button>
                <Verdict forecast={forecast} at={middle(w)} />
              </li>
            ))}
            {night.core && night.core.end > now && (
              <li>
                <button className="line" onClick={() => onShow(place, night.core!.peak, tz)}>
                  <b>Milky Way core</b><span>{fmtTime(night.core.start, tz)} to {fmtTime(night.core.end, tz)}</span>
                </button>
              </li>
            )}
          </ul>
          <div className="actions"><button className="primary" onClick={() => onShow(place, null, tz)}><MapIcon size={16} /> Open on map</button></div>
        </div>
      </div>

      <h2>Weather</h2>
      {forecast ? <Hourly forecast={forecast} place={place} now={now} />
        : <p className="hint">{status === 'loading' ? 'Loading forecast…' : 'No forecast right now. It loads when you’re online.'}</p>}
      {days.length > 0 && (
        <>
          <h2>Next {days.length} days</h2>
          <Daily days={days} tz={tz} now={now} onPick={(d) => onShow(place, lightOn(d, place, tz), tz)} />
        </>
      )}

      <h2>Your spots at the next golden hour</h2>
      {ranked.length ? (
        <ul className="lines">
          {ranked.map(({ s, f, zone, w }) => (
            <li key={s.id}>
              <a className="line" href={`#/spots/${s.id}`}>
                <b>{s.name}</b>
                <span>{w ? `${fmtDay(w.start, zone)}, ${fmtTime(w.start, zone)} to ${fmtTime(w.end, zone)}` : 'No golden hour soon'}</span>
              </a>
              <Verdict forecast={f} at={w && middle(w)} />
            </li>
          ))}
        </ul>
      ) : <p className="empty">Save a few spots on the map and this shows which one has the best light coming up.</p>}
      {spots.length > MAX_SPOTS && <p className="hint">Showing {MAX_SPOTS} of your spots.</p>}

      {upcoming.length > 0 && (
        <>
          <h2>Next shoots</h2>
          <ul className="lines">
            {upcoming.map((p) => (
              <li key={p.id}>
                <button className="line" onClick={() => onShow(p, new Date(p.at), p.tz, p.spotId)}>
                  <b>{p.name}</b><span>{fmtDay(new Date(p.at), p.tz)}, {fmtTime(new Date(p.at), p.tz)}</span>
                </button>
                <Verdict forecast={forecasts.get(p)} at={new Date(p.at)} dark={phaseAt(new Date(p.at), p) === 'night'} />
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  )
}

function nextGolden(p: LatLng, tz: string, now: Date): LightWindow | null {
  const iso = isoIn(now, tz)
  for (const d of [iso, addDays(iso, 1)]) {
    const w = getDay(d, p, tz).windows.find((x) => x.kind === 'golden' && x.end > now)
    if (w) return w
  }
  return null
}
