import type { Recipe, Shot } from './reelModel';

export const isBeat = (recipe?: Pick<Recipe, 'id'>) => recipe?.id === 9001;
// The pre-rendered break belongs to one sample photo. Changing a room,
// tracing a new subject or bringing in any client footage retires it.
export const hasBrettBreak = (recipe: Recipe, shot?: Shot) =>
  !!(isBeat(recipe) && shot?.demoStill === 9 && shot === recipe.shots[8] && shot.fx !== 'split' &&
    shot.focus?.brettBreak &&
    recipe.shots.every(s => !s.source && !!s.demoStill));

export type BeatSelection =
  | { kind: 'manor' | 'studio' }
  | { kind: 'neural'; seed: number };

export function validBeat(value: BeatSelection) {
  return !!value && (value.kind === 'studio' || value.kind === 'manor' ||
    (value.kind === 'neural' && Number.isInteger(value.seed) && value.seed >= 0 && value.seed < 2 ** 32));
}

export function beatTitle(r: Recipe) {
  if (r.sound === 'off') return 'Off';
  if (r.beat?.kind === 'neural') return 'AI · ' + r.sound;
  if (r.beat?.kind === 'studio') return r.sound === 'pulse' ? 'After hours' : r.sound === 'lofi' ? 'Sunday light' : 'Quiet rooms';
  return 'Manor in motion';
}

export const beatKey = (r: Recipe) => isBeat(r)
  ? [r.beat?.kind ?? 'manor', r.sound, r.bpm, r.beat?.kind === 'neural' ? r.beat.seed : ''].join(':')
  : '';

const fps = 100;
const empty = { bass: 0, energy: 0, attack: 0 };
const analysis = new Map<string, ReturnType<typeof analyse>>();

export function analyse(wave: AudioBuffer) {
  // Track the low band and transient energy separately, in 10ms windows.
  const left = wave.getChannelData(0);
  const right = wave.numberOfChannels > 1 ? wave.getChannelData(1) : left;
  const step = Math.max(1, Math.round(wave.sampleRate / fps));
  const a = 1 - Math.exp((-2 * Math.PI * 145) / wave.sampleRate);
  let low = 0, previous = 0, body = 0;
  const frames: (typeof empty)[] = [];
  for (let j = 0; j < left.length; j += step) {
    let full = 0, sub = 0;
    const end = Math.min(left.length, j + step);
    for (let i = j; i < end; i++) {
      const x = (left[i] + right[i]) * 0.5;
      low += (x - low) * a;
      full += x * x;
      sub += low * low;
    }
    const level = Math.sqrt(full / step);
    const attack = Math.max(0, level - previous * 1.15);
    previous += (level - previous) * 0.23;
    body += (level - body) * 0.1;
    frames.push({ energy: body, bass: Math.sqrt(sub / step), attack });
  }
  for (const band of ['energy', 'bass', 'attack'] as const) {
    const values = frames.map(f => f[band]).sort((x, y) => x - y);
    const peak = Math.max(0.01, values[Math.floor(values.length * 0.975)] || 0);
    let hold = 0;
    for (const f of frames) {
      hold = Math.max(hold * (band === 'attack' ? 0.87 : 0.91), Math.min(1, f[band] / peak));
      f[band] = hold;
    }
  }
  return { frames, duration: wave.duration };
}

export function rememberBeat(r: Recipe, wave: AudioBuffer) {
  const key = beatKey(r);
  if (!key || analysis.has(key)) return;
  if (analysis.size >= 8) analysis.delete(analysis.keys().next().value);
  analysis.set(key, analyse(wave));
}

export function beatAt(r: Recipe, t: number) {
  if (!isBeat(r) || r.sound === 'off' || r.volume === 0) return empty;
  const env = analysis.get(beatKey(r));
  if (!env) return empty;
  return env.frames[Math.floor((Math.max(0, t) % env.duration) * fps)] ?? empty;
}

let original: Promise<AudioBuffer> | undefined;
export function manor(ctx: BaseAudioContext) {
  original ??= fetch('/studio-video/beat/manor.mp3', { signal: AbortSignal.timeout(30000), priority: 'high' })
    .then(async response => {
      if (!response.ok) throw Error();
      return ctx.decodeAudioData(await response.arrayBuffer());
    })
    .catch(() => {
      original = undefined;
      throw Error('Music could not load. Retry or select a Studio track.');
    });
  return original;
}
