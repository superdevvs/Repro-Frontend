import { continuesTake, duration, hasReelAudio, startAt, sourceKey, sourceWindow, type Recipe } from './reelModel';
import { beatKey, isBeat, manor, rememberBeat } from './beatMusic';
// Original score for the Reel Studio. Nothing is fetched or sampled from a record.
// Write eight bars of stereo PCM once. Seeking starts at the right point in the phrase,
// including the tails of earlier notes. The audio clock drives both music and cut accents.
const RATE = 24000;
const TAU = 2 * Math.PI;
const { sin, exp, min, max, round } = Math;
function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
}
function wave(seconds, fn) {
  const out = new Float32Array(round(seconds * RATE));
  for (let i = 0; i < out.length; ++i) {
    const t = i / RATE;
    out[i] = fn(t, TAU * 220 * t) * min(1, t * 430, (seconds - t) * 100);
  }
  return out;
}
function makeInstruments() {
  const rand = random(241),
    air = random(590);
  let last = 0,
    dark = 0;
  return {
    bass: wave(1.35, (t, x) => exp(-1.9 * t) * (sin(x / 4) + 0.23 * sin(x / 2) + 0.095 * sin(0.75 * x))),
    bell: wave(
      2.1,
      (t, x) =>
        exp(-2.2 * t) *
        (sin(x + 0.66 * exp(-11 * t) * sin(2.01 * x)) + 0.18 * sin(2 * x) + 0.09 * sin(3.003 * x)),
    ),
    felt: wave(
      3.5,
      (t, x) =>
        exp(-1.35 * t) *
          (0.56 * sin(x) +
            0.34 * sin(0.997 * x) +
            0.26 * sin(2.001 * x) * exp(-t) +
            0.13 * sin(3.008 * x) * exp(-3 * t)) +
        0.055 * rand() * exp(-58 * t),
    ),
    string: wave(
      5.5,
      (t, x) =>
        min(1, t * 3.2) *
        (0.86 + 0.12 * sin(4.7 * t)) *
        (0.31 * sin(0.996 * x) +
          0.34 * sin(x + 0.05 * sin(28 * t)) +
          0.22 * sin(1.004 * x) +
          0.12 * sin(2.003 * x) +
          0.07 * sin(3 * x)),
    ),
    pluck: wave(
      1,
      (t, x) =>
        exp(-4 * t) * (sin(x) + 0.26 * sin(2.01 * x) + 0.11 * sin(3 * x) + 0.08 * sin(5 * x) * exp(-15 * t)),
    ),
    kick: wave(
      0.44,
      (t) => exp(-10 * t) * sin(TAU * (50 * t + 2.1 * (1 - exp(-52 * t)))) + 0.08 * rand() * exp(-100 * t),
    ),
    clap: wave(0.31, (t) => {
      const n = rand();
      dark += (n - dark) * 0.32;
      const hits = (t < 0.033 ? exp(-(t % 0.011) * 240) : 0) + 0.6 * exp(-15 * t);
      return (0.55 * (n - dark) + dark) * hits + 0.12 * sin(TAU * 188 * t) * exp(-32 * t);
    }),
    rim: wave(
      0.18,
      (t) =>
        0.44 * exp(-36 * t) * (sin(TAU * 610 * t) + 0.37 * sin(TAU * 1448 * t)) + 0.3 * rand() * exp(-56 * t),
    ),
    hat: wave(0.22, (t) => {
      const n = air(),
        tick = n - last;
      last = n;
      return 0.6 * tick * exp(-27 * t);
    }),
    drop: wave(
      0.55,
      (t) => exp(-14 * t) * (sin(TAU * (745 * t - 2.6 * (1 - exp(-85 * t)))) + 0.15 * sin(TAU * 1490 * t)),
    ),
    step: wave(0.48, (t) => {
      dark += (rand() - dark) * 0.065;
      const heel = exp(-22 * t);
      return 0.23 * sin(TAU * 95 * t) * heel + dark * (1.6 * heel + 0.78 * exp(-24 * Math.abs(t - 0.125)));
    }),
  };
}

