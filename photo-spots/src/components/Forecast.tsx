import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Moon, Sun } from 'lucide-react'
import { phaseAt, type LatLng } from '../lib/sun'
import { isoIn } from '../lib/time'
import { condition, hoursFrom, imperial, type Condition, type DayForecast, type Forecast } from '../lib/weather'

const ICONS: Record<Condition['icon'], typeof Sun> = {
  clear: Sun, partly: CloudSun, cloud: Cloud, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, snow: CloudSnow, storm: CloudLightning,
}

export function WeatherIcon({ code, night, size = 22 }: { code: number; night?: boolean; size?: number }) {
  const { icon } = condition(code)
  const Icon = night && icon === 'clear' ? Moon : night && icon === 'partly' ? CloudMoon : ICONS[icon]
  return <Icon size={size} aria-hidden="true" />
}

const deg = (t: number) => `${Math.round(t)}°`

export function Hourly({ forecast, place, now }: { forecast: Forecast; place: LatLng; now: Date }) {
  const hours = hoursFrom(forecast, now, 24)
  if (!hours.length) return null
  const [current] = hours
  return (
    <>
      <p className="current">
        <WeatherIcon code={current.code} night={phaseAt(now, place) === 'night'} size={34} />
        <b>{deg(current.temp)}{imperial ? 'F' : 'C'}</b>
        <span>{condition(current.code).text}, wind {Math.round(current.wind)} {imperial ? 'mph' : 'km/h'}</span>
      </p>
      <ol className="hourly" tabIndex={0} aria-label="Next 24 hours">
        {hours.map((h, i) => (
          <li key={h.time.getTime()}>
            <span>{i ? h.time.toLocaleTimeString([], { hour: 'numeric', timeZone: forecast.tz }) : 'Now'}</span>
            <WeatherIcon code={h.code} night={phaseAt(h.time, place) === 'night'} />
            <span className="sr">{condition(h.code).text}</span>
            <b>{deg(h.temp)}</b>
            <small>{h.rain >= 10 ? `${Math.round(h.rain)}%` : ''}<span className="sr">{h.rain >= 10 ? ' chance of rain or snow' : ''}</span></small>
          </li>
        ))}
      </ol>
    </>
  )
}

/** One row per day. The bars share a scale, so warmer days sit further right. */
export function Daily({ days, tz, now, onPick }: { days: DayForecast[]; tz: string; now: Date; onPick: (iso: string) => void }) {
  const low = Math.min(...days.map((d) => d.min))
  const span = Math.max(1, Math.max(...days.map((d) => d.max)) - low)
  const today = isoIn(now, tz)
  return (
    <ul className="daily">
      {days.map((d) => (
        <li key={d.iso}>
          <button onClick={() => onPick(d.iso)}>
            <b>{d.iso === today ? 'Today' : `${d.noon.toLocaleDateString([], { weekday: 'short', timeZone: tz })} ${Number(d.iso.slice(8))}`}</b>
            <WeatherIcon code={d.code} />
            <span className="daily-text">{condition(d.code).text}{d.rain >= 10 && <small>{Math.round(d.rain)}% {condition(d.code).icon === 'snow' ? 'snow' : 'rain'}</small>}</span>
            <span className="temps">
              <span><span className="sr">Low </span>{deg(d.min)}</span>
              <i aria-hidden="true"><i style={{ left: `${((d.min - low) / span) * 100}%`, right: `${100 - ((d.max - low) / span) * 100}%` }} /></i>
              <b><span className="sr">High </span>{deg(d.max)}</b>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
