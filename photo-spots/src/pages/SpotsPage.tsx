import { useState } from 'react'
import DeleteButton from '../components/DeleteButton'
import { KINDS, type Kind, type Spot } from '../lib/store'

export default function SpotsPage({ spots, onDelete }: { spots: Spot[]; onDelete: (s: Spot) => void }) {
  const [kind, setKind] = useState<Kind | null>(null)
  const kinds = KINDS.filter((k) => spots.some((s) => s.kind === k))
  const shown = kind && kinds.includes(kind) ? spots.filter((s) => s.kind === kind) : spots
  return (
    <main className="page">
      <div className="page-head">
        <h1>Spots</h1>
        <div className="actions"><a className="primary" href="#/map">Add from map</a></div>
      </div>
      {kinds.length > 1 && (
        <div className="chips" style={{ marginTop: 18 }}>
          <button className={kind ? '' : 'on'} aria-pressed={!kind} onClick={() => setKind(null)}>All</button>
          {kinds.map((k) => <button key={k} className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>)}
        </div>
      )}
      {spots.length ? (
        <ul className="lines" style={{ marginTop: 12 }}>
          {shown.map((s) => (
            <li key={s.id}>
              <a className="line" href={`#/spots/${s.id}`}>
                <b>{s.name || 'Unnamed spot'}</b>
                <span>{[s.bucket && !s.bucket.done && 'Bucket list', s.kind, s.notes].filter(Boolean).join(', ') || `${s.lat.toFixed(4)}, ${s.lng.toFixed(4)}`}</span>
              </a>
              <DeleteButton spot={s} onDelete={onDelete} />
            </li>
          ))}
        </ul>
      ) : <p className="empty">No spots yet. Tap the map where you’d stand, then press Save spot.</p>}
    </main>
  )
}
