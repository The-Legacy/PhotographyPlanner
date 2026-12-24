import { useState, type FormEvent } from 'react'
import { CalendarPlus, Check, ChevronLeft, ChevronRight, ExternalLink, Shuffle } from 'lucide-react'
import {
  COMMON_LENSES, dayNumber, promptFor, streaks, swap, webLink, type ChallengeDay, type ChallengeSettings,
} from '../lib/challenge'
import { driveLink, driveThumb, parseDriveLinks } from '../lib/drive'
import { challengeToIcs, saveFile } from '../lib/files'
import { newId } from '../lib/store'
import { addDays, deviceTz, fmtSpan, isoIn, minutesIn, zoned } from '../lib/time'

type Props = {
  settings: ChallengeSettings | null
  days: Map<string, ChallengeDay>
  now: Date
  onSave: (c: ChallengeSettings | ChallengeDay) => void
  onStart: (c: ChallengeSettings) => void
}

// Dates here are plain calendar days, so they're formatted as UTC to stay put.
const dateText = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString([], { ...o, timeZone: 'UTC' })
const clock = (m: number) => new Date(Date.UTC(2000, 0, 1, 0, m)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export default function DailyPage(props: Props) {
  const { settings, now, onSave, onStart } = props
  const [editing, setEditing] = useState(false)
  const today = isoIn(now, deviceTz)
  if (settings && !editing) return <Challenge {...props} settings={settings} today={today} onEdit={() => setEditing(true)} />
  return (
    <main className="page">
      <h1>{settings ? 'Challenge settings' : 'A photo a day'}</h1>
      <p className="sub">
        {settings ? 'Changes apply to today and later. Days you’ve finished keep their prompt.' : 'Each day you get one of your focal lengths and a time to shoot it, both picked at random.'}
      </p>
      <Setup
        settings={settings} today={today} onCancel={settings ? () => setEditing(false) : undefined}
        onDone={(s) => { (settings ? onSave : onStart)(s); setEditing(false) }}
      />
    </main>
  )
}

function Setup({ settings, today, onDone, onCancel }: { settings: ChallengeSettings | null; today: string; onDone: (s: ChallengeSettings) => void; onCancel?: () => void }) {
  const [lenses, setLenses] = useState(settings?.lenses ?? [24, 35, 50, 85])
  const [custom, setCustom] = useState('')
  const [from, setFrom] = useState(toInput(settings?.from ?? 540))
  const [to, setTo] = useState(toInput(settings?.to ?? 1200))
  // In December, a photo a day is most likely a New Year's resolution.
  const [start, setStart] = useState(settings?.start ?? (today.slice(5, 7) === '12' ? `${Number(today.slice(0, 4)) + 1}-01-01` : today))
  const [error, setError] = useState('')
  const options = [...new Set([...COMMON_LENSES, ...lenses])].sort((a, b) => a - b)

  const addCustom = () => {
    const mm = Math.round(Number(custom))
    if (!(mm >= 1 && mm <= 2000)) return setError('Enter a focal length from 1 to 2000 mm.')
    setLenses((l) => (l.includes(mm) ? l : [...l, mm]))
    setCustom('')
    setError('')
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const a = fromInput(from)
    const b = fromInput(to)
    if (!lenses.length) return setError('Choose at least one focal length.')
    if (!(b > a)) return setError('The latest time needs to be after the earliest.')
    onDone({ id: 'settings', lenses: [...lenses].sort((x, y) => x - y), from: a, to: b, start, seed: settings?.seed ?? newId() })
  }

  return (
    <form className="setup" onSubmit={submit}>
      <fieldset>
        <legend>Focal lengths you can shoot (mm)</legend>
        <div className="chips">
          {options.map((mm) => (
            <button type="button" key={mm} className={lenses.includes(mm) ? 'on' : ''} aria-pressed={lenses.includes(mm)} onClick={() => setLenses((l) => (l.includes(mm) ? l.filter((x) => x !== mm) : [...l, mm]))}>{mm}</button>
          ))}
        </div>
        <div className="drive-form">
          <label>Another focal length<input value={custom} inputMode="numeric" placeholder="60" onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom() } }} /></label>
          <button type="button" onClick={addCustom} disabled={!custom.trim()}>Add</button>
        </div>
      </fieldset>
      <div className="form setup-row">
        <label>Earliest time<input type="time" value={from} required onChange={(e) => setFrom(e.target.value)} /></label>
        <label>Latest time<input type="time" value={to} required onChange={(e) => setTo(e.target.value)} /></label>
        <label className="wide">First day<input type="date" value={start} required onChange={(e) => setStart(e.target.value)} /></label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="primary">{settings ? 'Save settings' : 'Start the challenge'}</button>
        {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  )
}
const toInput = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const fromInput = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

