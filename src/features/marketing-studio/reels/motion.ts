import { isPhoto, cameras, continuesTake, sourceWindow, sourceKey, type Recipe, type Shot } from './reelModel';
import { reelDisclosure } from './reelDisclosure';
import {diagramKey, drawMap} from './reelMap';
import { approvedLoop } from './verticals';
import { beatAt, hasBrettBreak, isBeat } from './beatMusic';
import { createBeatEffects } from './beatEffects';
import { beatPoster } from './beatPosters';

let manrope: Promise<void> | undefined;
function loadManrope() {
  if (!document.fonts || typeof FontFace === 'undefined') return;
  if (!manrope) {
    const face = new FontFace('Manrope', 'url("/fonts/landor/manrope-variable.ttf")', { weight: '200 800' });
    manrope = face.load().then((loaded) => { document.fonts.add(loaded); }).catch(() => undefined);
  }
  return manrope;
}

// The published captions have their own clock. Some lines continue across a
// scene boundary and others split one editable beat into two spoken phrases.
function loopCaption(recipe: Recipe, index: number, local: number, time: number) {
  const loop = recipe.loop && approvedLoop(recipe.id);
  if (!loop) return;
  const fade = (elapsed: number) => {
    const t = Math.min(1, Math.max(0, elapsed));
    return (3 - 2 * t) * t * t;
  };
  const opacity = (from: number, to: number) => fade(from / 0.2) * fade(to / 0.19);
  const { shots } = recipe;
  const { beats, cues } = loop;
  // Once a scene is deleted, inserted or reordered, follow the new edit.
  if (!cues?.length || shots.length !== beats.length || shots.some((shot, i) => shot.room !== beats[i][1])) {
    return { line: shots[index].line.trim(), alpha: opacity(local, shots[index].sec - local), ratio: 0.2 };
  }
  // Keep the cues attached to their original beats when the editor retimes a shot.
  const clock = shots.every((shot, i) => shot.sec === beats[i][0]) ? time :
    beats.slice(0, index).reduce((t, beat) => t + beat[0], 0) + local / shots[index].sec * beats[index][0];
  for (const [start, end, i, ratio, phrase] of cues) {
    const line = shots[i].line.trim();
    const edited = phrase != null && line !== beats[i][2];
    const stop = edited ? cues.reduce((last, cue) => cue[2] === i ? Math.max(last, cue[1]) : last, end) : end;
    if (clock < start || clock >= stop) continue;
    return { line: edited ? line : phrase ?? line, ratio, alpha: opacity(clock - start, stop - clock) };
  }
  return null;
}

