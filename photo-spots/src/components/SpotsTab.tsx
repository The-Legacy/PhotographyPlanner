import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { saveFile } from '../lib/files'
import { KINDS, parseBackup, type Kind, type Plan, type Spot } from '../lib/store'

type Props = { spots: Spot[]; plans: Plan[]; activeId: string | null; onOpen: (s: Spot) => void; onImport: (b: { spots: Spot[]; plans: Plan[] }) => void }

export default function SpotsTab({ spots, plans, activeId, onOpen, onImport }: Props) {
  const [kind, setKind] = useState<Kind | null>(null)
  const [message, setMessage] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const kinds = KINDS.filter((k) => spots.some((s) => s.kind === k))
  const shown = kind && kinds.includes(kind) ? spots.filter((s) => s.kind === kind) : spots

  const restore = async (f: File) => {
    try {
      const b = parseBackup(await f.text())
      onImport(b)
      setMessage(`Read ${b.spots.length} spots and ${b.plans.length} shoots from the backup.`)
    } catch {
      setMessage('That file isn’t a Photo Spots backup.')
    }
  }

  return (
    <>
      {kinds.length > 1 && (
        <div className="chips">
          <button className={kind ? '' : 'on'} aria-pressed={!kind} onClick={() => setKind(null)}>All</button>
          {kinds.map((k) => <button key={k} className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>)}
        </div>
      )}
      {spots.length ? (
        <ul className="list">
          {shown.map((s) => (
            <li key={s.id}>
              <button className={s.id === activeId ? 'item on' : 'item'} onClick={() => onOpen(s)}>
                <b>{s.name}</b>
                {(s.kind || s.notes) && <span>{[s.kind, s.notes].filter(Boolean).join(': ')}</span>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">Tap the map where you’d stand, then press Save spot. Your places collect here.</p>
      )}
      <div className="actions">
        <button disabled={!spots.length && !plans.length} onClick={() => saveFile('photo-spots-backup.json', 'application/json', JSON.stringify({ spots, plans }, null, 2))}>
          <Download size={16} /> Back up
        </button>
        <button onClick={() => file.current?.click()}><Upload size={16} /> Restore</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void restore(f)
          e.target.value = ''
        }} />
      </div>
      <p className="hint" role="status">{message || 'Spots are stored on this device. Use a backup to move them to another one.'}</p>
    </>
  )
}