function compose(
  ctx: BaseAudioContext,
  bank: ReturnType<typeof makeInstruments>,
  style: string,
  bpm: number,
  generated?: { chord: number[]; top: number[] }[],
) {
  const beat = 60 / bpm,
    bars = 8,
    size = round(beat * bars * 4 * RATE);
  const b = ctx.createBuffer(2, size, RATE);
  const left = b.getChannelData(0),
    right = b.getChannelData(1);
  const rand = random(1987);

  function note(sound, start, pitch, length, level, pan = 0) {
    const sample = bank[sound];
    const ratio = pitch === null ? 1 : 2 ** ((pitch - (sound === 'bass' ? 33 : 57)) / 12);
    const n = min(round(length * beat * RATE), Math.floor((sample.length - 1) / ratio));
    let pos = (round(start * beat * RATE) + size) % size;
    const fade = min(n / 2, RATE * (sound === 'string' ? 0.46 : sound === 'bass' ? 0.042 : 0.115));
    const l = level * Math.sqrt(1 - pan),
      r = level * Math.sqrt(1 + pan);
    for (let i = 0; i < n; ++i) {
      const k = i * ratio,
        j = Math.floor(k);
      const v = (sample[j] + (sample[j + 1] - sample[j]) * (k - j)) * min(1, (n - i) / fade);
      left[pos] += v * l;
      right[pos] += v * r;
      if (++pos === size) pos = 0;
    }
  }

  // The lead, harmony and rhythm are independent, so a tempo change preserves pitch.
  const parts = {
    pulse: [
      [38, 53, 57, 60, 64],
      [34, 53, 57, 62, 65],
      [41, 53, 57, 60, 67],
      [36, 52, 55, 60, 62],
    ],
    lofi: [
      [41, 52, 55, 57, 60],
      [40, 50, 55, 59, 62],
      [38, 53, 57, 60, 64],
      [31, 53, 57, 59, 64],
    ],
    cinema: [
      [38, 50, 57, 64, 65],
      [41, 48, 55, 57, 65],
      [34, 50, 53, 57, 62],
      [36, 48, 55, 60, 64],
    ],
  };
  const motif = {
    pulse: [
      [69, 72, 74, 76, 74],
      [69, 65, 69, 72, 69],
      [67, 72, 69, 67, 65],
      [64, 67, 74, 72, 67],
    ],
    lofi: [
      [72, 76, 74],
      [71, 74, 67],
      [69, 72, 76],
      [74, 71, 67],
    ],
    cinema: [
      [69, 76, 77],
      [72, 69, 67],
      [65, 69, 74],
      [67, 72, 76],
    ],
  };
  if (style === 'foley') {
    // Diffuse room tone, passing water and footsteps. Use a crossfade at the loop seam.
    for (const channel of [left, right]) {
      let low = 0,
        mid = 0,
        tint = 0;
      for (let i = 0; i < size; ++i) {
        const flow = (i / size) * TAU,
          n = rand();
        low += 0.014 * (n - low);
        mid += 0.15 * (n - mid);
        tint += 0.32 * (mid - tint);
        channel[i] =
          (0.6 + 0.21 * sin(3 * flow) + 0.12 * sin(7 * flow)) *
          (0.31 * low + 0.065 * mid + 0.075 * (mid - tint)) *
          min(1, i / 900, (size - i) / 900);
      }
    }
    for (let bar = 0; bar < bars; bar++) {
      const at = bar * 4;
      if (bar % 2 === 0) {
        for (let i = 0; i < 3; i++)
          note(
            'step',
            at + 0.16 + i * 0.95 + 0.06 * rand(),
            56 + rand() * 3,
            1,
            0.47 - 0.06 * i,
            i % 2 ? 0.33 : -0.32,
          );
      } else {
        note('drop', at + 0.14, 54 + rand() * 4, 0.84, 0.059, 0.46);
        note('drop', at + 1.41, 49 + rand() * 3, 0.9, 0.038, -0.35);
        note('rim', at + 2.95, 42, 0.3, 0.105, -0.13);
        note('rim', at + 3.09, 49, 0.3, 0.068, -0.13);
      }
    }
  } else {
    for (let bar = 0; bar < bars; bar++) {
      const i = bar % 4,
        at = 4 * bar;
      const [root, ...chord] = generated?.[bar].chord ?? parts[style][i],
        top = generated?.[bar].top ?? motif[style][i];
      const strike = (s, from, duration, level) =>
        chord.forEach((m, j) => {
          note(s, at + from + j * 0.016, m, duration, level * (1 + 0.06 * rand()), (j - 1.5) * 0.25);
        });
      if (style === 'pulse') {
        for (const k of [0, 0.75, 1.5, 2.5, 3.25]) {
          note('bass', at + k, root + (k === 3.25 && i % 2 === 1 ? 7 : 0), k === 0 ? 0.6 : 0.43, 0.3);
        }
        for (const k of [0.5, 1.5, 2.5, 3.5]) strike('pluck', k, 0.43, 0.079);
        [0, 0.75, 1.5, 2.25, 3.5].forEach((k, j) => {
          if (i !== 3 || j < 3) note('bell', at + k, top[j], 0.7, 0.138 + 0.02 * rand(), 0.16 * rand());
        });
        if (bar >= 4) strike('string', 0, 4, 0.04);
      }
      if (style === 'lofi') {
        strike('bell', 0.03, 2.55, 0.108);
        strike('bell', 2.58, 1.2, 0.066);
        note('bass', at + 0.01, root, 1.77, 0.236);
        note('bass', at + 2.05, root + 7, 0.57, 0.14);
        note('bass', at + 2.62, root, 0.93, 0.17);
        for (let j = 0; j < 3; j++) {
          note('felt', at + [0.58, 1.84, 3.09][j], top[j], 1.22, 0.134, 0.25 * rand());
        }
        if (i === 3) note('bell', at + 3.58, 64, 0.38, 0.079, -0.26);
      }
      if (style === 'cinema') {
        strike('string', -0.16, 4.7, 0.081 + 0.008 * bar);
        note('bass', at, root, 3.8, 0.195);
        note('felt', at, root + 12, 4.2, 0.158, -0.23);
        [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].forEach((s, j) => {
          if (bar < 2 && j % 2) return;
          note(
            'felt',
            at + s,
            chord[[0, 1, 2, 3, 1, 2, 3, 2][j]],
            2.17,
            0.08 + rand() * 0.014,
            0.26 * rand(),
          );
        });
        [0, 1.5, 2.5].forEach((k, j) => note('felt', at + k, top[j], 2.21, 0.18, 0.17));
        if (bar >= 2) note('kick', at, 50, 0.89, 0.088);
      }
    }

    // Short cross-delay on melodic voices, leaving the beat centered and clear.
    const delay = round((style === 'cinema' ? 0.69 : 0.75) * beat * RATE);
    const feedback = style === 'cinema' ? 0.24 : 0.135;
    for (let i = 0; i < size; i++) {
      const j = (i + size - delay) % size;
      const phase = ((i / size) * bars * 4) % 1;
      const strength = style === 'pulse' ? 0.3 : style === 'lofi' ? 0.09 : 0;
      const duck = 1 - strength * exp(-8 * phase) * min(1, phase * 65);
      left[i] = (left[i] + right[j] * feedback) * duck;
      right[i] = (right[i] + left[j] * feedback) * duck;
    }

    for (let q = 0; q < bars * 4; q++) {
      if (style === 'pulse') {
        note('kick', q, null, 0.96, 0.535);
        if (q % 2) note('clap', q + 0.008, null, 0.59, 0.216, 0.04);
        note('hat', q + 0.5, null, 0.41, 0.117, -0.19);
        if (q % 2) note('hat', q + 0.755, 59, 0.15, 0.052, 0.34);
        if (q % 8 === 7) note('rim', q + 0.75, 53, 0.21, 0.083, -0.22);
      } else if (style === 'lofi') {
        if (q % 2 === 0) note('kick', q, 55, 0.76, 0.366);
        if (q % 4 === 1) note('kick', q + 0.563, 56, 0.52, 0.224);
        if (q % 2) {
          note('rim', q + 0.032, 52, 0.56, 0.189, -0.11);
          note('clap', q + 0.034, 52, 0.6, 0.124, 0.16);
        }
        note('hat', q + 0.01, 49, 0.19, 0.069, -0.3);
        note('hat', q + 0.57, 52, 0.31, 0.037 + rand() * 0.01, 0.32);
      }
    }
  }
  // Leave headroom for synchronized transition sounds and for a quick crossfade on seek.
  let power = 0;
  for (let i = 0; i < size; i++) power += left[i] * left[i] + right[i] * right[i];
  const rms = Math.sqrt(power / (2 * size));
  const scale = { pulse: 0.151, lofi: 0.127, cinema: 0.12, foley: 0.047 }[style] / max(0.002, rms);
  for (const channel of [left, right]) {
    for (let i = 0; i < size; i++) channel[i] = 0.72 * Math.tanh((channel[i] * scale) / 0.72);
  }
  return b;
}