function Challenge({ settings, days, now, today, onSave, onEdit }: Props & { settings: ChallengeSettings; today: string; onEdit: () => void }) {
  const [picked, setPicked] = useState<string | null>(null)
  const started = today >= settings.start
  const iso = picked ?? today
  const stats = streaks(days, settings.start, today)
  const nextDays = Array.from({ length: 30 }, (_, i) => addDays(started ? today : settings.start, i))

  const remind = () => {
    const events = nextDays.map((d) => {
      const p = days.get(d) ?? promptFor(settings, d)
      return { iso: d, focal: p.focal, at: zoned(d, p.minutes, deviceTz) }
    }).filter((e) => e.at > now)
    void saveFile('photo-a-day.ics', 'text/calendar', challengeToIcs(settings.seed, events))
  }

  return (
    <main className="page">
      {started ? (
        <Day key={iso} iso={iso} today={today} now={now} settings={settings} day={days.get(iso)} onSave={onSave} onToday={() => setPicked(null)} />
      ) : (
        <>
          <h1>{dayNumber(settings.start, today) === 1 ? 'Starts tomorrow' : `Starts in ${dayNumber(settings.start, today)} days`}</h1>
          <p className="sub">Your first prompt appears here on {dateText(settings.start, { weekday: 'long', month: 'long', day: 'numeric' })}.</p>
          <div className="actions" style={{ marginTop: 16 }}><button className="primary" onClick={() => onSave({ ...settings, start: today })}>Start today instead</button></div>
        </>
      )}

      {started && (
        <dl className="tally">
          <div><dt>Current streak</dt><dd>{plural(stats.current, 'day')}</dd></div>
          <div><dt>Longest</dt><dd>{plural(stats.best, 'day')}</dd></div>
          <div><dt>Photos</dt><dd>{stats.total} of {stats.days}</dd></div>
        </dl>
      )}

      <Month key={`${settings.start} ${iso.slice(0, 7)}`} month={(started ? iso : settings.start).slice(0, 7)} picked={iso} today={today} start={settings.start} days={days} onPick={(d) => { setPicked(d === today ? null : d); document.querySelector('.page')?.scrollTo({ top: 0, behavior: 'smooth' }) }} />

      <h2>Reminders</h2>
      <p className="sub">Add the next 30 days to your calendar, with an alert when it’s time to shoot. It does show you those prompts ahead of time.</p>
      <div className="actions" style={{ marginTop: 12 }}>
        <button onClick={remind}><CalendarPlus size={16} /> Add 30 days to calendar</button>
        <button onClick={onEdit}>Challenge settings</button>
      </div>
    </main>
  )
}

