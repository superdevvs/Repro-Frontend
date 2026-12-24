import { drawLayers, loadLayerFonts } from '../layers';
import { samplePhoto } from './templateArt';
import { clamp, isVertical, type SocialDesign, type SocialMedia, type SocialScene } from './editorModel';

type Source = HTMLImageElement | HTMLVideoElement;

function ready(item: Source, event: string, action: () => void, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal?.throwIfAborted();
    const done = (e?: Event) => {
      clearTimeout(timer);
      item.removeEventListener(event, done);
      item.removeEventListener('error', done);
      signal?.removeEventListener('abort', done);
      if (e?.type === event) resolve();
      else
        reject(
          signal?.reason ??
            new Error('Could not read this file. Replace it with a JPEG, PNG or H.264 video.'),
        );
    };
    const timer = setTimeout(done, 20000);
    item.addEventListener(event, done);
    item.addEventListener('error', done);
    signal?.addEventListener('abort', done);
    action();
  });
}

async function load(source: Source, media: SocialMedia, signal: AbortSignal) {
  if (!media.url) throw Error('Media unavailable. Reopen the draft or replace the missing file.');
  source.crossOrigin = 'anonymous';
  if (source instanceof HTMLVideoElement) {
    source.preload = 'auto';
    source.muted = true;
    source.playsInline = true;
    await ready(
      source,
      'loadeddata',
      () => {
        source.src = media.url;
      },
      signal,
    );
  } else {
    await ready(
      source,
      'load',
      () => {
        source.src = media.url;
      },
      signal,
    );
  }
  return source;
}

/** A preview or export owns its own video playheads. Cloned scenes may reference the same clip. */
export class SceneSources {
  private items = new Map<string, { source: Source; loaded: Promise<Source> }>();
  private lifecycle = new AbortController();

  async get(scene: SocialScene, elapsed: number, signal?: AbortSignal) {
    const media = scene.media ?? samplePhoto(scene.art?.sample);
    if (!media) return;
    const key = media.kind === 'video' ? scene.id + ':' + media.url : media.url;
    let item = this.items.get(key);
    if (!item) {
      const source = media.kind === 'video' ? document.createElement('video') : new Image();
      item = { source, loaded: load(source, media, this.lifecycle.signal) };
      this.items.set(key, item);
    }
    const source = await item.loaded;
    signal?.throwIfAborted();
    if (source instanceof HTMLVideoElement) {
      const time = clamp((scene.trim ?? 0) + elapsed, 0, Math.max(0, source.duration - 0.025));
      if (source.seeking || Math.abs(source.currentTime - time) > 0.001) {
        await ready(
          source,
          'seeked',
          () => {
            source.currentTime = time;
          },
          signal,
        );
      }
    }
    return source;
  }

  close() {
    this.lifecycle.abort();
    for (const { source } of this.items.values()) {
      source.removeAttribute('src');
      if (source instanceof HTMLVideoElement) source.load();
    }
    this.items.clear();
  }
}

let fonts: Promise<unknown>;
function loadFonts() {
  return (fonts ??= Promise.allSettled([
    document.fonts.load('500 60px SocialSerif'),
    document.fonts.load('italic 500 60px SocialSerif'),
    document.fonts.load('600 30px Inter'),
  ]));
}