function transition(ctx: BaseAudioContext, style: string) {
  const rand = random(73);
  let noise = 0;
  const values = wave(0.54, (t) => {
    noise += (rand() - noise) * 0.27;
    const u = t - 0.18;
    const whoosh = noise * (u < 0 ? (t / 0.18) ** 2 : exp(-19 * u));
    if (style === 'foley') return u < 0 ? 0 : exp(-98 * u) * (0.117 * sin(TAU * 493 * u) + 0.085 * noise);
    const tap = u < 0 ? 0 : 0.093 * exp(-17 * u) * sin(TAU * (85 * u + 1.5 * (1 - exp(-37 * u))));
    return (whoosh * 0.173 + tap) * (style === 'pulse' ? 1 : 0.76);
  });
  const buffer = ctx.createBuffer(1, values.length, RATE);
  buffer.copyToChannel(values, 0);
  return buffer;
}

let bank: ReturnType<typeof makeInstruments>;
const cache = new Map<string, { loop: AudioBuffer; hit: AudioBuffer }>();

async function prepareBeat(ctx: BaseAudioContext, r: Recipe) {
  const key = beatKey(r);
  if (!key || r.sound === 'off' || r.volume === 0) return;
  let pair = cache.get(key);
  if (!pair) {
    let loop: AudioBuffer;
    if (!r.beat || r.beat.kind === 'manor') {
      loop = await manor(ctx);
    } else {
      const generated = r.beat.kind === 'neural'
        ? (await import('./neuralScore')).generateBars(r.sound, r.beat.seed)
        : undefined;
      bank ||= makeInstruments();
      loop = compose(ctx, bank, r.sound, r.bpm, generated);
    }
    pair = { loop, hit: transition(ctx, r.sound) };
    if (cache.size >= 3) cache.delete(cache.keys().next().value);
    cache.set(key, pair);
  }
  rememberBeat(r, pair.loop);
  return pair;
}

