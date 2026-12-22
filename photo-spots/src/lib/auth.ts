import { useEffect, useState } from 'react'
import { createClient, type AuthError } from '@supabase/supabase-js'
import type { Remote, Row } from './library'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/** Null until the project's Supabase settings are filled in; the app then runs without accounts. */
export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null

export type User = { id: string; email: string }
const REMEMBER = 'photo-spots:account:v1'

function remembered(): User | null {
  if (!supabase) return null
  try {
    return JSON.parse(localStorage.getItem(REMEMBER) ?? 'null')
  } catch {
    return null
  }
}

/**
 * The signed-in person. Remembered separately from the session, because a session
 * can't be refreshed offline and their spots should still open without signal.
 */
export function useUser() {
  const [user, setUser] = useState<User | null>(remembered)
  const [recovering, setRecovering] = useState(false)
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        const next = { id: session.user.id, email: session.user.email ?? '' }
        localStorage.setItem(REMEMBER, JSON.stringify(next))
        setUser((u) => (u?.id === next.id && u.email === next.email ? u : next))
      } else if (event === 'SIGNED_OUT') {
        localStorage.removeItem(REMEMBER)
        setUser(null)
      }
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  return { user, recovering, doneRecovering: () => setRecovering(false) }
}

type DbRow = { kind: Row['kind']; id: string; data: Row['data']; updated_at: number; deleted: boolean }
const PAGE = 500

export function remoteFor(userId: string): Remote | null {
  const db = supabase
  if (!db) return null
  // Never sync one person's items through someone else's session.
  const check = async () => {
    const { data } = await db.auth.getSession()
    if (data.session?.user.id !== userId) throw new Error('No session for this account')
  }
  return {
    async pull() {
      await check()
      const all: DbRow[] = []
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await db.from('items').select('kind,id,data,updated_at,deleted')
          .eq('user_id', userId).order('kind').order('id').range(from, from + PAGE - 1)
        if (error) throw error
        all.push(...(data as DbRow[]))
        if (data.length < PAGE) break
      }
      return all.map((r) => ({ kind: r.kind, id: r.id, data: r.data, updatedAt: Number(r.updated_at), deleted: r.deleted }))
    },
    async push(rows) {
      await check()
      for (let i = 0; i < rows.length; i += PAGE) {
        const { error } = await db.from('items').upsert(
          rows.slice(i, i + PAGE).map((r) => ({ user_id: userId, kind: r.kind, id: r.id, data: r.data, updated_at: r.updatedAt, deleted: r.deleted })),
          { onConflict: 'user_id,kind,id' },
        )
        if (error) throw error
      }
    },
  }
}

export function authMessage(e: AuthError) {
  switch (e.code) {
    case 'invalid_credentials': return 'That email and password don’t match an account.'
    case 'user_already_exists':
    case 'email_exists': return 'There’s already an account with that email. Sign in instead.'
    case 'weak_password': return 'Choose a longer or less common password.'
    case 'email_not_confirmed': return 'Confirm your email first. Check your inbox for the link.'
    case 'same_password': return 'That’s already your password. Choose a new one.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Too many tries. Wait a few minutes, then try again.'
  }
  return e.status ? `Something went wrong: ${e.message}` : 'Couldn’t reach the server. Check your connection and try again.'
}
