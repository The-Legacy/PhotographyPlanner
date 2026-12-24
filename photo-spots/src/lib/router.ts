import { useSyncExternalStore } from 'react'

// Pages live after the # so every address works offline and on any static host.
const read = () => location.hash.replace(/^#\/?/, '')
const subscribe = (fn: () => void) => {
  addEventListener('hashchange', fn)
  return () => removeEventListener('hashchange', fn)
}

export const PAGES = ['today', 'map', 'daily', 'bucket', 'spots', 'shoots', 'account'] as const
export type Page = (typeof PAGES)[number]

export function useRoute(): { page: Page; id: string | null } {
  const [page, id] = useSyncExternalStore(subscribe, read).split('/')
  return { page: PAGES.find((p) => p === page) ?? 'today', id: id || null }
}

export const go = (path: string) => {
  location.hash = `/${path}`
}
