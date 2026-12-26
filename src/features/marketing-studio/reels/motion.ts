import { cameras, continuesTake, sourceWindow, sourceKey, type Recipe, type Shot } from './reelModel';
import { reelDisclosure } from './reelDisclosure';
import {diagramKey, drawMap} from './reelMap';
// Timeline time is authoritative for playback, still previews and export.
export function createMotion(canvas: HTMLCanvasElement, videos: Record<string, string>, scale = 1) {
  const W = 540,
    H = 960,
    TAU = 2 * Math.PI;
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.scale(scale, scale);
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
    v.pause();
    v.removeAttribute('src');
    v.load();
    players.delete(player.key);
  }

  function acquire(index, clip, role = 0) {
    const src = videos[clip];
    if (!src || disposed) return null;
    // Consecutive shots can use the same source at different playheads.
    const key = index + ':' + role;
    let player = players.get(key);
    if (player && player.src !== src) {
      release(player);
      player = null;
    }
    if (player) players.delete(key);
    else {
      const video = document.createElement('video');
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.crossOrigin = 'anonymous';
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
      player: acquire(decoder(shots, index), sourceKey(camera), role),
    }));
  }

  // Integrate a velocity curve over the shot. The middle of a reveal gets
  // more screen time while the total still runs from the first frame to the last.
  function timing(video: HTMLVideoElement, p: number, shot: Shot) {
    const length = span(shot);
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : length;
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
    if (v.error || v.readyState < 1) return null;
    const { time, rate } = timing(v, p, shot);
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
    const request = Symbol();
    player.request = request;
    const current = () => !disposed && players.get(player.key) === player && player.request === request;
    const loaded = () => !v.seeking && v.readyState >= 2 && v.videoWidth > 0;
    // WebKit can leave a paused decoder seeking indefinitely after a rapid jump
    // across a transition. Restart only that decoder, never a superseding seek.
    for (let attempt = 0; attempt < 2; attempt++) {
      if (await waitFor(v, () => v.readyState >= 1 && !v.seeking)) {
        if (!current()) return false;
        const { time } = timing(v, p, shot);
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

  async function ready(recipe: Recipe, time = 0) {
    const s = locate(recipe, time);
    if (disposed || !s) return false;
    const waiting = sources(s.shots, s.index).map((x) => warm(x.player, x.camera, s.p));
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

  function footage(shots, index, p, playing, jump, recipe) {
    const shot = shots[index];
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
    } else {
      const hit = shot.fx === 'snap' ? 0.19 * (1 - ease((p * span(shot)) / 0.27)) : 0;
      cover(media[0], 0, H, 1 + hit, shot);
    }
  }

  function picture(recipe, s, playing, jump) {
    const { shots, index, shot, p, local, length } = s;
    const u = clamp(local / Math.min(0.34, length * 0.3));
    ctx.save();
    // Some GPU decoders report HAVE_CURRENT_DATA a frame before the first
    // texture can be drawn. Never let prior captions bleed into a fresh shot.
    if (jump || !playing) cover(null, 0, H);
    if (needsTail(s)) {
      const t = u * u * (3 - 2 * u);
      ctx.save();
      if (shot.fx === 'push') ctx.translate(-Math.round(t * W), 0);
      footage(shots, index - 1, 1, false, false, recipe);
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
    footage(shots, index, p, playing, jump, recipe);
    ctx.restore();
    if (shot.fx === 'flash' && index > 0 && local < 0.21) {
      ctx.fillStyle = 'rgba(255,249,239,' + 0.72 * (1 - ease(local / 0.21)) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function typeface(style, size, emph = false) {
    const px = size + 'px ';
    if (style === 'serif') return (emph ? 'italic ' : '') + 'bold ' + px + 'Georgia, serif';
    if (style === 'clean') return '600 ' + px + '"Segoe UI", Helvetica, Arial, sans-serif';
    return '900 ' + px + '"Arial Black", "Segoe UI", Arial, sans-serif';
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
      step = size * (style === 'serif' ? 1.075 : 1.125);
      const compact = text.length <= 26 && rows.length > 2 && size >= 38 && !text.includes('\n');
      if (!compact && step * rows.length <= height) break;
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

  function dim(cy, depth, alpha) {
    const g = ctx.createLinearGradient(0, cy - depth, 0, cy + depth);
    const ink = 'rgba(7,11,23,' + alpha + ')';
    g.addColorStop(0, 'rgba(7,11,23,0)');
    g.addColorStop(0.32, ink);
    g.addColorStop(0.68, ink);
    g.addColorStop(1, 'rgba(7,11,23,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function title(recipe, s, time) {
    if (recipe.showText === false) return;
    const { shot, index, local, length, shots } = s;
    const id = Number(recipe.id),
      voting = cameras(shots, index).length === 2;
    const bubble = id === 9 && index === 0;
    const countdown = id === 7 && index === shots.length - 2;
    const winner = id === 7 && index === shots.length - 1;
    const pulse = id === 10;
    const quiet = id === 5;
    const beat = (time * clamp(Number(recipe.bpm) || 96, 40, 220)) / 60;
    const hit = Math.pow(1 - (beat % 1), 4);
    const accent = /^#[0-9a-f]{6}$/i.test(recipe.accent) ? recipe.accent : '#FFE79B';
    const rgb = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16));
    const bright = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722 > 148;
    const highlight = bright ? accent : paper,
      onAccent = bright ? dark : paper;
    const mode = ['bold', 'serif', 'clean'].includes(recipe.font)
      ? recipe.font
      : [0, 2, 6, 11].includes(id)
        ? 'serif'
        : [4, 5, 8, 9].includes(id)
          ? 'clean'
          : 'bold';

    let content = String(shot.line || '').trim();
    if (!content) return;
    if (winner) content = content.replace(/\s+·\s+/, '\n');
    if (mode === 'bold' && !winner) content = content.toUpperCase();
    const anchor = ['top', 'center', 'lower'].includes(recipe.placement)
      ? recipe.placement
      : voting || pulse
        ? 'center'
        : quiet || id === 2 || (id === 11 && index > 1)
          ? 'lower'
          : 'top';
    const cx = 249;
    let cy = anchor === 'top' ? 206 : anchor === 'lower' ? 624 : voting ? 476 : 445;
    const width = bubble ? 355 : 394;
    let initial = bubble ? 35 : winner ? 66 : quiet ? 40 : pulse ? 68 : mode === 'bold' ? 52 : 48;
    if (content.length > 18 && !pulse) initial = Math.min(initial, 45);
    const { rows, size, step, h } = fit(content, mode, width, bubble ? 138 : pulse ? 176 : 154, initial);
    const intro = ease((local + 0.075) / Math.min(0.33, length * 0.38));
    const out = clamp((length - local) / 0.11);
    const entered = 1 - intro;
    const reply = id === 9 && index > 0;
    const tag = [1, 4, 8, 10].includes(id) || reply;
    const priceSpace = countdown ? 96 : 0;
    const topInset = bubble ? 65 : 18;
    cy = clamp(cy, 104 + h / 2 + topInset + priceSpace, 710 - h / 2 - 20);
    const top = cy - h / 2;
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (!bubble) dim(cy, Math.max(214, h * 1.1 + 74), quiet ? 0.48 : 0.55);
    ctx.globalAlpha = (0.78 + 0.22 * intro) * (0.78 + 0.22 * out);

    if (bubble) {
      // A viewer question appears inside a speech bubble. Only the
      // creator's editable hook and an illustrative reply mark are shown.
      ctx.translate(0, entered * 20);
      const bx = 38,
        by = top - 56,
        bw = 422,
        bh = h + 78;
      ctx.shadowColor = 'rgba(6,10,22,.26)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 7;
      pill(bx, by, bw, bh, 23, paper);
      ctx.shadowBlur = ctx.shadowOffsetY = 0;
      ctx.fillStyle = paper;
      ctx.beginPath();
      ctx.moveTo(bx + 36, by + bh - 3);
      ctx.lineTo(bx + 32, by + bh + 19);
      ctx.lineTo(bx + 66, by + bh - 3);
      ctx.fill();
      ctx.font = '600 18px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      pill(bx + 24, by + 17, 11, 11, 6, accent);
      ctx.fillStyle = '#41465C';
      ctx.fillText('Viewer question', bx + 45, by + 23);
      ctx.textAlign = 'center';
    } else {
      const scale = pulse
        ? 1 + hit * 0.034 - 0.1 * entered
        : id === 8
          ? 1 + Math.sin(local * 18) * 0.08 * Math.exp(-local * 5)
          : 1;
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      if (id === 8) ctx.rotate((index % 2 ? 1 : -1) * 0.037);
      ctx.translate(-cx, -cy);
    }
    if (countdown) {
      const n = 3 * s.p,
        y = top - 59;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 5;
      pill(cx - 39, y - 39, 78, 78, 39, 'rgba(9,12,20,.88)');
      ctx.beginPath();
      ctx.arc(cx, y, 36, -Math.PI / 2, TAU * (1 - (n % 1)) - Math.PI / 2);
      ctx.stroke();
      ctx.fillStyle = paper;
      ctx.font = typeface('bold', 38);
      ctx.fillText(String(Math.max(1, 3 - Math.floor(n))), cx, y + 1);
    }
    if (quiet) {
      for (let i = -9; i <= 9; ++i) {
        const dy = 2 + (1 + Math.cos(i * 0.3)) * (4 + 3 * Math.sin(time * 8 + i * 2.1));
        line(cx + i * 6, top - 31 - dy, cx + i * 6, top - 31 + dy, highlight, 3);
      }
    } else if (id === 2 || id === 11) {
      const y = top - 23;
      line(cx - 59 * intro, y, cx - 15, y, highlight, 1.5);
      line(cx + 15, y, cx + 59 * intro, y, highlight, 1.5);
      if (id === 2) {
        ctx.strokeStyle = highlight;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, y + 1, 10, Math.PI, TAU);
        ctx.stroke();
      } else {
        ctx.fillStyle = highlight;
        ctx.beginPath();
        for (let i = 0; i < 8; ++i) {
          const a = (i * TAU) / 8,
            r = i % 2 ? 3 : 11 + hit;
          ctx.lineTo(cx + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
    for (let i = 0; i < rows.length; ++i) {
      const text = rows[i],
        last = i === rows.length - 1;
      const boldBand = !bubble && tag && last;
      const emphasis = !bubble && last && (rows.length > 1 || winner);
      const fontSize = winner && i > 0 ? size * 0.59 : size;
      ctx.font = typeface(mode, fontSize, emphasis && mode === 'serif');
      let x = cx;
      if (!bubble && [1, 3, 6].includes(id)) {
        ctx.textAlign = 'left';
        x = 50;
      }
      const y = top + step * (i + 0.5) + (bubble ? 0 : entered * (12 + i * 5));
      const len = Math.min(width, ctx.measureText(text).width);
      const left = ctx.textAlign === 'left' ? x : x - len / 2;
      const bandY = y - step * 0.485;
      if (boldBand) {
        pill(left - 11, bandY, len + 22, step * 1.04, id === 8 ? 14 : 5, accent);
      } else if (id === 3 && last) {
        line(left, y + step * 0.51, left + len * intro, y + step * 0.51, accent, 5);
      } else if (id === 6 && i === 0) {
        line(left, bandY - 12, left + 60 * intro, bandY - 12, highlight, 3);
        line(left, bandY - 18, left, bandY - 6, highlight, 2);
      }
      const ink = bubble ? dark : boldBand ? onAccent : emphasis || winner ? highlight : paper;
      if (!bubble && !boldBand) {
        ctx.shadowColor = 'rgba(4,8,15,.62)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 3;
        ctx.strokeStyle = 'rgba(0,0,0,.25)';
        ctx.lineWidth = mode === 'bold' ? 2.5 : 1;
        ctx.strokeText(text, x, y, width);
      }
      ctx.fillStyle = ink;
      ctx.fillText(text, x, y, width);
      ctx.shadowBlur = ctx.shadowOffsetY = 0;
      ctx.shadowColor = 'transparent';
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
    picture(recipe, s, playing, jump);
    title(recipe, s, timeSeconds);
    const disclosure = recipe.showText !== false && reelDisclosure(recipe, s.shot);
    if (disclosure) {
      // Stay clear of the title and the right-hand social controls.
      ctx.save();
      ctx.font = typeface('clean', 16);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const y = recipe.placement === 'lower' ? 141 : 686;
      pill(34, y - 16, ctx.measureText(disclosure).width + 26, 32, 8, 'rgba(12,18,25,.82)');
      ctx.fillStyle = paper;
      ctx.fillText(disclosure, 47, y);
      ctx.restore();
    }
    if(recipe.floorplan && diagram?.naturalWidth) {
      drawMap(ctx,diagram,recipe.floorplan.points[s.index],s.local,recipe.placement==='lower');
    }
    const next = (s.index + 1) % s.shots.length;
    if (decoder(s.shots, next) !== current && (!needsTail(s) || next !== s.index - 1)) {
      if (s.index !== lastIndex || jump || s.length - s.local < 0.45) {
        for (const { player, camera } of sources(s.shots, next)) at(player, camera, 0, false, false);
      }
    }
    for (const player of players.values()) {
      if (!active.has(player) && !player.video.paused) player.video.pause();
    }
    lastTime = timeSeconds;
    lastIndex = s.index;
    lastKey = key;
  }

  function stop() {
    for (const player of players.values()) {
      player.request = undefined;
      player.video.pause();
    }
    active.clear();
    lastKey = '';
    lastIndex = -1;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    for (const player of players.values()) release(player);
    layouts.clear();
    if (diagram) diagram.removeAttribute('src');
    diagram=undefined;
    diagramReady=undefined;
  }

  return { draw, stop, ready, dispose };
}
