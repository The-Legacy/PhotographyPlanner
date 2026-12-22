import { useMemo, useState } from 'react'
import { Check, ChevronLeft, ListPlus, Map as MapIcon, Navigation, Pencil, Trash2 } from 'lucide-react'
import { Credit } from '../components/AreaPhotos'
import DrivePhotos from '../components/DrivePhotos'
import { Daily } from '../components/Forecast'
import Verdict from '../components/Verdict'
import { getDay, lightOn, middle, type LatLng } from '../lib/sun'
import { KINDS, type Spot } from '../lib/store'
import { addDays, deviceTz, fmtDay, fmtTime, isoIn } from '../lib/time'
import { daysFrom, useForecasts } from '../lib/weather'

type Props = {
  spot: Spot | undefined
  now: Date
  nextRank: number
  onEdit: (s: Spot) => void
  onDelete: (s: Spot) => void
  onShow: (p: LatLng, at: Date | null, tz: string, spotId?: string) => void
  onPlan: (s: Spot, at: Date, tz: string) => void
}

export default function SpotPage(props: Props) {
  if (props.spot) return <Detail {...props} spot={props.spot} />
  return (
    <main className="page">
      <a className="back" href="#/spots"><ChevronLeft size={18} /> Spots</a>
      <h1>Spot not found</h1>
      <p className="sub">It may have been deleted, or it belongs to another account.</p>
    </main>
  )
}

function Detail({ spot, now, nextRank, onEdit, onDelete, onShow, onPlan }: Props & { spot: Spot }) {
  const { lat, lng, bucket } = spot
  const [name, setName] = useState<string | null>(null)
  const forecast = useForecasts([spot]).get(spot)
  const tz = forecast?.tz ?? deviceTz
  const today = isoIn(now, tz)
  const days = daysFrom(forecast, now, 7)
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const iso = addDays(today, i)
    return { iso, golden: getDay(iso, { lat, lng }, tz).windows.filter((w) => w.kind === 'golden') }
  }), [today, lat, lng, tz])

  return (
    <main className="page">
      {bucket && !bucket.done
        ? <a className="back" href="#/bucket"><ChevronLeft size={18} /> Bucket list</a>
        : <a className="back" href="#/spots"><ChevronLeft size={18} /> Spots</a>}
      {bucket?.photo && <img className="cover" src={bucket.photo.large} alt={`${spot.name}, by ${bucket.photo.credit}`} crossOrigin="anonymous" />}
      {name === null ? (
        <div className="title">
          <h1>{spot.name || 'Unnamed spot'}</h1>
          <button className="linkish" onClick={() => setName(spot.name)}><Pencil size={16} /> Rename</button>
        </div>
      ) : (
        <form className="name-form" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; onEdit({ ...spot, name: name.trim() }); setName(null) }}>
          <label className="sr" htmlFor="spot-name">Spot name</label>
          <input id="spot-name" autoFocus value={name} maxLength={120} autoComplete="off" enterKeyHint="done"
            onFocus={(e) => e.currentTarget.select()} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setName(null)} />
          <button className="primary" disabled={!name.trim()}>Save</button>
          <button type="button" onClick={() => setName(null)}>Cancel</button>
        </form>
      )}
      {bucket?.photo && <Credit photo={bucket.photo} />}
      <div className="actions" style={{ marginTop: 14 }}>
        <button className="primary" onClick={() => onShow(spot, null, tz, spot.id)}><MapIcon size={16} /> Show on map</button>
        <a href={`https://maps.apple.com/?daddr=${lat},${lng}`} target="_blank" rel="noreferrer"><Navigation size={16} /> Directions</a>
        {bucket
          ? <button aria-pressed={!!bucket.done} onClick={() => onEdit({ ...spot, bucket: { ...bucket, done: !bucket.done } })}><Check size={16} /> {bucket.done ? 'Been there' : 'Mark as visited'}</button>
          : <button onClick={() => onEdit({ ...spot, bucket: { rank: nextRank } })}><ListPlus size={16} /> Add to bucket list</button>}
      </div>

      {days.length > 0 && (
        <>
          <h2>Weather this week</h2>
          <Daily days={days} tz={tz} now={now} onPick={(d) => onShow(spot, lightOn(d, spot, tz), tz, spot.id)} />
        </>
      )}

      <h2>Golden hour this week</h2>
      <ul className="lines">
        {week.flatMap(({ iso, golden }) => golden.filter((w) => w.end > now).map((w) => (
          <li key={w.start.getTime()}>
            <button className="line" onClick={() => onShow(spot, w.start, tz, spot.id)}>
              <b>{iso === today ? 'Today' : fmtDay(w.start, tz)}</b>
              <span>{fmtTime(w.start, tz)} to {fmtTime(w.end, tz)}</span>
            </button>
            <Verdict forecast={forecast} at={middle(w)} />
            <button className="linkish" aria-label={`Plan a shoot, ${fmtDay(w.start, tz)} ${fmtTime(w.start, tz)}`} onClick={() => onPlan(spot, w.start, tz)}>Plan</button>
          </li>
        )))}
      </ul>

      <h2>Your photos</h2>
      <DrivePhotos items={spot.drive ?? []} onChange={(drive) => onEdit({ ...spot, drive })} />

      <h2>Notes</h2>
      <div className="editor">
        <div className="chips" role="group" aria-label="Type of photo">
          {KINDS.map((k) => (
            <button key={k} className={spot.kind === k ? 'on' : ''} aria-pressed={spot.kind === k} onClick={() => onEdit({ ...spot, kind: spot.kind === k ? undefined : k })}>{k}</button>
          ))}
        </div>
        <label>Notes<textarea rows={4} maxLength={5000} value={spot.notes} placeholder="Parking, lens, access, tides" onChange={(e) => onEdit({ ...spot, notes: e.target.value })} /></label>
        {bucket && <button className="linkish" onClick={() => onEdit({ ...spot, bucket: undefined })}>Remove from bucket list</button>}
        <button className="danger" onClick={() => confirm(`Delete “${spot.name}”?`) && onDelete(spot)}><Trash2 size={16} /> Delete spot</button>
      </div>
    </main>
  )
}
