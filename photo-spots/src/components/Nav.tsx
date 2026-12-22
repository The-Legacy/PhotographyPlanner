import { Bookmark, CalendarDays, CircleUser, ListOrdered, Map as MapIcon, Sun } from 'lucide-react'
import type { Page } from '../lib/router'

const ITEMS = [
  ['today', 'Today', Sun], ['map', 'Map', MapIcon], ['bucket', 'Bucket', ListOrdered], ['spots', 'Spots', Bookmark], ['shoots', 'Shoots', CalendarDays], ['account', 'Account', CircleUser],
] as const

export default function Nav({ page }: { page: Page }) {
  return (
    <nav className="nav" aria-label="Main">
      {ITEMS.map(([id, label, Icon]) => (
        <a key={id} href={`#/${id}`} aria-current={page === id ? 'page' : undefined}><Icon size={22} aria-hidden="true" />{label}</a>
      ))}
    </nav>
  )
}
