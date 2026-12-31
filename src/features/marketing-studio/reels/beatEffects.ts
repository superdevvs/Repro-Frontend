import type { Recipe, Shot } from './reelModel';
import type { beatAt } from './beatMusic';

type Beat = ReturnType<typeof beatAt>;
type Media = HTMLImageElement | HTMLVideoElement;
type Flight = {
  x: number;
  y: number;
  z: number;
  roll: number;
  turn: number;
  size: number;
  id: number;
};

const W = 540, H = 960;
const focal = 630;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

// All positions are derived from timeline time. Scrubbing, dropped frames and
// export can visit a shot in any order without advancing a simulation.
function flightPath(p: number, beat: Beat) {
  const objects: Flight[] = [];
  const spin = p * (3.4 + 1.25 * p ** 4);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const phase = i * 2.4;
    const a = phase + spin * (1 + (i % 3) * 0.12);
    const radius = 0.56 + (i % 4) * 0.137 + beat.bass * 0.042;
    objects.push({
      id: i,
      x: Math.cos(a) * radius,
      y: 1.03 * Math.sin(phase * 1.6 + p * 2.1) + 0.16 * Math.cos(a),
      z: 2.35 + Math.sin(a) * radius - 0.35 * p,
      roll: Math.sin(a * 1.7) * 0.58,
      turn: phase + spin * 0.8,
      size: 0.39 + (i % 3) * 0.064,
    });
  }
  // Stagger the trajectories so that only one large object passes the lens
  // at a time. They enter from beyond the frame rather than scaling from zero.
  for (const [i, exit] of [0.129, 0.409, 0.677, 0.873].entries()) {
    const d = exit - p;
    if (d < 0 || d > 0.47) continue;
    const sign = i % 2 ? 1 : -1;
    objects.push({
      id: i + n,
      x: sign * (0.33 + 0.46 * d - 0.24 * Math.sin(11 * d) + 72 * d ** 4),
      y: (i % 3 ? -1 : 1) * (0.29 + 0.27 * Math.sin(8 * d + i)) - 0.2 * d,
      z: 0.19 + 6.65 * d,
      roll: sign * (0.6 - 4.75 * d),
      turn: sign * (1.2 - 7.8 * d),
      size: 0.55,
    });
  }
  if (p > 0.6) {
    const d = 1 - p;
    objects.push({
      id: n + 4,
      x: d * (2.36 + 23 * d * d),
      y: d * (1.93 - 13 * d),
      z: 0.128 + 8.4 * d,
      roll: -3.8 * d,
      turn: 4.1 * d,
      size: 0.69,
    });
  }
  return objects.sort((a, b) => b.z - a.z);
}

function polygon(ctx: CanvasRenderingContext2D, x: number, left: number, right: number, a: number, b: number) {
  ctx.beginPath();
  ctx.moveTo(x + left, -a);
  ctx.lineTo(x + right, -b);
  ctx.lineTo(x + right, b);
  ctx.lineTo(x + left, a);
  ctx.closePath();
}

