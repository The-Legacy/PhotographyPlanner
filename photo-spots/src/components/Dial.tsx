import { COLORS, type Sky } from '../lib/sun'

type Props = { sunPath: Sky[]; moonPath: Sky[]; sun: Sky; moon: Sky; core: Sky | null; sunrise: number | null; sunset: number | null }

const R = 92
// The dial is the sky seen from above: the rim is the horizon, the centre is overhead.
const at = (s: Sky): [number, number] => {
  const r = R * (1 - Math.max(0, s.altitude) / 90)
  const a = (s.bearing * Math.PI) / 180
  return [r * Math.sin(a), -r * Math.cos(a)]
}

function arc(path: Sky[]) {
  let d = ''
  let drawing = false
  for (const s of path) {
    if (s.altitude < 0) {
      drawing = false
      continue
    }
    const [x, y] = at(s)
    d += `${drawing ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
    drawing = true
  }
  return d
}

export default function Dial({ sunPath, moonPath, sun, moon, core, sunrise, sunset }: Props) {
  const [sx, sy] = at(sun)
  const [mx, my] = at(moon)
  const [cx, cy] = core ? at(core) : [0, 0]
  const rim = (b: number, color: string) => {
    const [x, y] = at({ bearing: b, altitude: 0 })
    return <circle cx={x} cy={y} r="4.5" fill={color} stroke="#0b1026" strokeWidth="1.5" />
  }
  return (
    <svg className="dial" viewBox="-120 -120 240 240" aria-hidden="true">
      <circle r={R} fill="#0b1026" fillOpacity="0.2" stroke="#0b1026" strokeOpacity="0.55" strokeWidth="5" />
      <circle r={R} fill="none" stroke="#fff" strokeWidth="1.5" />
      {Array.from({ length: 36 }, (_, i) => (
        <line key={i} y1={-R} y2={-R + (i % 9 ? 4 : 9)} stroke="#fff" strokeWidth={i % 9 ? 1 : 2} transform={`rotate(${i * 10})`} />
      ))}
      {['N', 'E', 'S', 'W'].map((c, i) => {
        const a = (i * Math.PI) / 2
        return <text key={c} x={Math.sin(a) * 107} y={-Math.cos(a) * 107} className="dial-letter">{c}</text>
      })}
      <path d={arc(moonPath)} fill="none" stroke={COLORS.moon} strokeWidth="1.5" strokeDasharray="2 4" />
      <path d={arc(sunPath)} fill="none" stroke="#0b1026" strokeOpacity="0.5" strokeWidth="6" />
      <path d={arc(sunPath)} fill="none" stroke={COLORS.sun} strokeWidth="3" />
      {sunrise !== null && rim(sunrise, COLORS.sunrise)}
      {sunset !== null && rim(sunset, COLORS.sunset)}
      {core && core.altitude > 0 && <circle cx={cx} cy={cy} r="6" fill={COLORS.core} stroke="#0b1026" strokeWidth="2" />}
      {moon.altitude > 0 && <circle cx={mx} cy={my} r="6.5" fill={COLORS.moon} stroke="#0b1026" strokeWidth="2" />}
      {sun.altitude > -0.9 && <circle cx={sx} cy={sy} r="9" fill={COLORS.sun} stroke="#0b1026" strokeWidth="2" />}
      <circle r="6" fill="#fff" stroke="#0b1026" strokeWidth="2.5" />
    </svg>
  )
}
