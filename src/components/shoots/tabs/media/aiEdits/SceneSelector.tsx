import { sceneLabel } from './editLabels';
import { useState } from 'react';
import { ChevronDown, House, MapPin } from 'lucide-react';
import type { EditSignal } from '@/services/lightboxAiEdits';
import type { LightboxAiSession } from './useLightboxAiEdits';

const sceneSignals: Record<'exterior' | 'interior', [EditSignal, string][]> = {
  exterior: [['lawn', 'Visible lawn'], ['sky', 'Visible sky'], ['daylight', 'Daylight'], ['portraitSuitable', 'Suitable for portrait crop']],
  interior: [['emptyRoom', 'Empty room'], ['clutter', 'Visible clutter'], ['daylight', 'Daylight'], ['portraitSuitable', 'Suitable for portrait crop']],
};
export function SceneSelector({ session }: { session: LightboxAiSession }) {
  const scene = session.catalog!.scene;
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<'exterior' | 'interior'>('exterior');
  const [signals, setSignals] = useState<Partial<Record<EditSignal, boolean>>>({});
  return <div className="ai-scene-selector">
    <button type="button" className="ai-scene-pill" aria-label={'Change scene, ' + sceneLabel(scene)} aria-expanded={open}
      onClick={() => { setOpen(!open); setChoice(scene.scene === 'interior' ? 'interior' : 'exterior'); setSignals(scene.signals ?? {}); }}>
      <House aria-hidden />{sceneLabel(scene)}<ChevronDown aria-hidden />
    </button>
    {open && <form className="ai-scene-form" onSubmit={async event => {
      event.preventDefault(); if (await session.correct(choice, signals)) setOpen(false);
    }}>
      <label><MapPin aria-hidden /> Scene<select value={choice} onChange={event => { setChoice(event.target.value as typeof choice); setSignals({}); }}>
        <option value="exterior">Exterior</option><option value="interior">Interior</option>
      </select></label>
      <fieldset><legend>What’s in the photo?</legend>{sceneSignals[choice].map(([signal, label]) => <label key={signal}>
        <input type="checkbox" checked={Boolean(signals[signal])} onChange={event => setSignals(current => ({ ...current, [signal]: event.target.checked }))} />{label}
      </label>)}</fieldset>
      <div><button type="button" onClick={() => setOpen(false)}>Cancel</button><button type="submit" disabled={session.busy}>Update scene</button></div>
    </form>}
  </div>;
}