// Project the two edges of a rigid, turning photographic print. Canvas has
// affine transforms, so the photograph is subdivided only along the depth axis.
function print(ctx: CanvasRenderingContext2D, texture: HTMLCanvasElement, card: Flight, zoom: number) {
  const { turn, size, id, z } = card;
  const c = Math.cos(turn), s = Math.sin(turn);
  const l = Math.max(0.09, z - size * 0.5 * s);
  const r = Math.max(0.09, z + size * 0.5 * s);
  const unit = focal * zoom * size;
  const left = -unit * c * 0.5 / l, right = unit * c * 0.5 / r;
  const a = unit * 0.354 / l, b = unit * 0.354 / r;
  const thickness = Math.max(0.7, Math.abs(s) * unit * 0.012 / z);
  const side = s < 0 ? -thickness : thickness;
  polygon(ctx, side, left, right, a, b);
  ctx.shadowColor = 'rgba(27,15,5,.4)';
  ctx.shadowBlur = Math.min(12, 10 / z);
  ctx.shadowOffsetY = Math.min(13, 8 / z);
  ctx.fillStyle = '#9d8262';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  if (Math.abs(left - right) < 0.85) return;
  polygon(ctx, 0, left, right, a, b);
  ctx.fillStyle = c > 0 ? '#fff9e9' : '#e8d9bd';
  ctx.fill();
  if (c > 0) {
    const strips = Math.min(34, Math.ceil(Math.abs(b - a) * 0.95) + 1);
    const crop = id % 3 === 0 ? 0.74 : 1;
    const sw = texture.width * crop, sh = texture.height * crop;
    const sx = (texture.width - sw) * 0.5, sy = (texture.height - sh) * 0.5;
    const edge = (q: number) => unit * c * q / Math.max(0.09, z + size * q * s);
    const endHeight = (q: number) => unit * 0.303 / Math.max(0.09, z + size * q * s);
    const h1 = endHeight(-0.4635), h2 = endHeight(0.4635);
    const x1 = edge(-0.4635), x2 = edge(0.4635);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x1, -h1 * 1.035);
    ctx.lineTo(x2, -h2 * 1.035);
    ctx.lineTo(x2, h2 * 0.965);
    ctx.lineTo(x1, h1 * 0.965);
    ctx.closePath();
    ctx.clip();
    for (let i = 0; i < strips; i++) {
      const q = (i / strips - 0.5) * 0.927;
      const dw = edge(q + 0.927 / strips) - edge(q);
      const h = endHeight(q + (s > 0 ? 0 : 0.927 / strips)) + 0.7;
      // Fractional overlap prevents a light hairline between neighboring strips.
      ctx.drawImage(texture, sx + (sw * i) / strips, sy, sw / strips, sh,
        edge(q), -h - h * 0.035, dw + (i + 1 === strips ? 0 : 0.65), h * 2);
    }
    ctx.restore();
  } else {
    // Letterpress detailing on the back of each archival print.
    polygon(ctx, 0, left * 0.93, right * 0.93, a * 0.91, b * 0.91);
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = '#ba9960';
    ctx.stroke();
    const em = Math.min(a, b) * 0.26;
    ctx.save();
    ctx.scale(-c, 1);
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-em / 2, -em / 2, em, em);
    ctx.strokeRect(-em * 0.35, -em * 0.35, em * 0.7, em * 0.7);
    ctx.restore();
  }
  const light = ctx.createLinearGradient(left, -a, right, b);
  light.addColorStop(0, 'rgba(255,249,219,.17)');
  light.addColorStop(0.46, 'rgba(255,255,255,' + (0.04 + 0.2 * Math.pow(Math.abs(s), 3)) + ')');
  light.addColorStop(1, 'rgba(42,24,9,' + (0.10 + 0.22 * Math.abs(s)) + ')');
  polygon(ctx, 0, left, right, a, b);
  ctx.fillStyle = light;
  ctx.fill();
}


