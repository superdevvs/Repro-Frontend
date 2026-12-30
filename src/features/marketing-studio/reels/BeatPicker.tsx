import { AudioLines, Images, Pause, Play, Sparkles } from 'lucide-react';
import type { Recipe } from './reelModel';
import { beatTitle } from './beatMusic';
import './beatPicker.css';

const library = [
  ['manor', 'Manor in motion', 120, 'Original'],
  ['pulse', 'After hours', 124, 'Dance'],
  ['lofi', 'Sunday light', 96, 'Lo-fi'],
  ['cinema', 'Quiet rooms', 80, 'Cinematic'],
] as const;

type Props = {
  r: Recipe;
  patch: (changes: Partial<Recipe>) => void;
  preview?: () => void;
  replace: () => void;
  playing?: boolean;
};

export function BeatPicker({ r, patch, preview, playing, replace }: Props) {
  const generated = r.beat?.kind === 'neural' && r.sound !== 'off';
  const selected = r.sound === 'off' ? 'off' : generated ? 'neural' :
    r.beat?.kind === 'studio' ? r.sound : 'manor';
  function choose(id: string) {
    if (id === 'off') return patch({ sound: 'off' });
    const track = library.find(t => t[0] === id);
    if (!track) return;
    patch({ beat: { kind: id === 'manor' ? 'manor' : 'studio' },
      sound: track[0] === 'manor' ? 'pulse' : track[0], bpm: track[2] });
  }
  function generate(mood: Recipe['sound']) {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const track = library.find(t => t[0] === mood) ?? library[1];
    patch({ beat: { kind: 'neural', seed }, sound: track[0] === 'manor' ? 'pulse' : track[0],
      bpm: generated && mood === r.sound ? r.bpm : track[2] });
  }
  return (
    <>
      <div className="rs-box rs-beat">
        <div className="rs-row">
          <AudioLines aria-hidden />
          <b>Beat tour</b>
          <small>{r.bpm} BPM</small>
        </div>
        <label>
          Soundtrack
          <select value={selected} onChange={event => choose(event.target.value)}>
            {library.map(([id, title, bpm, genre]) => (
              <option key={id} value={id}>{title} · {genre} · {bpm}</option>
            ))}
            {generated && <option value="neural">{beatTitle(r)}</option>}
            <option value="off">No music</option>
          </select>
        </label>
        <p>{r.shots.some(s => s.photo)
          ? r.shots.some((s, i) => s.photo && s.focus && i < r.shots.length - 1)
            ? 'Selected details move with the music. Change a subject in Shots.'
            : 'Camera movement only. Choose a subject in Shots to make it move.'
          : 'Photo movement and highlights follow the bass and accents in your track.'}</p>
        {preview && <button className="rs-primary" onClick={preview}>
          {playing ? <Pause /> : <Play />} {playing ? 'Pause tour' : 'Preview tour'}
        </button>}
      </div>
      <div className="rs-beat rs-generate">
        <button onClick={() => generate(r.sound)}>
          <Sparkles /> {generated ? 'Generate another score' : 'Generate AI music'}
        </button>
        {generated && <label>
          AI style
          <select value={r.sound} onChange={e => generate(e.target.value as Recipe['sound'])}>
            <option value="pulse">Dance</option>
            <option value="lofi">Lo-fi</option>
            <option value="cinema">Cinematic</option>
          </select>
        </label>}
        <small aria-live="polite">{generated && r.beat?.kind === 'neural'
          ? 'Score ' + r.beat.seed.toString(36).toUpperCase() + ' · Save the project to keep this score'
          : 'Create a new instrumental on this device.'}</small>
      </div>
      <button onClick={replace}><Images /> Choose photos or video</button>
    </>
  );
}