// Offline and preview playback schedule the same score on the same cut points.
function schedule(ctx: BaseAudioContext, output: AudioNode, r: Recipe, offset: number, prepared?: { loop: AudioBuffer; hit: AudioBuffer }) {
  const style = r.sound;
  if (style === 'off' || (isBeat(r) && r.volume === 0)) return;
  const key = style + '@' + r.bpm;
  if (!prepared && !cache.has(key)) {
    bank ||= makeInstruments();
    if (cache.size >= 3) cache.delete(cache.keys().next().value);
    cache.set(key, { loop: compose(ctx, bank, style, r.bpm), hit: transition(ctx, style) });
  }
  const { loop, hit } = prepared ?? cache.get(key);
  const length = duration(r) - offset;
  const start = ctx.currentTime;
  const gain = ctx.createGain();
  gain.connect(output);
  const level = r.volume ?? 0.72;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(level, start + Math.min(length * 0.3, 0.025));
  gain.gain.linearRampToValueAtTime(level, start + length - Math.min(length * 0.4, 0.25));
  gain.gain.linearRampToValueAtTime(0, start + length);
  const nodes: AudioBufferSourceNode[] = [];
  const cue = (buffer: AudioBuffer, at: number, skip: number, repeat = false) => {
    const source = ctx.createBufferSource();
    nodes.push(source);
    source.buffer = buffer;
    source.loop = repeat;
    source.connect(gain);
    source.start(start + at, skip);
    source.stop(start + length);
  };
  cue(loop, 0, offset % loop.duration, true);
  for (let i = 1; i < r.shots.length; i++) {
    if (r.shots[i].cutSound === false) continue;
    const delta = startAt(r, i) - 0.18 - offset;
    if (delta + hit.duration > 0) cue(hit, Math.max(0, delta), Math.max(0, -delta));
  }
  return () => {
    nodes.forEach((source) => source.stop());
    gain.disconnect();
  };
}

