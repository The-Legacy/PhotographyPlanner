import type { Plan } from './store'

/** Share sheet on phones (installed iOS apps can't download), download elsewhere. */
export async function saveFile(name: string, type: string, text: string) {
  const file = new File([text], name, { type })
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (err) {
      if ((err as Error).name === 'AbortError') return
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '')
const esc = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')

type IcsEvent = { uid: string; at: number; minutes: number; title: string; alarm: string; extra?: string[] }

const calendar = (events: IcsEvent[]) => [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Photo Spots//EN',
  ...events.flatMap((e) => [
    'BEGIN:VEVENT', `UID:${e.uid}@photo-spots`, `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(e.at)}`, `DTEND:${stamp(e.at + e.minutes * 60_000)}`, `SUMMARY:${esc(e.title)}`, ...(e.extra ?? []),
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:${e.alarm}`, 'END:VALARM', 'END:VEVENT',
  ]),
  'END:VCALENDAR', '',
].join('\r\n')

export const planToIcs = (p: Plan, notes: string) => calendar([{
  uid: p.id, at: p.at, minutes: 60, title: `Shoot: ${p.name}`, alarm: '-PT1H',
  extra: [`LOCATION:${p.lat.toFixed(5)}\\, ${p.lng.toFixed(5)}`, `GEO:${p.lat};${p.lng}`, ...(notes ? [`DESCRIPTION:${esc(notes)}`] : [])],
}])

export const challengeToIcs = (seed: string, days: { iso: string; at: Date; focal: number }[]) =>
  calendar(days.map((d) => ({ uid: `daily-${seed}-${d.iso}`, at: d.at.getTime(), minutes: 15, title: `Photo of the day: ${d.focal}mm`, alarm: 'PT0M' })))
