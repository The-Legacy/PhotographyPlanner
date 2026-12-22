import { compass, type Night } from '../lib/sun'
import { fmtTime } from '../lib/time'
import { hourAt, type Forecast } from '../lib/weather'

type Props = { night: Night; tz: string; forecast: Forecast | null; onJump: (t: Date) => void }

export default function NightTab({ night, tz, forecast, onJump }: Props) {
  const { dark, core, moonShare, fraction } = night
  const cloud = core && hourAt(forecast, core.peak)
  const moonlit = moonShare * fraction
  return (
    <>
      <div className="lead">
        <h3>Milky Way core</h3>
        {core ? (
          <>
            <p className="big">{fmtTime(core.start, tz)} to {fmtTime(core.end, tz)}</p>
            <p>
              Highest at {fmtTime(core.peak, tz)}: {Math.round(core.peakSky.altitude)}° up in the {compass(core.peakSky.bearing)}.{' '}
              {moonlit < 0.1 ? 'The moon won’t interfere.' : moonlit < 0.4 ? 'Some moonlight will soften it.' : 'Moonlight will wash it out.'}
              {cloud && ` ${cloud.cloud}% cloud forecast.`}
            </p>
            <button className="primary" onClick={() => onJump(core.peak)}>Show on map</button>
          </>
        ) : (
          <p>{dark ? 'The core doesn’t climb above 10° in a dark sky tonight. In the northern hemisphere it’s best from March to September.' : 'The sky never gets fully dark here tonight.'}</p>
        )}
      </div>
      <h3>Darkness</h3>
      <dl className="rows">
        <div><dt>Fully dark</dt><dd>{dark ? `${fmtTime(dark.start, tz)} to ${fmtTime(dark.end, tz)}` : 'Not tonight'}</dd></div>
        <div><dt>Moon</dt><dd>{Math.round(fraction * 100)}% lit</dd></div>
      </dl>
      <p className="hint">Covers the night starting on the evening of the chosen date. City glow isn’t included.</p>
    </>
  )
}