// The approved cut alternates quick detail inserts with slower reveals. These
// moves are offsets from the chosen framing, in viewport units and radians.
type Move = [number, number, number, number, number, number, number];
const moves: Move[] = [
  // scale start/end, roll start/end, pan x/y, exponential speed ramp
  [1.02, 1.24, -0.028, 0.015, 0.065, -0.07, 0.6], // print pass
  [1.14, 1.19, -0.105, 0, -0.07, 0.09, 1.5],
  [1.06, 1.79, -0.012, 0, 0.02, -0.04, 2.1],
  [1.12, 1.15, -0.038, 0.012, 0.17, 0.025, 0.8],
  [1.16, 1.11, 0.027, -0.014, 0.21, 0.03, 0.25],
  [1.15, 1.07, -0.029, 0.013, 0.07, 0.025, 0.21],
  [1.06, 1.14, 0.013, 0, -0.08, -0.03, 0.65],
  [1.33, 1.07, 0.047, 0, 0.025, 0.02, -0.6],
  [1.19, 1.14, 0.036, -0.024, -0.1, 0.07, 0],
  [2.49, 1.165, 0.7, -0.16, -0.09, 0.03, -0.8], // spin out
  [1.08, 1.28, -0.057, 0.017, 0.12, -0.08, 0.62],
  [1.13, 1.09, 0.017, -0.012, -0.14, 0.02, 0.11],
  [1.25, 1.15, -0.018, 0, 0.025, -0.06, 0.2],
  [1.04, 1.43, -0.018, 0, -0.04, 0.02, 1.1],
  [1.18, 1.12, 0.03, -0.045, 0.11, 0.08, -0.8],
  [1.23, 1.13, -0.019, 0.017, 0.24, -0.05, -0.42],
  [1.24, 1.04, 0.227, -0.22, -0.04, 0.025, -0.4],
  [1.22, 1.06, -0.034, 0.013, 0.05, 0.02, 0.3],
  [1.19, 1.024, 0.026, 0, -0.03, 0.01, 0],
];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function camera(shot: Shot, index: number, last: boolean, p: number, beat: Beat, w: number, h: number) {
  const finale = last && index > 0;
  const [start, end, from, to, dx, dy, ramp] = moves[finale ? 18 : index] ?? moves[3];
  const q = finale ? 1 - (1 - p) ** 2.2 : ramp ? Math.expm1(ramp * p) / Math.expm1(ramp) : p;
  const feature = index === 8 && !finale;
  const out = feature ? smooth((p - 0.83) / 0.18) : 0;
  let zoom = mix(start, end, q);
  let roll = mix(from, to, q);
  if (!finale) {
    if (index === 1) {
      zoom = 1.06 + 0.101 * Math.exp(-p * 9) + 0.035 * p + 0.54 * smooth((p - 0.87) / 0.16);
      roll = -0.105 * (1 - p) ** 4 + 0.012 * Math.sin(p * Math.PI);
    } else if (index === 6 || index === 13) {
      zoom += 0.26 * p ** 6;
    } else if (feature) {
      zoom += 0.17 * Math.cos(Math.PI * p * 2) + 0.99 * out;
      roll -= 0.18 * out;
    } else if (index === 9) {
      roll = to + (from - to) * (1 - p) ** 2;
      zoom = end + (start - end) * (1 - p) ** 3;
    } else if (index === 16) {
      roll = 0.227 - 0.82 * smooth((p - 0.69) / 0.49);
    }
    // The furniture carries its own impulse. Keep the room on its dolly path.
    if (!shot.focus) zoom += 0.008 * beat.bass + 0.009 * beat.attack;
    if (shot.fx === 'snap') zoom += 0.13 * (1 - clamp(p * shot.sec / 0.27)) ** 3;
  }
  const c = Math.abs(Math.cos(roll)), s = Math.abs(Math.sin(roll));
  const wide = (W * c + H * s) / 2, tall = (H * c + W * s) / 2;
  // Clamp against the *rotated* viewport. A portrait source needs more room
  // for the spin than a landscape one, even with identical crop settings.
  const scale = Math.max(Math.max(W / w, H / h) * zoom * (shot.zoom ?? 1),
    (wide * 2 + 1) / w, (tall * 2 + 1) / h);
  const axis = (size: number, half: number, pan: number, frame?: number, target?: number) => {
    const margin = half / scale;
    const center = frame != null ? mix(margin, size - margin, frame)
      : mix(0.5, target ?? 0.5, feature ? 0.7 + 0.3 * out : 0.68) * size;
    return Math.min(size - margin, Math.max(margin, center + (q - 0.5) * pan / scale));
  };
  return {
    scale, roll,
    x: axis(w, wide, dx * W, shot.focalX, shot.focus?.x),
    y: axis(h, tall, dy * H, shot.focalY, shot.focus?.y),
  };
}


