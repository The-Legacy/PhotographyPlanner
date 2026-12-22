import { hourAt, outlook, type Forecast } from '../lib/weather'

/** The sky outlook at a moment, or nothing where the forecast doesn't reach. */
export default function Verdict({ forecast, at, dark }: { forecast: Forecast | null | undefined; at: Date | null; dark?: boolean }) {
  const h = at && hourAt(forecast ?? null, at)
  if (!h) return null
  const o = outlook(h, dark)
  return <span className={o.good ? 'verdict good' : 'verdict'}>{o.text}</span>
}
