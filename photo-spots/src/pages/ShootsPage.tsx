import { CalendarPlus, Trash2 } from 'lucide-react'
import Verdict from '../components/Verdict'
import { planToIcs, saveFile } from '../lib/files'
import { phaseAt, type LatLng } from '../lib/sun'
import type { Plan, Spot } from '../lib/store'
import { fmtDay, fmtTime } from '../lib/time'
import { useForecasts } from '../lib/weather'

type Props = {
  plans: Plan[]
  spots: Spot[]
  now: Date
  onShow: (p: LatLng, at: Date | null, tz: string, spotId?: string) => void
  onDelete: (p: Plan) => void
}

export default function ShootsPage({ plans, spots, now, onShow, onDelete }: Props) {
  const cutoff = now.getTime() - 3600_000
  const next = plans.filter((p) => p.at >= cutoff).sort((a, b) => a.at - b.at)
  const past = plans.filter((p) => p.at < cutoff).sort((a, b) => b.at - a.at)
  const forecasts = useForecasts(next.slice(0, 12))

  const row = (p: Plan) => {
    const t = new Date(p.at)
    return (
      <li key={p.id} style={{ gap: 0 }}>
        <button className="line" onClick={() => onShow(p, t, p.tz, p.spotId)}>
          <b>{p.name}</b><span>{fmtDay(t, p.tz)}, {fmtTime(t, p.tz)}</span>
        </button>
        <Verdict forecast={forecasts.get(p)} at={p.at >= cutoff ? t : null} dark={phaseAt(t, p) === 'night'} />
        <button className="icon" aria-label={`Add ${p.name} to calendar`} onClick={() => saveFile('shoot.ics', 'text/calendar', planToIcs(p, spots.find((s) => s.id === p.spotId)?.notes ?? ''))}><CalendarPlus size={19} /></button>
        <button className="icon" aria-label={`Delete ${p.name}`} onClick={() => confirm(`Delete the shoot at “${p.name}”?`) && onDelete(p)}><Trash2 size={19} /></button>
      </li>
    )
  }

  return (
    <main className="page">
      <h1>Shoots</h1>
      {next.length ? <ul className="lines" style={{ marginTop: 12 }}>{next.map(row)}</ul>
        : <p className="empty">Nothing planned. Open a spot and press Plan next to the light you want.</p>}
      {past.length > 0 && <><h2>Past</h2><ul className="lines">{past.map(row)}</ul></>}
    </main>
  )
}