// Use edge-aware distances to the subject core and its surroundings. The
// detector gives a box, never a matte. Do this once on a small copy, keeping
// the original resolution for the actual furniture layer.
function silhouette(pixels: Uint8ClampedArray, w: number, h: number,
  x0: number, y0: number, width: number, height: number, table: boolean) {
  const n = w * h;
  const front = new Float32Array(n), back = new Float32Array(n);
  const horizontal = new Float32Array(n), vertical = new Float32Array(n);
  const edge = (i: number, j: number) => {
    const diff = Math.abs(pixels[i] - pixels[j]) + Math.abs(pixels[i + 1] - pixels[j + 1])
      + Math.abs(pixels[i + 2] - pixels[j + 2]);
    return diff;
  };
  for (let i = 0; i < n; i++) {
    const x = i % w, y = Math.floor(i / w);
    const u = Math.abs((x - x0) / width - 0.5), v = (y - y0) / height;
    const outside = Math.max(u, Math.abs(v - 0.5));
    const core = table ? u < 0.39 && v > 0.13 && v < 0.43 : u < 0.26 && v > 0.27 && v < 0.68;
    front[i] = core ? 0 : 1e6;
    back[i] = outside > 0.545 ? 0 : 1e6;
    if (x) horizontal[i] = edge(i * 4, i * 4 - 4);
    if (y) vertical[i] = edge(i * 4, (i - w) * 4);
  }
  // Bidirectional sweeps propagate labels around legs and openings, stopping
  // at color discontinuities. No readback of the playing canvas is needed.
  for (let k = 0; k < 6; k++) {
    const step = k % 2 ? -1 : 1;
    for (let i = step > 0 ? 0 : n - 1; i >= 0 && i < n; i += step) {
      const x = i % w, j = i - step, l = i - step * w;
      if (step > 0 ? x > 0 : x < w - 1) {
        const d = horizontal[Math.max(i, j)];
        front[i] = Math.min(front[i], Math.max(front[j], d) + 0.34);
        back[i] = Math.min(back[i], Math.max(back[j], d) + 0.34);
      }
      if (l >= 0 && l < n) {
        const d = vertical[Math.max(i, l)];
        front[i] = Math.min(front[i], Math.max(front[l], d) + 0.34);
        back[i] = Math.min(back[i], Math.max(back[l], d) + 0.34);
      }
    }
  }
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    mask[i] = Number(front[i] < back[i] * 1.04 + 1);
  }
  return mask;
}

