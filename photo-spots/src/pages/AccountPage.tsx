import { useRef, useState, type FormEvent } from 'react'
import { Download, Upload } from 'lucide-react'
import { authMessage, supabase, type User } from '../lib/auth'
import { saveFile } from '../lib/files'
import type { Library } from '../lib/library'
import { parseBackup } from '../lib/store'

type Props = { user: User | null; recovering: boolean; doneRecovering: () => void; library: Library; why?: string }
type Mode = 'in' | 'up' | 'forgot'

export default function AccountPage({ user, recovering, doneRecovering, library, why }: Props) {
  return (
    <main className="page">
      {user && recovering ? <NewPassword onDone={doneRecovering} />
        : user ? <SignedIn user={user} library={library} />
          : supabase ? <SignIn count={library.snapshot().spots.length} why={why} />
            : (
              <>
                <h1>Account</h1>
                <p className="sub">Sign-in isn’t set up on this copy of the app yet. Everything else works, and your spots are saved on this device.</p>
              </>
            )}
      {(user || !supabase || library.snapshot().spots.length > 0) && <Backup library={library} canRestore={!!user || !supabase} />}
      <h2>Where the data comes from</h2>
      <p className="sub">
        Weather by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>, search by{' '}
        <a href="https://photon.komoot.io/" target="_blank" rel="noreferrer">Photon</a>, maps by{' '}
        <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a> and Esri, photos by{' '}
        <a href="https://commons.wikimedia.org/" target="_blank" rel="noreferrer">Wikimedia Commons</a>. They receive the places you view or search for.
      </p>
    </main>
  )
}

function SignIn({ count, why }: { count: number; why?: string }) {
  const [mode, setMode] = useState<Mode>('in')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState('')
  const change = (m: Mode) => { setMode(m); setError('') }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const email = String(form.get('email')).trim()
    const password = String(form.get('password') ?? '')
    const back = location.origin + location.pathname
    setBusy(true)
    setError('')
    const auth = supabase!.auth
    if (mode === 'in') {
      const { error } = await auth.signInWithPassword({ email, password })
      if (error) setError(authMessage(error))
    } else if (mode === 'up') {
      const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: back } })
      if (error) setError(authMessage(error))
      else if (!data.session) setSent(`We sent a link to ${email}. Open it to confirm your account, then come back here and sign in.`)
    } else {
      const { error } = await auth.resetPasswordForEmail(email, { redirectTo: back })
      if (error) setError(authMessage(error))
      else setSent(`If ${email} has an account, a reset link is on its way. Open it in this browser.`)
    }
    setBusy(false)
  }

  if (sent) {
    return (
      <>
        <h1>Check your email</h1>
        <p className="sub">{sent}</p>
        <button className="linkish" onClick={() => { setSent(''); change('in') }}>Back to sign in</button>
      </>
    )
  }

  const title = { in: 'Sign in', up: 'Create account', forgot: 'Reset password' }[mode]
  const heading = mode === 'forgot' || !why ? title : mode === 'in' ? why : why.replace('Sign in', 'Create an account')
  return (
    <>
      <h1>{heading}</h1>
      <p className="sub">
        {mode === 'forgot' ? 'Enter your email and we’ll send a link to choose a new password.' : 'An account is free, and keeps your spots, shoots and bucket list on every device you use.'}
        {mode !== 'forgot' && count > 0 && ` The ${count === 1 ? 'spot' : `${count} spots`} on this device will move into the account.`}
      </p>
      <form className="form" onSubmit={submit}>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        {mode !== 'forgot' && (
          <label>Password<input name="password" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={mode === 'up' ? 8 : undefined} required /></label>
        )}
        {mode === 'up' && <p className="hint">At least 8 characters.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{mode === 'forgot' ? 'Send reset link' : title}</button>
      </form>
      {mode === 'in' ? (
        <>
          <button className="linkish" onClick={() => change('up')}>Create an account</button><br />
          <button className="linkish" onClick={() => change('forgot')}>Forgot your password?</button>
        </>
      ) : <button className="linkish" onClick={() => change('in')}>Sign in instead</button>}
    </>
  )
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const [error, setError] = useState('')
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const { error } = await supabase!.auth.updateUser({ password: String(new FormData(e.currentTarget).get('password')) })
    if (error) setError(authMessage(error))
    else onDone()
  }
  return (
    <>
      <h1>Choose a new password</h1>
      <form className="form" onSubmit={submit}>
        <label>New password<input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary">Save password</button>
      </form>
    </>
  )
}