type Context = CanvasRenderingContext2D;
function gradient(ctx: Context, width: number, from: number, to: number, opacity: number) {
  const g = ctx.createLinearGradient(0, from, 0, to);
  g.addColorStop(0, 'rgba(3,12,24,' + opacity + ')');
  g.addColorStop(1, 'rgba(3,12,24,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, from, width, to - from);
}

function photo(
  ctx: Context,
  source: Source,
  scene: SocialScene,
  w: number,
  h: number,
  progress: number,
  animated: boolean,
) {
  const width = source instanceof HTMLImageElement ? source.naturalWidth : source.videoWidth;
  const height = source instanceof HTMLImageElement ? source.naturalHeight : source.videoHeight;
  const motion = !animated ? 'still' : (scene.motion ?? (scene.media?.kind === 'video' ? 'still' : 'zoom'));
  const move = motion === 'zoom' ? progress : motion === 'out' ? 1 - progress : 0;
  const scale =
    Math.max(w / width, h / height) * (scene.zoom ?? 1) * (1 + move * 0.13 + (motion === 'pan' ? 0.1 : 0));
  const x = motion === 'pan' ? progress : (scene.x ?? 0.5);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.drawImage(
    source,
    (w - width * scale) * x,
    (h - height * scale) * (scene.y ?? 0.5),
    width * scale,
    height * scale,
  );
  if (scene.shade) {
    ctx.fillStyle = 'rgba(0,0,0,' + scene.shade + ')';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

function wrap(ctx: Context, text: string, width: number) {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      if (line && ctx.measureText(line + ' ' + word).width > width) {
        lines.push(line);
        line = '';
      }
      line += (line ? ' ' : '') + word;
    }
    if (line) lines.push(line);
  }
  return lines;
}

/** The editor, downloaded files and publishing previews use the same scene layout. */
function paint(
  ctx: Context,
  d: SocialDesign,
  index: number,
  source: Source | undefined,
  time: number,
  second?: Source,
) {
  const s = d.scenes[index];
  const mode = s.template ?? d.template;
  const vertical = isVertical(d.format);
  const editorial = mode === 'editorial' && (s.headline || s.subtitle || (!vertical && s.caption));
  const minimal = mode === 'minimal';
  const paper = s.background ?? (minimal ? '#f5eedf' : '#0a393c');
  const ink = s.color ?? (minimal ? '#5b212b' : '#fff8ea');
  const w = d.width,
    h = d.height;
  const unit = Math.min(w, h * 1.05);
  const photoHeight = minimal ? h * 0.46 : editorial ? h * 0.716 : h;
  const margin = w * (vertical ? 0.08 : 0.06);
  const width = w - margin - (vertical ? 0.18 * w : margin);
  const align = s.align ?? (minimal || mode === 'blank' ? 'center' : 'left');
  const x = margin + (align === 'center' ? width / 2 : align === 'right' ? width : 0);
  ctx.save();
  ctx.scale(ctx.canvas.width / w, ctx.canvas.height / h);
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  if (source) {
    const box = s.art?.frame;
    const pw = box ? w * box.w : w;
    const ph = second ? h / 2 : box ? h * box.h : photoHeight;
    ctx.save();
    if (box) ctx.translate(box.x * w, box.y * h);
    photo(ctx, source, s, pw, ph, time / s.duration, vertical);
    if (s.art?.shade) gradient(ctx, pw, ph, ph * 0.44, s.art.shade);
    if (second) {
      ctx.translate(0, ph);
      photo(ctx, second, s, pw, ph, time / s.duration, vertical);
    }
    ctx.restore();
    if (s.eyebrow || (!s.art && d.format === 'carousel')) gradient(ctx, w, 0, photoHeight * 0.25, 0.52);
    if (mode === 'classic' && (s.headline || s.subtitle || s.caption)) gradient(ctx, w, h, 0.28 * h, 0.86);
  }
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.font = '700 ' + unit * 0.031 + 'px Inter, sans-serif';
  const top = h * (vertical ? 0.146 : 0.065);
  ctx.fillText(Array.from(s.eyebrow.toUpperCase()).join('\u2009'), margin, top, w * 0.68);
  if (d.format === 'carousel' && !s.art) {
    ctx.textAlign = 'right';
    ctx.font = '500 ' + unit * 0.03 + 'px Inter, sans-serif';
    ctx.fillText(
      String(index + 1).padStart(2, '0') + ' / ' + String(d.scenes.length).padStart(2, '0'),
      w - margin,
      top,
    );
  }
  ctx.textAlign = align;
  ctx.fillStyle = ink;
  const family = s.font === 'sans' ? 'Inter, sans-serif' : 'SocialSerif, Georgia, serif';
  const face = (italic: boolean, px: number) =>
    (italic || s.font === 'italic' ? 'italic ' : '') +
    (s.font === 'sans' ? '700 ' : '500 ') +
    px +
    'px ' +
    family;
  const bottom = editorial
    ? h * 0.91
    : minimal
      ? h * 0.8
      : mode === 'blank'
        ? h * 0.58
        : h * (vertical ? 0.74 : 0.8);
  const space = editorial ? 0.17 * h : minimal ? 0.3 * h : 0.43 * h;
  let size = unit * (minimal ? 0.133 : 0.112) * (s.titleScale ?? 1);
  ctx.font = face(false, size);
  let lines = wrap(ctx, s.headline, width);
  for (let i = 0; i < 10 && lines.length * size * 1.09 > space; i++) {
    size *= 0.9;
    ctx.font = face(false, size);
    lines = wrap(ctx, s.headline, width);
  }
  size = Math.min(size, space / Math.max(1, lines.length * 1.09));
  const center = editorial
    ? 0.807 * h
    : minimal
      ? 0.635 * h
      : mode === 'blank'
        ? 0.48 * h
        : bottom - lines.length * size * 0.54;
  lines.forEach((line, i) => {
    ctx.font = face(i > 0 && !s.font, size);
    ctx.fillText(line, x, center + (i - (lines.length - 1) / 2) * size * 1.09, width);
  });
  ctx.font = '600 ' + unit * 0.03 + 'px Inter, sans-serif';
  const sub = editorial
    ? h * 0.905
    : minimal
      ? h * 0.84
      : mode === 'blank'
        ? Math.max(bottom, center + lines.length * size * 0.55 + 0.04 * h)
        : bottom + h * 0.052;
  ctx.fillText(s.subtitle.toUpperCase(), x, sub, width);
  if (s.caption && vertical) {
    ctx.font = '600 ' + unit * 0.045 + 'px Inter, sans-serif';
    const caption = wrap(ctx, s.caption, width - 0.05 * w);
    const line = Math.min(unit * 0.062, (h * 0.13) / caption.length);
    const start = 0.825 * h;
    ctx.fillStyle = 'rgba(3,12,24,.82)';
    ctx.fillRect(margin, start, width, caption.length * line);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '600 ' + line * 0.72 + 'px Inter, sans-serif';
    caption.forEach((v, i) =>
      ctx.fillText(v, margin + width / 2, start + line * (i + 0.5), width - 0.035 * w),
    );
  } else if (s.caption) {
    ctx.font = '400 ' + unit * 0.035 + 'px Inter, sans-serif';
    ctx.fillText(s.caption, x, sub + h * 0.046, width);
  }
  drawLayers(ctx, s.layers, w, h);
  ctx.restore();
}

export const dissolveTime = (s: SocialScene) => Math.min(0.4, s.duration / 2);

export async function drawScene(
  canvas: HTMLCanvasElement,
  sources: SceneSources,
  design: SocialDesign,
  index: number,
  elapsed = 0,
  signal?: AbortSignal,
  transitions = false,
) {
  const scene = design.scenes[index];
  const prior =
    transitions && index && scene.transition !== 'cut' && elapsed < dissolveTime(scene)
      ? design.scenes[index - 1]
      : undefined;
  const pair = (s?: SocialScene) =>
    s?.art?.second && !s.media
      ? sources.get({ ...s, media: samplePhoto(s.art.second) }, 0, signal)
      : undefined;
  const [source, previous, second, previousSecond] = await Promise.all([
    sources.get(scene, elapsed, signal),
    prior && sources.get(prior, prior.duration, signal),
    pair(scene),
    pair(prior),
    loadFonts(),
    loadLayerFonts(scene.layers),
    prior && loadLayerFonts(prior.layers),
  ]);
  signal?.throwIfAborted();
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw Error('Canvas is unavailable. Please reopen the editor.');
  paint(ctx, design, index, source, elapsed, second);
  if (prior) {
    // Composite a completed scene rather than blending each layer separately.
    const overlay = document.createElement('canvas');
    overlay.width = canvas.width;
    overlay.height = canvas.height;
    paint(overlay.getContext('2d'), design, index - 1, previous, prior.duration, previousSecond);
    ctx.globalAlpha = 1 - elapsed / dissolveTime(scene);
    ctx.drawImage(overlay, 0, 0);
    ctx.globalAlpha = 1;
  }
}
