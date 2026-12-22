import { useEffect, useState } from 'react'
import { LoaderCircle, Search, X } from 'lucide-react'
import { parseCoords, search, type Hit } from '../lib/geo'
import type { LatLng } from '../lib/sun'

export default function SearchBar({ near, onPick }: { near: LatLng; onPick: (h: Hit) => void }) {
  const [q, setQ] = useState('')
  const [result, setResult] = useState<{ q: string; hits: Hit[]; failed?: boolean }>({ q: '', hits: [] })
  const { lat, lng } = near
  const query = q.trim()
  const coords = parseCoords(query)
  const active = query.length >= 3 && !coords

  useEffect(() => {
    if (!active) return
    const ctl = new AbortController()
    const wait = setTimeout(() => {
      search(query, { lat, lng }, ctl.signal).then(
        (hits) => setResult({ q: query, hits }),
        () => !ctl.signal.aborted && setResult({ q: query, hits: [], failed: true }),
      )
    }, 350)
    return () => {
      clearTimeout(wait)
      ctl.abort()
    }
  }, [active, query, lat, lng])

  const done = result.q === query
  const hits = coords ? [coords] : active ? result.hits : []
  const pick = (h: Hit) => {
    onPick(h)
    setQ('')
    ;(document.activeElement as HTMLElement | null)?.blur()
  }

  return (
    <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); if (hits[0] && (coords || done)) pick(hits[0]) }}>
      <div className="search-field">
        {active && !done ? <LoaderCircle className="spin" size={18} /> : <Search size={18} />}
        <input
          value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setQ('')}
          placeholder="Search places or coordinates" aria-label="Search places or coordinates" enterKeyHint="search" autoComplete="off"
        />
        {q && <button type="button" className="icon" onClick={() => setQ('')} aria-label="Clear search"><X size={18} /></button>}
      </div>
      {(hits.length > 0 || (active && done)) && (
        <ul className="hits">
          {hits.map((h, i) => (
            <li key={i}><button type="button" onClick={() => pick(h)}><b>{h.name}</b><span>{h.detail}</span></button></li>
          ))}
          {active && done && !hits.length && (
            <li className="hint">{result.failed ? 'Search needs a connection. Try again when you have signal.' : `No places found for “${query}”.`}</li>
          )}
        </ul>
      )}
    </form>
  )
}
