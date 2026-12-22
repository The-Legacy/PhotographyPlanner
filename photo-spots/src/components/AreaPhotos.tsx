import { useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, ListPlus, X } from 'lucide-react'
import { THEMES, usePhotos, type Photo } from '../lib/photos'
import type { Spot } from '../lib/store'
import { toGo } from '../lib/bucket'
import type { LatLng } from '../lib/sun'

export type AddToBucket = (photo: Photo, name: string) => void
type Props = { place: LatLng; placeName: string; spots: Spot[]; onAdd: AddToBucket }

export default function AreaPhotos({ place, placeName, spots, onAdd }: Props) {
  const [theme, setTheme] = useState('')
  const { photos, loading, failed, hasMore, busy, more, retry } = usePhotos(place, theme)
  const [openId, setOpenId] = useState<number | null>(null)
  const index = photos.findIndex((p) => p.id === openId)
  const saved = new Set(spots.flatMap((s) => (s.bucket?.photo ? [s.bucket.photo.page] : [])))

  return (
    <>
      <div className="chips" role="group" aria-label="Kind of photo">
        {THEMES.map(([q, label]) => <button key={label} className={theme === q ? 'on' : ''} aria-pressed={theme === q} onClick={() => setTheme(q)}>{label}</button>)}
      </div>
      {loading && <p className="hint" role="status">Finding photos…</p>}
      {failed && <p className="hint" role="status">Couldn’t load photos. <button className="linkish" onClick={retry}>Try again</button></p>}
      {!loading && !failed && !photos.length && <p className="empty">No {theme ? 'photos like that' : 'photos'} within 15 km. Try {theme ? 'All, or ' : ''}a nearby town or landmark.</p>}
      <ul className="photo-grid">
        {photos.map((p) => (
          <li key={p.id}>
            <button onClick={() => setOpenId(p.id)} aria-label={p.title}>
              <img src={p.thumb} alt="" loading="lazy" crossOrigin="anonymous" />
              {saved.has(p.page) && <span className="saved"><Check size={14} aria-label="On your bucket list" /></span>}
            </button>
          </li>
        ))}
      </ul>
      {hasMore && <div className="actions" style={{ marginTop: 12 }}><button onClick={more} disabled={busy}>{busy ? 'Loading…' : 'More photos'}</button></div>}
      {photos.length > 0 && <p className="hint" style={{ marginTop: 12 }}>Taken within 15 km. Photos from Wikimedia Commons.</p>}
      {index >= 0 && (
        <Viewer
          key={openId} photo={photos[index]} suggested={placeName} spots={spots} onAdd={onAdd} onClose={() => setOpenId(null)}
          onPrev={index > 0 ? () => setOpenId(photos[index - 1].id) : undefined}
          onNext={index < photos.length - 1 ? () => setOpenId(photos[index + 1].id) : undefined}
        />
      )}
    </>
  )
}

type ViewerProps = { photo: Photo; suggested: string; spots: Spot[]; onAdd: AddToBucket; onClose: () => void; onPrev?: () => void; onNext?: () => void }

function Viewer({ photo, suggested, spots, onAdd, onClose, onPrev, onNext }: ViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(nameFrom(photo.title) || suggested)
  const entry = spots.find((s) => s.bucket?.photo?.page === photo.page)
  const rank = entry ? toGo(spots).findIndex((s) => s.id === entry.id) + 1 : 0

  useEffect(() => {
    const d = dialog.current
    d?.showModal()
    return () => d?.close()
  }, [])

  return (
    <dialog
      ref={dialog} className="viewer" aria-label={photo.title} onCancel={(e) => { e.preventDefault(); onClose() }}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).tagName === 'INPUT') return
        if (e.key === 'ArrowLeft') onPrev?.()
        if (e.key === 'ArrowRight') onNext?.()
      }}
    >
      <div className="viewer-photo" style={{ backgroundImage: `url("${photo.thumb}")` }}>
        <img src={photo.large} alt={photo.title} crossOrigin="anonymous" />
        <button className="round close" onClick={onClose} aria-label="Close"><X size={22} /></button>
        {onPrev && <button className="round prev" onClick={onPrev} aria-label="Previous photo"><ChevronLeft size={24} /></button>}
        {onNext && <button className="round next" onClick={onNext} aria-label="Next photo"><ChevronRight size={24} /></button>}
      </div>
      <div className="viewer-info">
        <p><b>{photo.title}</b></p>
        <Credit photo={photo} />
        {entry ? (
          <p className="on-list"><Check size={18} aria-hidden="true" /> {rank ? `Number ${rank} on your bucket list` : 'You’ve been here'}</p>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) onAdd(photo, name.trim()) }}>
            <label>Name this place<input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} required /></label>
            <button className="primary"><ListPlus size={18} /> Add to bucket list</button>
          </form>
        )}
      </div>
    </dialog>
  )
}

/** Drops file-name clutter: dates, numbering, and anything after a dash or bracket. */
const nameFrom = (title: string) =>
  title.replace(/\s+[-–(].*$/, '').replace(/^[\d\s.:_-]+/, '').replace(/[\s,]+\d+$/, '').trim().slice(0, 120)

export function Credit({ photo }: { photo: Pick<Photo, 'credit' | 'license' | 'licenseUrl' | 'page'> }) {
  return (
    <p className="hint">
      Photo by {photo.credit}, {photo.licenseUrl ? <a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a> : photo.license},{' '}
      <a href={photo.page} target="_blank" rel="noreferrer">Wikimedia Commons</a>
    </p>
  )
}