// A curated shot can carry a precise contour. Retain its exact full-resolution
// edge and fill only the strip it uncovers with nearby floor or wall texture.
function isolatedLayer(source: HTMLImageElement, outline: number[], x: number, y: number, sw: number, sh: number, table: boolean) {
  const layer = document.createElement('canvas');
  const donor = document.createElement('canvas');
  const plate = document.createElement('canvas');
  const ratio = Math.min(1, 1280 / Math.max(sw, sh));
  for (const canvas of [layer, donor, plate]) {
    canvas.width = Math.round(sw * ratio);
    canvas.height = Math.round(sh * ratio);
  }
  const fg = layer.getContext('2d'), bg = donor.getContext('2d'), patch = plate.getContext('2d');
  if (!fg || !bg || !patch) return;
  const { width, height } = layer;
  const contour = new Path2D();
  for (let i = 0; i < outline.length; i += 2) {
    contour.lineTo((outline[i] * source.naturalWidth - x) * width / sw,
      (outline[i + 1] * source.naturalHeight - y) * height / sh);
  }
  contour.closePath();
  fg.clip(contour, 'evenodd');
  fg.drawImage(source, x, y, sw, sh, 0, 0, width, height);
  bg.drawImage(source, x, y, sw, sh, 0, 0, width, height);
  bg.globalCompositeOperation = 'destination-out';
  bg.fill(contour, 'evenodd');
  bg.lineWidth = 10;
  bg.stroke(contour);
  patch.lineWidth = 5;
  patch.shadowColor = '#000';
  patch.shadowBlur = 8;
  patch.fill(contour, 'evenodd');
  patch.stroke(contour);
  patch.shadowColor = 'transparent';
  patch.globalCompositeOperation = 'source-atop';
  patch.fillStyle = '#605347';
  patch.fillRect(0, 0, width, height);
  // Diffuse intact neighboring colors inwards, coarse to fine. Do not
  // stamp repeated copies of distinctive textures under the raised object.
  const sample = document.createElement('canvas');
  const atlas = sample.getContext('2d');
  if (!atlas) return;
  for (const size of [4, 8, 16, 32, 64, 128, 256]) {
    sample.width = Math.max(1, Math.round(width * size / Math.max(width, height)));
    sample.height = Math.max(1, Math.round(height * size / Math.max(width, height)));
    atlas.imageSmoothingQuality = 'high';
    atlas.drawImage(donor, 0, 0, sample.width, sample.height);
    for (let i = 0; i < 4; i++) patch.drawImage(sample, 0, 0, width, height);
  }
  // Carry fine grain up from the floor immediately below the feet. Limit
  // this to the lower half so wall trim and grilles stay in place.
  if (y + sh < source.naturalHeight) {
    const dy = Math.round(height * 0.115);
    const fade = bg.createLinearGradient(0, height * 0.75, 0, height * 0.87);
    fade.addColorStop(0, '#000');
    fade.addColorStop(1, 'rgba(0,0,0,0.03)');
    bg.fillStyle = fade;
    bg.fillRect(0, 0, width, height);
    patch.drawImage(donor, 0, -dy);
  }
  // A raised table reveals the original contact shadows, slightly wider
  // than the feet. Feather a clean sample from lower on the same floor over
  // each footprint, then soften the contact shadow as the table rises.
  if (table && y + sh * 1.18 < source.naturalHeight) {
    const feet: number[][] = [[], []];
    for (let i = 0; i < outline.length; i += 2) {
      const px = (outline[i] * source.naturalWidth - x) * width / sw;
      const py = (outline[i + 1] * source.naturalHeight - y) * height / sh;
      if (py > height * 0.815) feet[Number(px >= width / 2)].push(px);
    }
    for (const foot of feet) {
      if (!foot.length) continue;
      const left = Math.min(...foot), right = Math.max(...foot);
      const radius = right - left;
      if (radius < 3 || radius > width * 0.18) continue;
      const cx = (left + right) / 2, cy = height * 0.856;
      bg.globalCompositeOperation = 'source-over';
      bg.clearRect(0, 0, width, height);
      bg.save();
      bg.translate(cx, cy);
      bg.scale(radius, radius * 0.52);
      const feather = bg.createRadialGradient(0, 0, 0.66, 0, 0, 1);
      feather.addColorStop(0, '#000');
      feather.addColorStop(1, 'transparent');
      bg.fillStyle = feather;
      bg.fillRect(-1, -1, 2, 2);
      bg.restore();
      bg.globalCompositeOperation = 'source-in';
      bg.drawImage(source, x, y + 0.18 * sh, sw, sh, 0, 0, width, height);
      patch.globalCompositeOperation = 'source-over';
      patch.drawImage(donor, 0, 0);
      patch.save();
      patch.translate(cx, cy);
      patch.scale(radius, radius * 0.38);
      const shade = patch.createRadialGradient(0, 0, 0, 0, 0, 1);
      shade.addColorStop(0, 'rgba(11,19,27,.35)');
      shade.addColorStop(1, 'transparent');
      patch.fillStyle = shade;
      patch.fillRect(-1, -1, 2, 2);
      patch.restore();
    }
  }
  return { layer, plate };
}

