import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Check, ChevronLeft, GripVertical, Image as ImageIcon, ListPlus, RotateCcw } from 'lucide-react'
import DeleteButton from '../components/DeleteButton'
import SearchBar from '../components/SearchBar'
import { beenTo, move, toGo, type Listed } from '../lib/bucket'
import type { Hit } from '../lib/geo'
import type { Spot } from '../lib/store'
import type { LatLng } from '../lib/sun'

type Props = { spots: Spot[]; onSave: (s: Spot) => void; onDelete: (s: Spot) => void }

export default function BucketPage({ spots, onSave, onDelete }: Props) {
  const list = toGo(spots)
  const done = beenTo(spots)
  const box = useRef<HTMLOListElement>(null)
  const [drag, setDrag] = useState<{ from: number; to: number; y0: number; dy: number; mids: number[]; top: number; size: number } | null>(null)
  const [said, setSaid] = useState('')

  const unlist = (s: Spot) => onSave({ ...s, bucket: undefined })

  const commit = (from: number, to: number) => {
    move(list, from, to).forEach(onSave)
    if (from !== to) setSaid(`${list[from].name} is now number ${to + 1}`)
  }

  const start = (e: PointerEvent, from: number) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const rects = [...box.current!.children].map((c) => c.getBoundingClientRect())
    const top = box.current!.closest('.page')!.scrollTop
    setDrag({ from, to: from, y0: e.clientY + top, dy: 0, mids: rects.map((r) => r.top + top + r.height / 2), top: rects[from].top + top, size: rects[from].height + 12 })
  }
  const track = (e: PointerEvent) => {
    if (!drag) return
    const page = box.current!.closest('.page')!
    const edge = page.getBoundingClientRect()
    if (e.clientY < edge.top + 70) page.scrollTop -= 12
    if (e.clientY > edge.bottom - 70) page.scrollTop += 12
    const dy = e.clientY + page.scrollTop - drag.y0
    // A card gives way once the dragged card's leading edge passes its middle.
    const top = drag.top + dy
    const bottom = top + drag.size - 12
    const to = drag.mids.filter((m, i) => (i < drag.from ? m < top : i > drag.from && m < bottom)).length
    setDrag({ ...drag, dy, to })
  }
  const keys = (e: KeyboardEvent, i: number) => {
    const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : -1
    if (to < 0 || to >= list.length) return
    e.preventDefault()
    commit(i, to)
  }
  const shift = (i: number) => {
    if (!drag) return undefined
    if (i === drag.from) return `translateY(${drag.dy}px)`
    if (i > drag.from && i <= drag.to) return `translateY(${-drag.size}px)`
    if (i < drag.from && i >= drag.to) return `translateY(${drag.size}px)`
    return undefined
  }

  // The number each card would have if it were dropped now.
  const place = (i: number) => {
    if (!drag) return i + 1
    if (i === drag.from) return drag.to + 1
    return i + 1 - Number(i > drag.from && i <= drag.to) + Number(i < drag.from && i >= drag.to)
  }

  return (
    <main className="page">
      <div className="page-head">
        <h1>Bucket list</h1>
        <div className="actions"><a className="primary" href="#/bucket/find">Find places</a></div>
      </div>
      {list.length ? (
        <>
          {list.length > 1 && <p className="sub">Drag the handle to rank them.</p>}
          <ol className="bucket" ref={box}>
            {list.map((s, i) => (
              <li key={s.id} className={drag?.from === i ? 'lifted' : drag ? 'shifting' : ''} style={{ transform: shift(i) }}>
                <a href={`#/spots/${s.id}`} draggable={false}><Cover spot={s} /><span className="rank">{place(i)}</span><b>{s.name || 'Unnamed spot'}</b></a>
                <DeleteButton spot={s} onDelete={onDelete} onUnlist={unlist} className="card-delete" />
                <button
                  className="grip" aria-label={`Move ${s.name}, number ${i + 1} of ${list.length}. Use the arrow keys.`}
                  onPointerDown={(e) => start(e, i)} onPointerMove={track} onKeyDown={(e) => keys(e, i)}
                  onPointerUp={() => { if (drag) commit(drag.from, drag.to); setDrag(null) }} onPointerCancel={() => setDrag(null)}
                ><GripVertical size={22} /></button>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="empty">{done.length ? 'You’ve been everywhere on your list. Time to find more.' : 'Find a place you want to shoot and add it to your list.'}</p>
      )}
      <p className="sr" role="status">{said}</p>

      {done.length > 0 && (
        <>
          <h2>Been there</h2>
          <ul className="lines">
            {done.map((s) => (
              <li key={s.id}>
                <a className="line" href={`#/spots/${s.id}`}><b>{s.name}</b></a>
                <button className="icon" aria-label={`Put ${s.name} back on the list`} onClick={() => onSave({ ...s, bucket: { ...s.bucket, done: false } })}><RotateCcw size={18} /></button>
                <DeleteButton spot={s} onDelete={onDelete} onUnlist={unlist} />
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  )
}

function Cover({ spot }: { spot: Listed }) {
  const { photo } = spot.bucket
  return photo ? <img src={photo.thumb} alt="" crossOrigin="anonymous" draggable={false} /> : <span className="no-photo"><ImageIcon size={26} aria-hidden="true" /></span>
}

export type AddPlace = (place: LatLng, name: string) => void

export function FindPage({ near, nearName, onAdd }: { near: LatLng; nearName: string; onAdd: AddPlace }) {
  const [hit, setHit] = useState<Hit | null>(null)
  const [name, setName] = useState('')
  const [added, setAdded] = useState('')
  const pick = (h: Hit) => { setHit(h); setName(h.name); setAdded('') }
  return (
    <main className="page">
      <a className="back" href="#/bucket"><ChevronLeft size={18} /> Bucket list</a>
      <h1>Where do you want to shoot?</h1>
      <SearchBar near={hit ?? near} onPick={pick} />
      {hit ? (
        <form className="drive-form" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; onAdd(hit, name.trim()); setAdded(name.trim()); setHit(null) }}>
          <label>Name this place<input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} required /></label>
          <button className="primary"><ListPlus size={18} /> Add</button>
        </form>
      ) : (
        <p className="hint">Search for a town, landmark or coordinates near {nearName}, or anywhere else.</p>
      )}
      {added && <p className="on-list" role="status"><Check size={18} aria-hidden="true" /> {added} added. <a href="#/bucket">View list</a></p>}
    </main>
  )
}
