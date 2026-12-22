import { CalendarPlus, Trash2 } from 'lucide-react'
import { planToIcs, saveFile } from '../lib/files'
import type { Plan, Spot } from '../lib/store'
import { fmtDay, fmtSpan, fmtTime } from '../lib/time'

type Props = { plans: Plan[]; spots: Spot[]; now: Date; onOpen: (p: Plan) => void; onDelete: (p: Plan) => void }

export default function PlansTab({ plans, spots, now, onOpen, onDelete }: Props) {
  const cutoff = now.getTime() - 3600_000
  const next = plans.filter((p) => p.at >= cutoff).sort((a, b) => a.at - b.at)
  const past = plans.filter((p) => p.at < cutoff).sort((a, b) => b.at - a.at)
  if (!plans.length) return <p className="empty">Pick a place and drag the timeline to the light you want, then press Plan shoot.</p>

  const row = (p: Plan) => {
    const t = new Date(p.at)
    const wait = p.at - now.getTime()
    return (
      <li key={p.id} className="plan">
        <button className="item" onClick={() => onOpen(p)}>
          <b>{p.name}</b>
          <span>{fmtDay(t, p.tz)}, {fmtTime(t, p.tz)}{wait > 0 && wait < 86400_000 && `, in ${fmtSpan(wait)}`}</span>
        </button>
        <button className="icon" aria-label={`Add ${p.name} to calendar`} onClick={() => saveFile('shoot.ics', 'text/calendar', planToIcs(p, spots.find((s) => s.id === p.spotId)?.notes ?? ''))}>
          <CalendarPlus size={19} />
        </button>
        <button className="icon" aria-label={`Delete ${p.name}`} onClick={() => onDelete(p)}><Trash2 size={19} /></button>
      </li>
    )
  }
  return (
    <>
      {next.length > 0 && <ul className="list">{next.map(row)}</ul>}
      {past.length > 0 && <><h3>Past</h3><ul className="list">{past.map(row)}</ul></>}
    </>
  )
}