type Focus = NonNullable<Shot['focus']>;
function extract(source: HTMLImageElement, focus: Focus, featured: boolean) {
  const iw = source.naturalWidth, ih = source.naturalHeight;
  const width = iw * focus.w, height = ih * focus.h;
  if (width < 16 || height < 16) return;
  const ox = iw * focus.x, oy = ih * focus.y;
  const x = Math.max(0, Math.floor(ox - width * 0.64)), y = Math.max(0, Math.floor(oy - height * 0.64));
  const sw = Math.min(iw - x, Math.ceil(ox + width * 0.64) - x);
  const sh = Math.min(ih - y, Math.ceil(oy + height * 0.64) - y);
  const bounds = { x, y, sw, sh, ox, oy, width, height, label: focus.label };
  if (focus.outline?.length) {
    const exact = isolatedLayer(source, focus.outline, x, y, sw, sh, /table/i.test(focus.label));
    if (exact) return { ...bounds, ...exact };
  }
  const scale = Math.min(1, (featured ? 144 : 96) / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale)), h = Math.max(1, Math.round(sh * scale));
  const plate = document.createElement('canvas');
  plate.width = w;
  plate.height = h;
  const copy = plate.getContext('2d', { willReadFrequently: true });
  if (!copy) return;
  copy.drawImage(source, x, y, sw, sh, 0, 0, w, h);
  let image: ImageData;
  try {
    image = copy.getImageData(0, 0, w, h);
  } catch {
    // Cross-origin sources without readable pixels still get the camera move.
    return;
  }
  const mask = silhouette(image.data, w, h, (ox - x - width / 2) * w / sw, (oy - y - height / 2) * h / sh,
    width * w / sw, height * h / sh, /table/i.test(focus.label));
  // Blend between the contour and the surrounding floor. Narrow legs and open
  // chair backs can span both labels, so keep displacement continuous there.
  const n = w * h;
  const alpha = copy.createImageData(w, h);
  for (let i = 0; i < n; i++) {
    const u = Math.abs((x + (i % w) / w * sw - ox) / width);
    const v = Math.abs((y + Math.floor(i / w) / h * sh - oy) / height);
    const border = smooth((0.63 - Math.max(u, v)) / 0.22);
    alpha.data[i * 4 + 3] = 255 * border * (0.7 + 0.3 * mask[i]);
  }
  copy.putImageData(alpha, 0, 0);
  const detail = Math.min(1, (featured ? 576 : 448) / Math.max(sw, sh));
  const layer = document.createElement('canvas');
  const cols = layer.width = Math.max(1, Math.round(sw * detail));
  const rows = layer.height = Math.max(1, Math.round(sh * detail));
  const paint = layer.getContext('2d', { willReadFrequently: true });
  if (!paint) return;
  paint.save();
  paint.filter = 'blur(' + 0.066 * detail * Math.min(width, height) + 'px)';
  paint.drawImage(plate, 0, 0, cols, rows);
  paint.restore();
  const weight = paint.getImageData(0, 0, cols, rows).data;
  paint.drawImage(source, x, y, sw, sh, 0, 0, cols, rows);
  const data = paint.getImageData(0, 0, cols, rows).data;
  const frame = paint.createImageData(cols, rows);
  return { ...bounds, layer, paint, frame, weight, data };
}