function SignedIn({ user, library }: { user: User; library: Library }) {
  const { status, unsynced } = library.snapshot()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const text = status === 'syncing' ? 'Syncing…'
    : status === 'failed' ? `Couldn’t sync. ${unsynced ? `${unsynced} ${unsynced === 1 ? 'change is' : 'changes are'} saved on this device and will sync later.` : 'It will try again when you’re online.'}`
      : unsynced ? 'Saving your changes…' : 'Everything is synced.'

  const signOut = async () => {
    setBusy(true)
    setError('')
    const safe = await library.sync()
    const left = library.snapshot().unsynced
    if (safe || !left || confirm(`${left} ${left === 1 ? 'change hasn’t' : 'changes haven’t'} synced and will be lost. Sign out anyway?`)) {
      const { error } = await supabase!.auth.signOut({ scope: 'local' })
      if (error) setError(authMessage(error))
      else library.forget()
    }
    setBusy(false)
  }

  const deleteAccount = async () => {
    if (!confirm('Delete your account and every spot and shoot in it? This can’t be undone.')) return
    setBusy(true)
    const { error } = await supabase!.rpc('delete_account')
    if (error) setError('Couldn’t delete the account. Check your connection and try again.')
    else {
      library.forget()
      await supabase!.auth.signOut({ scope: 'local' })
    }
    setBusy(false)
  }

  return (
    <>
      <h1>Account</h1>
      <p className="sub">Signed in as {user.email}</p>
      <p className="sub" role="status">{text}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions" style={{ marginTop: 16 }}>
        <button onClick={() => void library.sync()} disabled={status === 'syncing'}>Sync now</button>
        <button onClick={signOut} disabled={busy}>Sign out</button>
      </div>
      <button className="danger" style={{ marginTop: 14 }} onClick={deleteAccount} disabled={busy}>Delete account</button>
    </>
  )
}

function Backup({ library, canRestore }: { library: Library; canRestore: boolean }) {
  const { spots, plans, challenge, days, full } = library.snapshot()
  const [message, setMessage] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const restore = async (f: File) => {
    try {
      const b = parseBackup(await f.text())
      const added = library.add(b.spots, b.plans, b.challenge)
      setMessage(added ? `Added ${added} ${added === 1 ? 'item' : 'items'} from the backup.` : 'Everything in that backup is already here.')
    } catch {
      setMessage('That file isn’t a Photo Spots backup.')
    }
  }
  return (
    <>
      <h2>Backup</h2>
      <p className="sub">Save your spots and shoots as a file{canRestore && ', or add them back from one'}.</p>
      {full && <p className="error" role="alert">This device is out of storage, so recent changes may not be saved. Back up now.</p>}
      <div className="actions" style={{ marginTop: 12 }}>
        <button disabled={!spots.length && !plans.length && !challenge} onClick={() => saveFile('photo-spots-backup.json', 'application/json', JSON.stringify({ spots, plans, challenge: [...(challenge ? [challenge] : []), ...days.values()] }, null, 2))}><Download size={16} /> Back up</button>
        {canRestore && <button onClick={() => file.current?.click()}><Upload size={16} /> Restore</button>}
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void restore(f)
          e.target.value = ''
        }} />
      </div>
      <p className="hint" role="status" style={{ marginTop: 8 }}>{message}</p>
    </>
  )
}
