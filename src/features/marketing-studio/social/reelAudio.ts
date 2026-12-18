import { clamp, totalDuration, type SocialDesign } from './editorModel';

/** Procedurally synthesized instrumentals. No network audio or third-party samples. */
function instrument(ctx: OfflineAudioContext, style: 'pulse' | 'piano', length: number, level: number) {
  const piano = style === 'piano';
  const pattern = piano ? [0, 7, 12, 16, 19, 16, 12, 7] : [0, 12, 7, 12, 19, 12, 7, 12];
  const roots = [48, 45, 41, 43];
  const step = piano ? 0.375 : 0.25;
  for (let i = 0; i * step < length; i++) {
    const start = i * step;
    const root = roots[Math.floor(i / 8) % roots.length];
    const note = root + pattern[i % 8] - (root === 45 && pattern[i % 8] === 16 ? 1 : 0);
    const osc = ctx.createOscillator();
    osc.type = piano ? 'triangle' : 'sine';
    osc.frequency.value = 440 * 2 ** ((note - 69) / 12);
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime((i % 4 === 0 ? 0.3 : 0.18) * level, start + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.00001, start + (piano ? 1.95 : 0.65));
    osc.connect(envelope).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 2);
  }
}

export async function mixAudio(d: SocialDesign, signal?: AbortSignal) {
  const music = d.soundtrack && d.soundtrack !== 'none';
  const clips = d.muteClips === false && d.scenes.some((s) => s.media?.kind === 'video');
  if (!music && !clips) return;
  const length = totalDuration(d);
  const ctx = new OfflineAudioContext(2, Math.ceil(48000 * length), 48000);
  if (d.soundtrack === 'pulse' || d.soundtrack === 'piano') {
    instrument(ctx, d.soundtrack, length, d.volume ?? 0.6);
  }
  let hasSound = music;
  if (clips) {
    let start = 0;
    const audio = new Map<string, AudioBuffer>();
    for (const s of d.scenes) {
      signal?.throwIfAborted();
      if (s.media?.kind === 'video') {
        const url = s.media.url;
        if (!audio.has(url)) {
          const bytes = await (await fetch(url, { signal })).arrayBuffer();
          try {
            audio.set(url, await ctx.decodeAudioData(bytes));
          } catch {
            throw Error(
              'This clip has no readable audio. Mute clip audio in Music to continue, or import an MP4 with AAC sound.',
            );
          }
        }
        const node = ctx.createBufferSource();
        node.buffer = audio.get(url);
        node.connect(ctx.destination);
        node.start(start, s.trim ?? 0, s.duration);
        hasSound = true;
      }
      start += s.duration;
    }
  }
  if (!hasSound) return;
  const buffer = await ctx.startRendering();
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const pcm = buffer.getChannelData(channel);
    for (let i = 0; i < pcm.length; i++) {
      pcm[i] = clamp(pcm[i], -0.98, 0.98) * Math.min(1, (pcm.length - i) / 4800);
    }
  }
  return buffer;
}
