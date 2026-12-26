import { useVideoBeta, VideoBetaNotice, VideoBetaPill } from '@/features/studio-video/VideoBeta';
import { useId, useState, type ReactNode } from 'react';
import { Gift, Shuffle, Snowflake, TreePine } from 'lucide-react';
import {
  decorationLevels, holidayRandomizer, holidaySettings, holidayStyles, holidaySummary, holidayWindowLabel, snowLevels,
  type HolidaySettings,
} from '@/lib/studioHoliday';
import './HolidayControls.css';

const palettes = {
  classic: ['#174b38', '#c03137', '#f8cf7c'],
  champagne: ['#ae7742', '#e6bf83', '#fff5d9'],
  nordic: ['#446278', '#c2dcf0', '#fffcee'],
  woodland: ['#2b5740', '#938566', '#c6844c'],
  jewel: ['#01645a', '#862769', '#244da2'],
};
const outputs = { photo: 'Photo', video: 'Photo + video (5s)' };

function Levels<T extends string>({ label, items, value, onChange, disabledKey }: {
  label: ReactNode; items: Record<T, string>; disabledKey?: T; value: T; onChange: (value: T) => void;
}) {
  const group = useId();
  return <fieldset>
    <legend>{label}</legend>
    <div className="holiday-levels">
      {(Object.keys(items) as T[]).map(key => <label key={key}>
        <input className="sr-only" type="radio" name={group} value={key} disabled={disabledKey === key} checked={value === key} onChange={() => onChange(key)} />
        <span>{items[key]}</span>
      </label>)}
    </div>
  </fieldset>;
}

export function HolidayControls({ value, onChange, availableUntil, disabled }: {
  value: HolidaySettings; onChange: (next: HolidaySettings) => void; availableUntil?: string; disabled?: boolean;
}) {
  const { locked } = useVideoBeta();
  const [shuffle] = useState(holidayRandomizer);
  const santaHelp = useId();
  return <fieldset className="holiday-controls" disabled={disabled} aria-label="Christmas weather settings">
    <div className="holiday-heading">
      <span><Snowflake size={15} aria-hidden />{holidayWindowLabel(availableUntil)}</span>
      <button type="button" onClick={() => onChange(shuffle(value))}><Shuffle size={15} aria-hidden />Randomize</button>
    </div>
    <Levels label="Snow cover" items={snowLevels} value={value.snow} onChange={snow => onChange({ ...value, snow })} />
    <Levels label="Christmas decorations" items={decorationLevels} value={value.decorations}
      onChange={decorations => onChange({ ...value, decorations, style: decorations === 'off' ? 'classic' : value.style })} />
    {value.decorations !== 'off' && <label className="holiday-palette">
      <span><TreePine size={15} aria-hidden />Palette</span>
      <span className="holiday-swatches" aria-hidden>{palettes[value.style].map(color => <i key={color} style={{ backgroundColor: color }} />)}</span>
      <select value={value.style} onChange={event => onChange({ ...value, style: event.target.value as HolidaySettings['style'] })}>
        {Object.entries(holidayStyles).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>}
    {value.decorations === 'maximum' && <p className="holiday-sculptures">{value.snow === 'none'
      ? 'Adds snow sculptures on clear ground where space allows.'
      : 'Adds outdoor snow sculptures where space allows.'}</p>}
    <Levels label={<>Output <VideoBetaPill /></>} items={outputs} disabledKey={locked ? 'video' : undefined} value={value.santa || value.video ? 'video' : 'photo'}
      onChange={output => onChange(holidaySettings({ ...value, santa: false, video: output === 'video' }))} />
    <VideoBetaNotice source="holiday" />
    {locked && (value.video || value.santa) && <p>Select Photo to continue without a video.</p>}
    <div className="holiday-santa">
      <button type="button" role="switch" disabled={locked} aria-checked={!!value.santa} aria-describedby={santaHelp}
        onClick={() => onChange(holidaySettings({ ...value, santa: !value.santa }))}>
        <Gift size={15} aria-hidden />Add Santa<span aria-hidden />
      </button>
      <p id={santaHelp}>Santa includes a photo and a 5-second video. He lands out front, flies overhead or drops gifts from his sleigh to suit the scene.{value.santa && ' Choosing Photo turns Santa off.'}</p>
    </div>
    <span className="sr-only" aria-live="polite">{holidaySummary(value)}</span>
  </fieldset>;
}