// Timeline time is authoritative for playback, still previews and export.
export function createMotion(
  canvas: HTMLCanvasElement, videos: Record<string, string>, scale = 1,
  mode: 'preview' | 'export' = scale === 1 ? 'preview' : 'export',
) {
  const preview = mode === 'preview';
  const W = 540,
    H = 960,
    TAU = 2 * Math.PI;
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.scale(scale, scale);
  // Inter is shipped with Studio. Wait for the typeface alongside the first video
  // seek so the preview and the double-resolution export measure the same lines.
  const fontReady = document.fonts?.load('580 26px Inter').catch(() => undefined);
  const players = new Map();
  let diagram: HTMLImageElement | undefined;
  let diagramReady: Promise<boolean> | undefined;
  function loadDiagram(recipe: Recipe) {
    const src=videos[diagramKey(recipe.floorplan)];
    if(!src) return Promise.resolve(false);
    if(!diagram || diagram.src!==src){
      diagram=new Image();
      diagram.src=src;
      diagramReady=diagram.decode().then(()=>true,()=>false);
    }
    return diagramReady;
  }
  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
  const ease = (x) => 1 - (1 - clamp(x)) ** 3;
  const span = (shot) => Math.max(0.1, Number(shot.sec) || 1);
  const dark = '#10131D',
    paper = '#FFFEF9';
  let disposed = false,
    lastTime = -1,
    lastKey = '',
    lastIndex = -1;
  let active = new Set();

  // Full-resolution media can arrive after a paused seek or the initial
  // paint. Coalesce those upgrades and never run a second playback clock.
  let previewRecipe: Recipe | undefined;
  let advancing = false;
  let repaint: number | undefined;
  function refreshStill() {
    if (disposed || advancing || !previewRecipe || repaint !== undefined) return;
    repaint = requestAnimationFrame(() => {
      repaint = undefined;
      if (!disposed && !advancing && previewRecipe) draw(previewRecipe, lastTime, false);
    });
  }

  function locate(recipe: Recipe, seconds: number) {
    const shots = recipe.shots || [];
    if (!shots.length) return null;
    let local = Math.max(0, Number(seconds) || 0),
      index = 0;
    while (index < shots.length - 1 && local + 1e-7 >= span(shots[index])) {
      local -= span(shots[index++]);
    }
    const shot = shots[index],
      length = span(shot);
    local = clamp(local, 0, length);
    return { shots, shot, index, local, length, p: local / length };
  }

  function release(player) {
    const v = player.video;
    if (!player.photo) {
      v.onloadeddata = v.onseeked = null;
      v.pause();
    }
    if (player.detail) {
      player.detail.onload = null;
      player.detail.removeAttribute('src');
    }
    v.removeAttribute('src');
    if (!player.photo) v.load();
    players.delete(player.key);
  }

  // The silent, pre-rendered insert has a separate decoder. Keep the
  // original photo available for immediate preview on slow connections.
  const breakUrl = scale === 1 ? '/studio-video/beat/brett-break-preview.mp4' : '/studio-video/beat/brett-break.mp4?v=hd3';
  const breakPlayer = () => acquire(-1, 'brett', 0, false, breakUrl);

  function acquire(index, clip, role = 0, photo = false, src = videos[clip]) {
    if (!src || disposed) return null;
    // Consecutive shots can use the same source at different playheads.
    const key = index + ':' + role;
    let player = players.get(key);
    if (player && (player.src !== src || Boolean(player.photo) !== photo)) {
      release(player);
      player = null;
    }
    if (player) players.delete(key);
    else if (photo) {
      const image = new Image();
      const poster = preview && beatPoster(clip);
      if (!poster && /^https?:/.test(src)) image.crossOrigin = 'anonymous';
      const ready = new Promise<boolean>((resolve) => {
        const finish = () => {
          clearTimeout(timer);
          image.onload = image.onerror = null;
          resolve(image.complete && image.naturalWidth > 0);
        };
        const timer = setTimeout(finish, 30000);
        image.onload = image.onerror = finish;
        image.src = poster || src;
        if (image.complete) finish();
      });
      player = { video: image, key, src, photo, ready };
      if (poster) {
        // The soundtrack and first paint take priority. Upgrade each visible
        // still when it arrives without pausing the beat or the next cut.
        const detail = new Image();
        detail.fetchPriority = index === 0 ? 'high' : 'low';
        detail.onload = () => {
          if (disposed || players.get(key) !== player) return;
          player.video = detail;
          refreshStill();
        };
        player.detail = detail;
        detail.src = src;
      }
    } else {
      const video = document.createElement('video');
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.crossOrigin = 'anonymous';
      if (preview && src === breakUrl) video.onloadeddata = video.onseeked = refreshStill;
      video.src = src;
      player = { video, key, src, pending: false };
      video.load();
    }
    players.set(key, player);
    // Current, incoming and outgoing can each have a second camera.
    while (players.size > 8) release(players.values().next().value);
    return player;
  }

  function decoder(shots: Shot[], index: number) {
    while (continuesTake(shots, index)) index--;
    return index;
  }
  function sources(shots: Shot[], index: number) {
    return cameras(shots, index).map((camera, role) => ({
      camera,
      player: acquire(decoder(shots, index), sourceKey(camera), role, isPhoto(camera)),
    }));
  }

  // Integrate a velocity curve over the shot. The middle of a reveal gets
  // more screen time while the total still runs from the first frame to the last.
  function timing(player, p: number, shot: Shot) {
    const video: HTMLVideoElement = player.video;
    const length = span(shot);
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : length;
    if (player.src === breakUrl) {
      // Seek just inside the frame. Subtracting the shot start can turn
      // 12.2s into 0.199999s and select the preceding frame on export.
      return { time: Math.min(duration - 1 / 60, p * duration + 0.001), rate: duration / length };
    }
    const { trim, span: end, ramp: amount } = sourceWindow(shot, duration);
    const speed = Math.min(8, end / length);
    return {
      time: trim + end * (p + (amount * Math.sin(TAU * p)) / TAU),
      rate: clamp(speed * (1 + amount * Math.cos(TAU * p)), 0.125, 8),
    };
  }

  function at(player, shot, p, playing, jump) {
    if (!player) return null;
    const v = player.video;
    if (player.photo) return v.complete && v.naturalWidth ? v : null;
    if (v.error || v.readyState < 1) return null;
    const { time, rate } = timing(player, p, shot);
    const drift = time - v.currentTime;
    if (playing && p < 1) {
      active.add(player);
      if (!v.seeking && Math.abs(drift) > (jump ? 0.039 : 0.1 + rate * 0.065)) {
        v.currentTime = time;
      }
      // A bounded correction keeps decoder time close to the audio clock
      // without asking the browser to seek and re-decode on every frame.
      const corrected = clamp(rate + clamp(drift, -0.09, 0.09) * 2, 0.125, 8);
      if (Math.abs(corrected - v.playbackRate) > 0.028) v.playbackRate = corrected;
      if (v.paused && !player.pending && !v.ended) {
        player.pending = true;
        v.play()
          .catch(() => {})
          .finally(() => {
            player.pending = false;
          });
      }
    } else {
      if (!v.paused) v.pause();
      // Hold an already visible final frame during a dissolve. Seeking back
      // by one frame would otherwise briefly substitute the poster.
      if (!v.seeking && Math.abs(drift) > (p === 1 ? 0.095 : 0.012)) v.currentTime = time;
    }
    return v.readyState >= 2 && v.videoWidth > 0 ? v : null;
  }

  function waitFor(video, test) {
    if (test()) return Promise.resolve(true);
    if (video.error || disposed) return Promise.resolve(false);
    return new Promise((resolve) => {
      const events = ['loadedmetadata', 'loadeddata', 'canplay', 'seeked', 'error', 'emptied'];
      const finish = (ok) => {
        clearTimeout(timer);
        for (const event of events) video.removeEventListener(event, check);
        resolve(ok);
      };
      const check = () => {
        if (disposed || video.error || !video.getAttribute('src')) finish(false);
        else if (test()) finish(true);
      };
      const timer = setTimeout(() => finish(!disposed && !video.error && test()), 2400);
      for (const event of events) video.addEventListener(event, check);
    });
  }

  async function warm(player, shot, p) {
    if (!player) return false;
    const v = player.video;
    if (player.photo) return player.ready;
    const request = Symbol();
    player.request = request;
    const current = () => !disposed && players.get(player.key) === player && player.request === request;
    const loaded = () => !v.seeking && v.readyState >= 2 && v.videoWidth > 0;
    // WebKit can leave a paused decoder seeking indefinitely after a rapid jump
    // across a transition. Restart only that decoder, never a superseding seek.
    for (let attempt = 0; attempt < 2; attempt++) {
      if (await waitFor(v, () => v.readyState >= 1 && !v.seeking)) {
        if (!current()) return false;
        const { time } = timing(player, p, shot);
        if (Math.abs(v.currentTime - time) > 0.012) v.currentTime = time;
        if (await waitFor(v, loaded)) return current();
      }
      if (attempt || !current() || v.error || !v.getAttribute('src') || !v.paused) return false;
      if (v.seeking) v.load();
    }
    return false;
  }

  function needsTail(s) {
    return (
      s.index > 0 && s.local < Math.min(0.34, s.length * 0.3) && ['push', 'wipe', 'fade'].includes(s.shot.fx)
    );
  }

  // The two upcoming stills can also appear as prints in the opening shot.
  // Reuse the stage's bounded image cache and never seek another video here.
  function openingPhotos(shots: Shot[]) {
    return shots.slice(1, 3).flatMap((shot, i) => {
      const player = isPhoto(shot) && acquire(i + 1, sourceKey(shot), 0, true);
      return player ? [{ shot, player }] : [];
    });
  }

  async function ready(recipe: Recipe, time = 0) {
    previewRecipe = undefined;
    const s = locate(recipe, time);
    if (disposed || !s) return false;
    const waiting = sources(s.shots, s.index).map((x) => warm(x.player, x.camera, s.p));
    if (hasBrettBreak(recipe, s.shot)) {
      // The editor can show the real room immediately and redraw once
      // the decoder seeks. Exports must always wait for the actual frame.
      const insert = breakPlayer();
      if (!preview) waiting.push(warm(insert, s.shot, s.p));
    }
    if (isBeat(recipe) && s.index === 0 && s.shot.fx !== 'split') {
      for (const { player } of openingPhotos(s.shots)) waiting.push(player.ready.then(() => true));
    }
    if (fontReady && recipe.showText !== false) waiting.push(fontReady.then(() => true));
    if (recipe.loop && !recipe.font && recipe.showText !== false) {
      const pending = loadManrope();
      if (pending) waiting.push(pending.then(() => true));
    }
    if(recipe.floorplan) waiting.push(loadDiagram(recipe));
    if (needsTail(s)) {
      const old = s.index - 1;
      for (const x of sources(s.shots, old)) waiting.push(warm(x.player, x.camera, 1));
    }
    // Load the next shot without delaying the first paint.
    if (s.shots.length > 1) {
      const n = (s.index + 1) % s.shots.length;
      if (!needsTail(s) || n !== s.index - 1) sources(s.shots, n);
    }
    return (await Promise.all(waiting)).every(Boolean);
  }

  function cover(source, y, height, zoom = 1, camera?: Shot) {
    const iw = source && (source.videoWidth || source.naturalWidth || source.width);
    const ih = source && (source.videoHeight || source.naturalHeight || source.height);
    if (!iw || !ih) {
      ctx.fillStyle = '#1B2436';
      ctx.fillRect(0, y, W, height);
      return;
    }
    const scale = Math.max(W / iw, height / ih) * zoom * (camera?.zoom ?? 1);
    const sw = W / scale,
      sh = height / scale;
    ctx.drawImage(
      source,
      (iw - sw) * (camera?.focalX ?? 0.5),
      (ih - sh) * (camera?.focalY ?? 0.5),
      sw,
      sh,
      0,
      y,
      W,
      height,
    );
  }

  function pill(x, y, w, h, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }

  let beatEffects: ReturnType<typeof createBeatEffects> | undefined;
  function footage(shots, index, p, playing, jump, recipe, beat?: ReturnType<typeof beatAt>, impulse = 0) {
    const shot = shots[index];
    if (hasBrettBreak(recipe, shot)) {
      const frame = at(breakPlayer(), shot, p, playing, jump);
      if (frame) {
        cover(frame, 0, H, 1, shot);
        return;
      }
    }
    const views = sources(shots, index);
    const media = views.map(({ player, camera }) => at(player, camera, p, playing, jump));
    if (media.length === 2) {
      const edge = Math.round(476 + Math.sin(TAU * p) * 11);
      cover(media[0], 0, edge, 1.02, views[0].camera);
      cover(media[1], edge, H - edge, 1.02, views[1].camera);
      ctx.fillStyle = paper;
      ctx.fillRect(0, edge - 2, W, 4);
      if (recipe.showText !== false) {
        ctx.save();
        ctx.font = '900 24px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < 2; i++) {
          const y = i ? edge + 115 : 135;
          pill(36, y - 21, 42, 42, 21, i ? paper : recipe.accent || '#FFBFCB');
          ctx.fillStyle = dark;
          ctx.fillText(i ? 'B' : 'A', 57, y + 1);
        }
        ctx.restore();
      }
    } else if (beat && media[0]) {
      beatEffects ??= createBeatEffects();
      const prints = index === 0 ? openingPhotos(shots)
        .filter(({ player }) => player.video.complete && player.video.naturalWidth)
        .map(({ shot, player }) => ({ shot, source: player.video })) : [];
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.clip();
      beatEffects.draw(ctx, media[0], recipe, index, p, beat, impulse, prints);
      ctx.restore();
    } else {
      const hit = shot.fx === 'snap' ? 0.19 * (1 - ease((p * span(shot)) / 0.27)) : 0;
      cover(media[0], 0, H, 1 + hit, shot);
    }
  }

  function picture(recipe, s, playing, jump, beat?: ReturnType<typeof beatAt>, impulse = 0) {
    const { shots, index, shot, p, local, length } = s;
    const u = clamp(local / Math.min(beat ? 0.18 : 0.34, length * 0.3));
    ctx.save();
    // Some GPU decoders report HAVE_CURRENT_DATA a frame before the first
    // texture can be drawn. Never let prior captions bleed into a fresh shot.
    if (jump || !playing) cover(null, 0, H);
    if (needsTail(s) && u < 1) {
      const t = u * u * (3 - 2 * u);
      ctx.save();
      if (shot.fx === 'push') ctx.translate(-Math.round(t * W), 0);
      footage(shots, index - 1, 1, false, false, recipe, beat, impulse);
      ctx.restore();
      if (shot.fx === 'fade') ctx.globalAlpha = t;
      if (shot.fx === 'push') ctx.translate(W - Math.round(t * W), 0);
      if (shot.fx === 'wipe') {
        const x = t * (W + 100);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(x, 0);
        ctx.lineTo(x - 100, H);
        ctx.lineTo(0, H);
        ctx.closePath();
        ctx.clip();
      }
    }
    footage(shots, index, p, playing, jump, recipe, beat, impulse);
    ctx.restore();
    if (shot.fx === 'flash' && index > 0 && local < 0.21) {
      const flash = beat ? 0.44 * (1 - ease(local / 0.15)) : 0.72 * (1 - ease(local / 0.21));
      ctx.fillStyle = 'rgba(255,249,239,' + flash + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function typeface(style, size, emph = false) {
    const px = size + 'px ';
    if (style === 'tour') return px + 'Georgia, "Times New Roman", serif';
    if (style === 'loop') return '800 ' + px + 'Manrope, Inter, "Segoe UI", Arial, sans-serif';
    if (style === 'serif') return (emph ? 'italic ' : '') + 'bold ' + px + 'Georgia, serif';
    return (style === 'bold' ? '730 ' : '580 ') + px + 'Inter, "Segoe UI", Helvetica, Arial, sans-serif';
  }

  // Balance phrases before painting. Measure both the normal and italic cut
  // to protect the right-side action rail even during a font change.
  const layouts = new Map();
  function fit(text, style, width, height, initial) {
    const key = [text, style, width, height, initial].join('|');
    if (layouts.has(key)) return layouts.get(key);
    let size = initial,
      rows = [],
      step;
    while (size >= 15) {
      const widths = new Map();
      const measure = (str) => {
        if (!widths.has(str)) {
          ctx.font = typeface(style, size);
          let w = ctx.measureText(str).width;
          if (style === 'serif') {
            ctx.font = typeface(style, size, true);
            w = Math.max(w, ctx.measureText(str).width);
          }
          widths.set(str, w);
        }
        return widths.get(str);
      };
      rows = [];
      for (const paragraph of text.split(/\n/)) {
        const words = [];
        for (const word of paragraph.trim().split(/\s+/)) {
          if (!word) continue;
          if (measure(word) <= width) words.push(word);
          else {
            let part = '';
            for (const letter of word) {
              if (part && measure(part + letter) > width) {
                words.push(part);
                part = '';
              }
              part += letter;
            }
            if (part) words.push(part);
          }
        }
        // Sum squared rag widths to avoid a single orphaned last word.
        const cost = [0],
          prev = [];
        for (let i = 1; i <= words.length; ++i) {
          cost[i] = Infinity;
          for (let j = i - 1; j >= 0; --j) {
            const w = measure(words.slice(j, i).join(' '));
            if (w > width && j < i - 1) break;
            const score = cost[j] + (width - w) ** 2;
            if (score < cost[i]) {
              cost[i] = score;
              prev[i] = j;
            }
          }
        }
        const lines = [];
        for (let i = words.length; i > 0; i = prev[i]) lines.unshift(words.slice(prev[i], i).join(' '));
        rows.push(...lines);
      }
      step = size * 1.19;
      if (step * rows.length <= height) break;
      size -= 2;
    }
    if (rows.length * step > height) {
      size = Math.max(9, height / rows.length / 1.15);
      step = size * 1.15;
    }
    const result = { rows, size, step, h: rows.length * step };
    if (layouts.size >= 60) layouts.clear();
    layouts.set(key, result);
    return result;
  }

  function line(x1, y1, x2, y2, color, weight) {
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Only the glyphs carry contrast. Canvas shadows use device pixels rather
  // than the current transform, so scale them for the 1080p canvas too.
  function lettering(text: string, x: number, y: number, width: number, size: number, color = paper) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0,0,0,.82)';
    ctx.shadowBlur = size * 0.14 * scale;
    ctx.shadowOffsetY = size * 0.055 * scale;
    ctx.strokeStyle = 'rgba(0,0,0,.43)';
    ctx.lineWidth = size * 0.06;
    ctx.strokeText(text, x, y, width);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, width);
    ctx.restore();
  }

  function title(recipe: Recipe, s, time: number, music?: ReturnType<typeof beatAt>) {
    if (recipe.showText === false) return;
    const { shot, index, local, length, shots } = s;
    const id = recipe.id;
    const winner = id === 7 && index === shots.length - 1;
    const cue = loopCaption(recipe, index, local, time);
    if (cue === null || cue?.alpha === 0) return;
    const lineText = cue?.line ?? shot.line.trim();
    if (!lineText) return;
    const content = winner ? lineText.replace(/\s+·\s+/, '\n') : lineText;
    const mode = recipe.font ?? (music ? 'tour' : cue ? 'loop' : 'clean');
    // Leave the action rail clear on either side while centering on the image.
    const cx = W / 2;
    const cy = cue && (!recipe.placement || recipe.placement === 'top') ? cue.ratio * H :
      recipe.placement === 'top' ? 206 : recipe.placement === 'lower' ? 624 : H / 2;
    const width = cue ? 685 * W / 720 : 358;
    const initial = music ? (mode === 'tour' ? 52 : 40) : mode === 'loop' ? 34 * W / 720 : mode === 'serif' ? 28 : 26;
    const { rows, size, step, h } = fit(content, mode, width, 126, initial);
    const intro = ease((local + 0.075) / Math.min(0.33, length * 0.38));
    const out = clamp((length - local) / 0.11);
    const top = cy - h / 2;
    const accent = /^#[0-9a-f]{6}$/i.test(recipe.accent) ? recipe.accent : paper;
    const beat = (time * clamp(Number(recipe.bpm) || 96, 40, 220)) / 60;
    const hit = Math.pow(1 - (beat % 1), 4);

    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.lineCap = 'round';
    ctx.globalAlpha = cue?.alpha ?? (0.82 + 0.18 * intro) * (0.78 + 0.22 * out);
    if (music) {
      const show = ease(local / Math.min(0.29, length * 0.29));
      const leave = ease((length - local) / 0.23);
      const zoom = 0.96 + 0.04 * show + 0.008 * music.bass;
      ctx.globalAlpha = show * leave;
      ctx.translate(cx, cy + 17 * (1 - show) - 8 * (1 - leave));
      ctx.scale(zoom, zoom);
      ctx.translate(-cx, -cy);
      const y = top - 16;
      line(cx - 61 * show, y, cx - 10 * show, y, accent, 1.1);
      line(cx + 10 * show, y, cx + 61 * show, y, accent, 1.1);
      ctx.save();
      ctx.translate(cx, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = accent;
      ctx.fillRect(-2.5, -2.5, 5, 5);
      ctx.restore();
    } else if (id === 10 || id === 8) {
      const pulse = id === 10 ? hit * 0.02 : Math.sin(local * 18) * 0.035 * Math.exp(-local * 5);
      ctx.translate(cx, cy);
      ctx.scale(1 + pulse, 1 + pulse);
      ctx.translate(-cx, -cy);
    }
    if (id === 9 && index === 0) {
      ctx.font = typeface('clean', 15);
      lettering('Viewer question', cx, top - 20, width, 15);
    } else if (id === 7 && index === shots.length - 2) {
      const n = 3 * s.p;
      const y = top - 34;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, y, 20, -Math.PI / 2, TAU * (1 - (n % 1)) - Math.PI / 2);
      ctx.stroke();
      ctx.font = typeface('bold', 21);
      lettering(String(Math.max(1, 3 - Math.floor(n))), cx, y, width, 21);
    } else if (id === 5) {
      for (let i = -8; i <= 8; ++i) {
        const dy = 1.5 + (1 + Math.cos(i * 0.3)) * (2 + 1.6 * Math.sin(time * 8 + i * 2.1));
        line(cx + i * 4, top - 18 - dy, cx + i * 4, top - 18 + dy, accent, 2);
      }
    } else if (id === 2 || id === 11) {
      const y = top - 18;
      line(cx - 42 * intro, y, cx - 12, y, accent, 1.5);
      line(cx + 12, y, cx + 42 * intro, y, accent, 1.5);
      ctx.beginPath();
      if (id === 2) {
        ctx.strokeStyle = accent;
        ctx.arc(cx, y, 7, Math.PI, TAU);
        ctx.stroke();
      } else {
        ctx.fillStyle = accent;
        for (let i = 0; i < 8; ++i) {
          const a = (i * TAU) / 8, r = i % 2 ? 2 : 8 + hit;
          ctx.lineTo(cx + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        ctx.fill();
      }
    }

    for (const [i, text] of rows.entries()) {
      const last = i === rows.length - 1;
      ctx.font = typeface(mode, size, mode === 'serif' && last && i > 0);
      const y = top + step * (i + 0.5);
      lettering(text, cx, y, width, size, last && i > 0 ? accent : cue ? '#fefefd' : paper);
    }
    ctx.restore();
  }

  function draw(recipe: Recipe, timeSeconds: number, playing: boolean, forceSeek = false) {
    if (disposed) return;
    const s = locate(recipe, timeSeconds);
    if (!s) {
      stop();
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, W, H);
      return;
    }
    const current = decoder(s.shots, s.index);
    const key = recipe.id + ':' + current + ':' + sourceKey(s.shot);
    const jump = forceSeek || lastKey !== key || Math.abs(timeSeconds - lastTime) > 0.2;
    active = new Set();
    const beat = isBeat(recipe) ? beatAt(recipe, timeSeconds) : undefined;
    // Integrate a short attack and release from the audio clock. Using the
    // same taps on seek and export avoids frame-rate-dependent animation.
    let impulse = 0;
    if (beat) {
      const pulse = (offset: number) => {
        const hit = beatAt(recipe, timeSeconds + offset);
        return 0.68 * hit.attack + 0.32 * hit.bass;
      };
      impulse = 0.15 * pulse(0.034) + 0.38 * pulse(0) + 0.3 * pulse(-0.038) + 0.17 * pulse(-0.083);
    }
    // Preload before the rapid cuts and keep this player in the bounded cache.
    if (beat && s.index < 8 && (playing || s.index === 7) &&
        (s.index !== lastIndex || !advancing) && hasBrettBreak(recipe, s.shots[8])) breakPlayer();
    picture(recipe, s, playing, jump, beat, impulse);
    title(recipe, s, timeSeconds, beat);
    const disclosure = recipe.showText !== false && reelDisclosure(recipe, s.shot);
    if (disclosure) {
      // Stay clear of the title and the right-hand social controls.
      ctx.save();
      ctx.font = typeface('clean', 15);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lettering(disclosure, W / 2, recipe.placement === 'lower' ? 141 : 702, 358, 15);
      ctx.restore();
    }
    if(recipe.floorplan && diagram?.naturalWidth) {
      drawMap(ctx,diagram,recipe.floorplan.points[s.index],s.local,recipe.placement==='lower');
    }
    const next = (s.index + 1) % s.shots.length;
    if (decoder(s.shots, next) !== current && (!needsTail(s) || next !== s.index - 1)) {
      if (s.index !== lastIndex || jump || s.length - s.local < 0.45) {
        for (const { player, camera } of sources(s.shots, next)) {
          at(player, camera, 0, false, false);
          if (beat && player?.photo && camera.focus && next !== s.shots.length - 1 && !player.preparing) {
            // Prepare the next subject once, while its photo is already in
            // the bounded player cache, before the next rapid cut.
            player.preparing = true;
            player.ready.then((loaded: boolean) => {
              if (loaded && !disposed && players.get(player.key) === player) {
                beatEffects?.prepare(player.video, camera.focus, next === 8);
              }
            });
          }
        }
      }
    }
    for (const player of players.values()) {
      if (!player.photo && !active.has(player) && !player.video.paused) player.video.pause();
    }
    previewRecipe = preview && beat ? recipe : undefined;
    advancing = playing;
    lastTime = timeSeconds;
    lastIndex = s.index;
    lastKey = key;
  }

  function stop() {
    advancing = false;
    for (const player of players.values()) {
      player.request = undefined;
      if (!player.photo) player.video.pause();
    }
    active.clear();
    lastKey = '';
    lastIndex = -1;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (repaint !== undefined) cancelAnimationFrame(repaint);
    previewRecipe = undefined;
    stop();
    for (const player of players.values()) release(player);
    layouts.clear();
    beatEffects = undefined;
    if (diagram) diagram.removeAttribute('src');
    diagram=undefined;
    diagramReady=undefined;
  }

  return { draw, stop, ready, dispose };
}
