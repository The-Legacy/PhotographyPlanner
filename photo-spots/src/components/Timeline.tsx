import { useRef, type PointerEvent } from 'react'
import { COLORS, skyColor, type Sky } from '../lib/sun'

type Props = {
  sunPath: Sky[]
  moonPath: Sky[]
  /** Cloud cover 0–100 for each hour, where the forecast reaches. */
  clouds: (number | null)[]
  minutes: number
  timeText: string
  altitude: number
  onScrub: (minutes: number) => void
}

export default function Timeline({ sunPath, moonPath, clouds, minutes, timeText, altitude, onScrub }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const span = Math.max(20, ...sunPath.map((s) => Math.abs(s.altitude)))
  const y = (alt: number) => 56 - (Math.max(-span, Math.min(span, alt)) / span) * 38
  const line = (path: Sky[]) => path.map((s, i) => `${i ? 'L' : 'M'}${((i / (path.length - 1)) * 1440).toFixed(0)} ${y(s.altitude).toFixed(1)}`).join('')
  const sky = `linear-gradient(to right, ${sunPath.map((s, i) => `${skyColor(s.altitude)} ${((i / (sunPath.length - 1)) * 100).toFixed(1)}%`).join()})`

  const scrub = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    onScrub(Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 1439))
  }

  return (
    <div className="timeline">
      <div
        ref={box}
        className="sky"
        style={{ background: sky }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          scrub(e)
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && scrub(e)}
      >
        <div className="clouds" aria-hidden="true">
          {clouds.map((c, i) => <i key={i} style={{ opacity: (c ?? 0) / 100 }} />)}
        </div>
        <svg viewBox="0 0 1440 100" preserveAspectRatio="none" aria-hidden="true">
          <rect y={y(0)} width="1440" height="60" fill="#0b1026" opacity="0.32" />
          <path d={line(moonPath)} className="moon-line" />
          <path d={line(sunPath)} className="sun-casing" />
          <path d={line(sunPath)} className="sun-line" />
        </svg>
        <div className="playhead" style={{ left: `${(minutes / 1440) * 100}%` }}>
          <b style={{ top: `${y(altitude)}%`, background: altitude > -0.9 ? COLORS.sun : '#fff' }} />
        </div>
        <input
          type="range" min={0} max={1439} step={5} value={minutes} aria-label="Time of day" aria-valuetext={timeText}
          onChange={(e) => onScrub(Number(e.target.value))}
        />
      </div>
      <div className="ticks" aria-hidden="true">
        {['12a', '3a', '6a', '9a', '12p', '3p', '6p', '9p', '12a'].map((t, i) => <span key={i} style={{ left: `${i * 12.5}%` }}>{t}</span>)}
      </div>
    </div>
  )
}