// Inverse-map the local displacement instead of translating a rectangular
// crop. Each pixel has exactly one source, including at thin chair legs.
function animateObject(ctx: CanvasRenderingContext2D, cut: NonNullable<ReturnType<typeof extract>>,
  feature: boolean, hit: number, p: number) {
  const { layer, x, y, sw, sh, ox, oy, width, height, label } = cut;
  const chair = /chair|stool|bench/i.test(label);
  const plant = /plant|vase|flower/i.test(label);
  const island = /island|cabinet|counter/i.test(label);
  const drift = feature ? Math.sin(p * 2 * Math.PI) : 0;
  const amount = feature ? 0.16 + 0.1 * drift + 0.82 * hit : 0.42 * hit;
  const sway = Math.sin((p * (feature ? plant ? 8 : 13 : 3) + 0.2) * Math.PI) * amount;
  const rise = Math.min(height * (plant || island ? 0.017 : 0.063), width * 0.06) * amount;
  const lean = (plant ? 0.079 : chair ? 0.051 : island ? 0.009 : 0.017) * sway;
  const grow = amount * (island ? 0.085 : 0.047);
  if ('plate' in cut) {
    const exit = feature ? smooth((p - 0.86) / 0.16) : 0;
    const lift = Math.min(width, height) * (island ? 0.052 : chair ? 0.121 : 0.182) * amount;
    const size = 1 + grow + 0.1 * exit;
    ctx.drawImage(cut.plate, x, y, sw, sh);
    ctx.save();
    ctx.translate(ox + (chair ? 0.024 : 0.007) * sway * width, oy - lift);
    ctx.rotate(lean);
    ctx.scale(size, size);
    ctx.drawImage(layer, x - ox, y - oy, sw, sh);
    ctx.restore();
  } else {
    const { paint, frame, weight, data } = cut;
    const cols = layer.width, rows = layer.height;
    const cx = (ox - x) * cols / sw, cy = (oy - y + (plant ? 0.42 * height : 0)) * rows / sh;
    const up = rise * rows / sh;
    const side = (chair ? 0.022 : 0.007) * sway * width * cols / sw;
    const dst = frame.data;
    // Fixed-point channel weights keep the small animated patch inexpensive.
    for (let v = 0; v < rows; v++) {
      const a = (v - cy) * lean - side, b = up - (v - cy) * grow;
      for (let u = 0; u < cols; u++) {
        const i = (v * cols + u) * 4;
        const t = weight[i + 3] / 255;
        const px = Math.max(0, Math.min(cols - 1.001, u + t * (a - (u - cx) * grow)));
        const py = Math.max(0, Math.min(rows - 1.001, v + t * (b - (u - cx) * lean)));
        const x0 = px | 0, y0 = py | 0;
        const fx = ((px - x0) * 256) | 0, fy = ((py - y0) * 256) | 0;
        const top = (y0 * cols + x0) * 4, bottom = top + 4 * cols;
        for (let c = 0; c < 3; c++) {
          const t0 = data[top + c] * (256 - fx) + data[top + c + 4] * fx;
          const t1 = data[bottom + c] * (256 - fx) + data[bottom + c + 4] * fx;
          dst[i + c] = (t0 * (256 - fy) + t1 * fy) >> 16;
        }
        dst[i + 3] = Math.min(255, weight[i + 3] * 3);
      }
    }
    paint.putImageData(frame, 0, 0);
    ctx.drawImage(layer, x, y, sw, sh);
  }
  ctx.save();
  ctx.translate(ox, oy + height * 0.49);
  ctx.scale(width * 0.52, Math.min(width, height) * (0.08 + amount * 0.065));
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, 'rgba(20,14,13,' + (0.23 * amount) + ')');
  shadow.addColorStop(1, 'rgba(18,12,8,0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

// Reuse live frames from the existing player cache for the opening prints.
export function createBeatEffects() {
  const textures = new WeakMap<Media, { image: HTMLCanvasElement; key: string }>();
  function snapshot(source: Media, shot: Shot) {
    const video = 'videoWidth' in source;
    const w = video ? source.videoWidth : source.naturalWidth;
    const h = video ? source.videoHeight : source.naturalHeight;
    if (!w || !h) return;
    let texture = textures.get(source);
    if (!texture) {
      const image = document.createElement('canvas');
      // The last print fills the HD frame. Bound the texture by available
      // source pixels so the instant poster remains cheap to draw.
      const size = Math.min(2, w / 512, h / 340);
      image.width = Math.max(1, Math.round(512 * size));
      image.height = Math.max(1, Math.round(340 * size));
      texture = { image, key: '' };
      textures.set(source, texture);
    }
    const atlas = texture.image;
    const key = [shot.focalX, shot.focalY, shot.zoom, video ? source.currentTime : 0].join(':');
    if (texture.key === key) return atlas;
    const copy = atlas.getContext('2d', { alpha: false });
    if (!copy) return;
    const scale = Math.max(atlas.width / w, atlas.height / h) * (shot.zoom ?? 1);
    const sw = atlas.width / scale, sh = atlas.height / scale;
    copy.drawImage(source, (w - sw) * (shot.focalX ?? 0.5), (h - sh) * (shot.focalY ?? 0.5),
      sw, sh, 0, 0, atlas.width, atlas.height);
    texture.key = key;
    return atlas;
  }

  const cutouts = new WeakMap<HTMLImageElement, {
    key: string; outline?: number[]; cut: ReturnType<typeof extract>;
  }>();
  function prepare(source: HTMLImageElement, focus: Focus, feature: boolean) {
    const { x, y, w, h, label, outline } = focus;
    const key = [x, y, w, h, label, feature].join(':');
    let subject = cutouts.get(source);
    if (subject?.key !== key || subject.outline !== outline) {
      subject = { key, outline, cut: extract(source, focus, feature) };
      cutouts.set(source, subject);
    }
    return subject.cut;
  }
  function draw(ctx: CanvasRenderingContext2D, source: Media, recipe: Recipe, index: number, p: number,
    beat: Beat, impulse: number, prints: { source: HTMLImageElement; shot: Shot }[] = []) {
    const shot = recipe.shots[index];
    const closing = index === recipe.shots.length - 1;
    const feature = index === 8 && !closing;
    const video = 'videoWidth' in source;
    const w = video ? source.videoWidth : source.naturalWidth;
    const h = video ? source.videoHeight : source.naturalHeight;
    if (!w || !h) return;
    const pose = camera(shot, index, closing, p, beat, w, h);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(pose.roll);
    ctx.scale(pose.scale, pose.scale);
    ctx.translate(-pose.x, -pose.y);
    ctx.drawImage(source, 0, 0, w, h);
    if (!video && !closing && shot.focus && (feature || impulse > 0)) {
      const cut = prepare(source, shot.focus, feature);
      if (cut) animateObject(ctx, cut, feature, impulse, p);
    }
    ctx.restore();

    const glow = ctx.createRadialGradient(253, 326, 38, 270, 420, 581);
    glow.addColorStop(0, 'rgba(255,230,178,' + (0.022 + beat.energy * 0.028 + beat.attack * 0.036) + ')');
    glow.addColorStop(0.56, 'rgba(63,41,18,0)');
    glow.addColorStop(1, 'rgba(16,11,14,.25)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    if (index !== 0) return;
    const texture = snapshot(source, shot);
    if (!texture) return;
    const photos = [texture, ...prints.map(({ source, shot }) => snapshot(source, shot) ?? texture)];
    // On a one-shot edit leave the final image unobstructed.
    const u = closing ? Math.min(p * 1.25, 0.78) : p;
    for (const object of flightPath(u, beat)) {
      const magnify = 1 + beat.bass * 0.047 + beat.attack * 0.018;
      const x = W / 2 + object.x * focal / object.z;
      const y = H / 2 + object.y * focal / object.z;
      const radius = focal * object.size / object.z;
      if (x < -radius || x > W + radius || y < -radius || y > H + radius) continue;
      ctx.save();
      if (closing) ctx.globalAlpha *= 1 - smooth((p - 0.5) / 0.16);
      ctx.translate(x, y);
      ctx.rotate(object.roll);
      print(ctx, photos[object.id % photos.length], object, magnify);
      ctx.restore();
    }
  }

  return { draw, prepare };
}