type Buffers = Map<string, AudioBuffer>;
async function decodeSources(context: BaseAudioContext, r: Recipe, urls: Record<string, string>) {
  const tracks: Buffers = new Map();
  for (const [i, shot] of r.shots.entries()) {
    if (!shot.clipVolume || !shot.source) continue;
    const key = sourceKey(shot);
    if (tracks.has(key)) continue;
    try {
      const data = await (await fetch(urls[key])).arrayBuffer();
      tracks.set(key, await context.decodeAudioData(data));
    } catch {
      throw Error(
        'Shot ' +
          (i + 1) +
          ' has no readable audio. Set its clip volume to zero or use a video with AAC audio.',
      );
    }
  }
  return tracks;
}

function scheduleSources(ctx: BaseAudioContext, out: AudioNode, r: Recipe, offset: number, tracks: Buffers) {
  const playing: AudioBufferSourceNode[] = [];
  const start = ctx.currentTime;
  r.shots.forEach((shot, i) => {
    const buffer = tracks.get(sourceKey(shot));
    if (!buffer || !shot.clipVolume) return;
    const delta = startAt(r, i) - offset;
    const elapsed = Math.max(0, -delta);
    if (elapsed >= shot.sec) return;
    const { trim, rate } = sourceWindow(shot, shot.source.duration);
    const when = start + Math.max(0, delta);
    const remaining = shot.sec - elapsed;
    const node = ctx.createBufferSource();
    const gain = ctx.createGain();
    node.connect(gain);
    gain.connect(out);
    const joined = (at: number) => continuesTake(r.shots, at) &&
      r.shots[at - 1].clipVolume === r.shots[at].clipVolume;
    const fadeIn = elapsed > 0 || !joined(i);
    gain.gain.setValueAtTime(fadeIn ? 0 : shot.clipVolume, when);
    if (fadeIn) gain.gain.linearRampToValueAtTime(shot.clipVolume, when + Math.min(0.012, remaining * 0.25));
    if (!joined(i + 1)) {
      gain.gain.linearRampToValueAtTime(shot.clipVolume, when + remaining - Math.min(0.04, remaining * 0.25));
      gain.gain.linearRampToValueAtTime(0, when + remaining);
    }
    node.playbackRate.value = rate;
    node.buffer = buffer;
    node.start(when, trim + elapsed * rate);
    node.stop(when + remaining);
    playing.push(node);
  });
  return () => playing.forEach((node) => node.stop());
}

export async function mix(r: Recipe, urls: Record<string, string>) {
  if (!hasReelAudio(r)) return;
  if (typeof OfflineAudioContext !== 'function')
    throw Error('This browser cannot export audio. Use a browser with Web Audio support or turn off music and clip audio.');
  const context = new OfflineAudioContext(2, Math.ceil(duration(r) * 48000), 48000);
  const [tracks, beat] = await Promise.all([decodeSources(context, r, urls), prepareBeat(context, r)]);
  schedule(context, context.destination, r, 0, beat);
  scheduleSources(context, context.destination, r, 0, tracks);
  return context.startRendering();
}

export function createScore() {
  let context: AudioContext, output: GainNode, stopVoices: (() => void) | undefined;
  async function prepare(recipe: Recipe, urls: Record<string, string>) {
    if (!context) {
      context = new AudioContext();
      output = context.createGain();
      output.connect(context.destination);
    }
    await context.resume();
    const [sources, beat] = await Promise.all([decodeSources(context, recipe, urls), prepareBeat(context, recipe)]);
    return { sources, beat };
  }
  function stop() {
    stopVoices?.();
    stopVoices = undefined;
  }
  return {
    prepare,
    stop,
    play(r: Recipe, offset: number, muted: boolean, tracks: Awaited<ReturnType<typeof prepare>>) {
      stop();
      output.gain.value = muted ? 0 : 1;
      const stopScore = schedule(context, output, r, offset, tracks.beat);
      const stopClips = scheduleSources(context, output, r, offset, tracks.sources);
      stopVoices = () => {
        stopScore?.();
        stopClips();
      };
    },
    volume(v: number) {
      if (output) output.gain.setTargetAtTime(v, context.currentTime, 0.015);
    },
    dispose() {
      stop();
      if (context) void context.close();
    },
  };
}
