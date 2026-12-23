import { useEffect, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { Spot } from '../lib/store'

type Props = {
  spot: Spot
  onDelete: (s: Spot) => void
  /** Given on the bucket list, where a place can also just leave the list. */
  onUnlist?: (s: Spot) => void
  className?: string
  label?: string
}

export default function DeleteButton({ spot, onDelete, onUnlist, className = 'icon', label }: Props) {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <button className={className} onClick={() => setAsking(true)} aria-label={label ? undefined : `Delete ${spot.name}`}><Trash2 size={label ? 16 : 19} />{label}</button>
      {asking && <Ask spot={spot} onDelete={onDelete} onUnlist={onUnlist} onClose={() => setAsking(false)} />}
    </>
  )
}

function Ask({ spot, onDelete, onUnlist, onClose }: Pick<Props, 'spot' | 'onDelete' | 'onUnlist'> & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    d?.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog ref={dialog} className="ask" aria-labelledby="ask-title" onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div>
        <h2 id="ask-title">{onUnlist ? `Remove “${spot.name}”?` : `Delete “${spot.name}”?`}</h2>
        <p>{onUnlist ? 'You can keep it in your spots, or delete it with its notes and photo links.' : 'Its notes and photo links go too. This can’t be undone.'}</p>
        {onUnlist && <button className="primary" onClick={() => { onClose(); onUnlist(spot) }}>Take off the list, keep the spot</button>}
        <button className="danger-fill" onClick={() => { onClose(); onDelete(spot) }}>Delete spot</button>
        <button onClick={onClose}>Cancel</button>
      </div>
    </dialog>
  )
}
