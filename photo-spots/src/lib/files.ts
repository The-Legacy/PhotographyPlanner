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

export function planToIcs(p: Plan, notes: string) {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Photo Spots//EN', 'BEGIN:VEVENT',
    `UID:${p.id}@photo-spots`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(p.at)}`, `DTEND:${stamp(p.at + 3600_000)}`,
    `SUMMARY:${esc(`Shoot: ${p.name}`)}`, `LOCATION:${p.lat.toFixed(5)}\\, ${p.lng.toFixed(5)}`, `GEO:${p.lat};${p.lng}`,
    ...(notes ? [`DESCRIPTION:${esc(notes)}`] : []),
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Shoot reminder', 'TRIGGER:-PT1H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n')
}