function Day({ iso, today, now, settings, day, onSave, onToday }: {
  iso: string; today: string; now: Date; settings: ChallengeSettings; day: ChallengeDay | undefined; onSave: (d: ChallengeDay) => void; onToday: () => void
}) {
  const prompt = day ?? promptFor(settings, iso)
  const record: ChallengeDay = day ?? { id: iso, ...prompt, done: false, note: '' }
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const wait = zoned(iso, prompt.minutes, deviceTz).getTime() - now.getTime()
  const isToday = iso === today

  const addLink = (e: FormEvent) => {
    e.preventDefault()
    const drive = parseDriveLinks(url).items[0]
    const link = webLink(url)
    if (!drive && !link) return setError('Paste a full link that starts with https://')
    onSave({ ...record, done: true, ...(drive ? { drive } : { link: link! }) })
    setUrl('')
    setError('')
  }

  return (
    <>
      <p className="day-line">
        {isToday ? 'Today' : dateText(iso, { weekday: 'long', month: 'long', day: 'numeric' })}, day {dayNumber(iso, settings.start) + 1}
        {!isToday && <button className="linkish" onClick={onToday}>Back to today</button>}
      </p>
      <h1 className="focal">{prompt.focal}<small>mm</small></h1>
      <p className="focal-time">at {clock(prompt.minutes)}{isToday && !record.done && <span>{wait > 0 ? `in ${fmtSpan(wait)}` : wait > -3600_000 ? 'Time to shoot' : 'It’s past time, but the day isn’t over'}</span>}</p>
      <div className="actions" style={{ marginTop: 16 }}>
        <button className={record.done ? '' : 'primary'} aria-pressed={record.done} onClick={() => onSave({ ...record, done: !record.done })}><Check size={16} /> {record.done ? 'Done' : 'Mark as done'}</button>
        {isToday && !record.done && !record.swapped && (
          <button onClick={() => onSave({ ...record, ...swap(settings, prompt, minutesIn(now, deviceTz)), swapped: true })}><Shuffle size={16} /> Swap once</button>
        )}
      </div>

      {record.drive && <a className="day-photo" href={driveLink(record.drive)} target="_blank" rel="noreferrer"><DayPhoto src={driveThumb(record.drive)} /></a>}
      {record.link && <p className="day-link"><a href={record.link} target="_blank" rel="noreferrer"><ExternalLink size={16} /> {new URL(record.link).hostname.replace(/^www\./, '')}</a></p>}
      {(record.drive || record.link) && <button className="linkish" onClick={() => onSave({ ...record, drive: undefined, link: undefined })}>Remove links</button>}
      <form className="drive-form" onSubmit={addLink}>
        <label>Link to your post or Google Drive photo<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" inputMode="url" autoComplete="off" /></label>
        <button disabled={!url.trim()}>Add</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="editor" style={{ marginTop: 12 }}>
        <label>Notes<textarea rows={2} maxLength={2000} value={record.note} onChange={(e) => onSave({ ...record, note: e.target.value })} /></label>
      </div>
    </>
  )
}

function DayPhoto({ src }: { src: string }) {
  const [failed, setFailed] = useState(false)
  return failed ? <span><ExternalLink size={24} /> Open in Drive</span> : <img src={src} alt="Your photo for this day" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
}

function Month({ month: first, picked, today, start, days, onPick }: { month: string; picked: string; today: string; start: string; days: Map<string, ChallengeDay>; onPick: (iso: string) => void }) {
  const [month, setMonth] = useState(first)
  const [y, m] = month.split('-').map(Number)
  const shift = (n: number) => new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)
  const blanks = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const last = today > start ? today : start
  return (
    <section aria-label="Calendar">
      <div className="month-head">
        <h2>{dateText(`${month}-01`, { month: 'long', year: 'numeric' })}</h2>
        <button className="icon" aria-label="Previous month" disabled={month <= start.slice(0, 7)} onClick={() => setMonth(shift(-1))}><ChevronLeft size={22} /></button>
        <button className="icon" aria-label="Next month" disabled={month >= last.slice(0, 7)} onClick={() => setMonth(shift(1))}><ChevronRight size={22} /></button>
      </div>
      <div className="month">
        {Array.from({ length: 7 }, (_, i) => <span key={i} className="weekday" aria-hidden="true">{dateText(`2023-01-0${i + 1}`, { weekday: 'narrow' })}</span>)}
        {Array.from({ length: count }, (_, i) => {
          const iso = `${month}-${String(i + 1).padStart(2, '0')}`
          const d = days.get(iso)
          const open = iso >= start && iso <= today
          const state = d?.done ? 'done' : open && iso < today ? 'missed' : ''
          return (
            <button
              key={iso} disabled={!open} onClick={() => onPick(iso)} style={i ? undefined : { gridColumnStart: blanks + 1 }}
              className={`${state} ${iso === today ? 'today' : ''} ${iso === picked && open ? 'picked' : ''}`}
              aria-label={`${dateText(iso, { month: 'long', day: 'numeric' })}${state === 'done' ? `, done with ${d!.focal}mm` : state === 'missed' ? ', no photo' : ''}`}
            >
              {d?.done && d.drive && <img src={driveThumb(d.drive)} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => e.currentTarget.remove()} />}
              <b>{i + 1}</b>{d?.done && <small>{d.focal}</small>}
            </button>
          )
        })}
      </div>
    </section>
  )
}
