import { useState } from 'react'
import { ExternalLink, Folder, X } from 'lucide-react'
import { driveLink, driveThumb, parseDriveLinks, type DriveItem } from '../lib/drive'

export default function DrivePhotos({ items, onChange }: { items: DriveItem[]; onChange: (items: DriveItem[]) => void }) {
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')

  const add = () => {
    const { items: found, skipped } = parseDriveLinks(text)
    const fresh = found.filter((f) => !items.some((i) => i.id === f.id))
    if (fresh.length) onChange([...items, ...fresh])
    if (!found.length) setMessage('That isn’t a Google Drive link. In Drive, choose Share, then Copy link.')
    else {
      setText('')
      setMessage(skipped ? `Skipped ${skipped} that ${skipped === 1 ? 'isn’t a Drive link' : 'aren’t Drive links'}.` : fresh.length ? '' : 'Already added.')
    }
  }

  return (
    <>
      {items.length > 0 && <ul className="photo-grid">{items.map((d) => <Tile key={d.id} item={d} onRemove={() => onChange(items.filter((i) => i.id !== d.id))} />)}</ul>}
      <form className="drive-form" onSubmit={(e) => { e.preventDefault(); add() }}>
        <label>Google Drive links<input value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste one or more links" autoComplete="off" /></label>
        <button className="primary" disabled={!text.trim()}>Add</button>
      </form>
      <p className="hint" role="status">{message || 'Previews appear for photos shared with “Anyone with the link”. Private photos and folders open in Drive.'}</p>
    </>
  )
}

function Tile({ item, onRemove }: { item: DriveItem; onRemove: () => void }) {
  const [failed, setFailed] = useState(false)
  return (
    <li className="drive-tile">
      <a href={driveLink(item)} target="_blank" rel="noreferrer" aria-label={item.folder ? 'Open folder in Google Drive' : 'Open photo in Google Drive'}>
        {item.folder ? <span><Folder size={28} />Drive folder</span>
          : failed ? <span><ExternalLink size={26} />Open in Drive</span>
            : <img src={driveThumb(item)} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />}
      </a>
      <button onClick={onRemove} aria-label="Remove from this spot"><X size={16} /></button>
    </li>
  )
}
