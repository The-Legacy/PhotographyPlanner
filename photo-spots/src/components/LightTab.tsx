import type { ReactNode } from 'react'
import { CloudSun, Moon, Sunrise, Sunset } from 'lucide-react'
import { compass, sunAt, type Day, type LatLng, type Sky } from '../lib/sun'
import { fmtTime, isoIn } from '../lib/time'
import { WeatherIcon } from './Forecast'
import { condition, daysFrom, hourAt, imperial, outlook, type Forecast } from '../lib/weather'

type Props = {
  day: Day
  place: LatLng
  tz: string
  at: Date
  sun: Sky
  moon: Sky
  forecast: Forecast | null
  status: 'loading' | 'ready' | 'unavailable'
  onJump: (t: Date) => void
}

export default function LightTab({ day, place, tz, at, sun, moon, forecast, status, onJump }: Props) {
  const now = hourAt(forecast, at)
  const today = daysFrom(forecast, at, 1).find((d) => d.iso === isoIn(at, tz))
  const shadow = sun.altitude > 0.5 ? 1 / Math.tan((sun.altitude * Math.PI) / 180) : null
  const fact = (icon: ReactNode, label: string, time: Date | null) => {
    const b = time && sunAt(time, place).bearing
    return (
      <button className="fact" disabled={!time} onClick={() => time && onJump(time)}>
        {icon}
        <span><b>{fmtTime(time, tz)}</b><small>{label}{b !== null && `, ${Math.round(b)}° ${compass(b)}`}</small></span>
      </button>
    )
  }

  return (
    <>
      {today && (
        <p className="day-weather">
          <WeatherIcon code={today.code} size={26} />
          <span><b>{condition(today.code).text}</b>, {Math.round(today.min)}° to {Math.round(today.max)}°{today.rain >= 10 && `, ${Math.round(today.rain)}% chance of ${condition(today.code).icon === 'snow' ? 'snow' : 'rain'}`}</span>
        </p>
      )}
      <ul className="windows">
        {day.windows.map((w) => {
          const h = hourAt(forecast, new Date((w.start.getTime() + w.end.getTime()) / 2))
          const o = h && outlook(h)
          const on = at >= w.start && at < w.end
          return (
            <li key={w.id}>
              <button className={`window ${w.kind} ${on ? 'on' : ''}`} onClick={() => onJump(w.start)}>
                <span className="window-name">{w.id.startsWith('am') ? 'Morning' : w.id.startsWith('mid') ? 'Midday' : 'Evening'} {w.label.toLowerCase()}</span>
                <span className="window-time">{fmtTime(w.start, tz)} to {fmtTime(w.end, tz)}</span>
                {o && <span className="window-sky">{o.text}</span>}
              </button>
            </li>
          )
        })}
      </ul>
      {!day.windows.length && <p className="hint">The sun doesn’t pass through golden or blue hour here on this date.</p>}

      <div className="facts">
        {fact(<Sunrise size={20} />, 'Sunrise', day.sunrise)}
        {fact(<Sunset size={20} />, 'Sunset', day.sunset)}
      </div>

      <h3>At {fmtTime(at, tz)}</h3>
      <dl className="rows">
        <div><dt>Sun</dt><dd>{Math.round(sun.bearing)}° {compass(sun.bearing)}, {elevation(sun)}</dd></div>
        <div><dt>Shadows</dt><dd>{shadow === null ? 'None' : `${shadow.toFixed(1)}× subject height`}</dd></div>
        <div><dt>Moon</dt><dd>{Math.round(moon.bearing)}° {compass(moon.bearing)}, {elevation(moon)}</dd></div>
      </dl>

      <h3><CloudSun size={18} /> Weather</h3>
      {now ? (
        <dl className="rows">
          <div><dt>Conditions</dt><dd>{condition(now.code).text}</dd></div>
          <div><dt>Cloud: low, mid, high</dt><dd>{now.low}%, {now.mid}%, {now.high}%</dd></div>
          <div><dt>Chance of rain</dt><dd>{now.rain}%</dd></div>
          <div><dt>Temperature</dt><dd>{Math.round(now.temp)}°{imperial ? 'F' : 'C'}</dd></div>
          <div><dt>Wind</dt><dd>{Math.round(now.wind)} {imperial ? 'mph' : 'km/h'}</dd></div>
        </dl>
      ) : (
        <p className="hint">
          {status === 'loading' ? 'Loading forecast…' : status === 'unavailable' ? 'No forecast right now. It loads when you’re online.' : 'Forecasts cover the next 16 days.'}
        </p>
      )}

      {now && <p className="hint">The white band along the top of the timeline shows cloud cover.</p>}

      <h3><Moon size={18} /> Moon</h3>
      <dl className="rows">
        <div><dt>Phase</dt><dd>{day.moon.name}, {Math.round(day.moon.fraction * 100)}% lit</dd></div>
        <div><dt>Rises</dt><dd>{fmtTime(day.moon.rise, tz)}</dd></div>
        <div><dt>Sets</dt><dd>{fmtTime(day.moon.set, tz)}</dd></div>
      </dl>
    </>
  )
}

const elevation = (s: Sky) => (s.altitude < 0 ? `${Math.abs(s.altitude).toFixed(0)}° below horizon` : `${s.altitude.toFixed(0)}° up`)
