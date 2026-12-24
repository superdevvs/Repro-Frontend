import families from './social/googleFamilies.json';

export type LayerKind = 'text' | 'rectangle' | 'ellipse' | 'line' | 'path' | 'badge';
export type Layer = {
  id: string;
  kind: LayerKind;
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  color: string;
  opacity: number;
  text?: string;
  font?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  tracking?: number;
  align?: 'left' | 'center' | 'right';
  size?: number;
  shadow?: boolean;
  hidden?: boolean;
  locked?: boolean;
  points?: number[][];
  fill?: string;
};
export const fonts = [
  'Inter',
  'Georgia',
  'Arial',
  'Verdana',
  'Trebuchet MS',
  'Courier New',
  'Times New Roman',
  'Impact',
  'SocialSerif',
];
export const googleFamilies = families as [string, string][];
const allowed = new Set([...fonts, ...googleFamilies.map(([family]) => family)]);
const fontRequests = new Map<string, Promise<void>>();

export function fontFamily(name?: string) {
  return name && allowed.has(name) ? name : 'Inter';
}

// Request only the selected families. Avoid an HTTP request per entry in the picker.
export function ensureFamily(value: string): Promise<void> {
  const name = fontFamily(value);
  if (fonts.includes(name) || !document.fonts?.load) return Promise.resolve();
  const existing = fontRequests.get(name);
  if (existing) return existing;
  const loading = new Promise<void>((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=' +
      encodeURIComponent(name).replace(/%20/g, '+') +
      '&display=swap';
    const expired = window.setTimeout(fail, 12000);
    function fail() {
      window.clearTimeout(expired);
      link.remove();
      fontRequests.delete(name);
      reject(Error('Could not load ' + name + '. Check your connection or choose a local font.'));
    }
    link.onerror = fail;
    link.onload = () => {
      document.fonts.load('400 32px "' + name + '"').then(() => {
        window.clearTimeout(expired);
        resolve();
      }, fail);
    };
    document.head.appendChild(link);
  });
  fontRequests.set(name, loading);
  return loading;
}

export async function loadLayerFonts(layers: Layer[] = []) {
  const families = [...new Set(layers.map((l) => fontFamily(l.font)))];
  await Promise.all(families.map(ensureFamily));
  if (document.fonts?.load) {
    await Promise.all(
      layers
        .filter((l) => l.font && l.text)
        .map((l) =>
          document.fonts.load(
            (l.italic ? 'italic ' : '') + (l.bold ? '700 ' : '400 ') + '32px "' + fontFamily(l.font) + '"',
            l.text,
          ),
        ),
    );
  }
}
export const bound = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
export function makeLayer(kind: LayerKind, patch: Partial<Layer> = {}): Layer {
  const text = kind === 'text' || kind === 'badge';
  const w = text ? 0.52 : 0.24,
    h = text ? 0.1 : kind === 'line' ? 0.01 : 0.16;
  return {
    id: crypto.randomUUID(),
    kind,
    x: (1 - w) / 2,
    y: kind === 'badge' ? 0.22 : kind === 'text' ? 0.32 : (1 - h) / 2,
    w,
    h,
    angle: 0,
    color: text ? '#ffffff' : '#103d34',
    opacity: 1,
    fill: '#103d34',
    ...(text
      ? {
          text: kind === 'badge' ? 'OPEN HOUSE' : 'Your headline',
          font: 'Inter',
          bold: true,
          size: 0.05,
          shadow: kind === 'text',
        }
      : {}),
    ...patch,
  };
}
export function stroke(points: number[][]) {
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(0.005, Math.max(...xs) - x),
    h = Math.max(0.005, Math.max(...ys) - y);
  return makeLayer('path', {
    x,
    y,
    w,
    h,
    points: points.map(([a, b]) => [(a - x) / w, (b - y) / h]),
    size: 0.006,
  });
}
export function drawLayers(
  ctx: CanvasRenderingContext2D,
  layers: Layer[] | undefined,
  width: number,
  height: number,
) {
  for (const l of layers ?? []) {
    if (l.hidden) continue;
    ctx.save();
    const w = width * l.w,
      h = height * l.h;
    ctx.translate(l.x * width + w / 2, l.y * height + h / 2);
    ctx.rotate((l.angle * Math.PI) / 180);
    ctx.translate(-w / 2, -h / 2);
    ctx.globalAlpha *= l.opacity;
    ctx.fillStyle = l.color;
    if (l.shadow) {
      ctx.shadowColor = 'rgba(0,0,0,.52)';
      ctx.shadowBlur = ctx.canvas.width * 0.009;
      ctx.shadowOffsetY = ctx.canvas.width * 0.003;
    }
    if (l.kind === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (l.kind === 'path') {
      ctx.beginPath();
      ctx.lineWidth = (l.size ?? 0.006) * width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = l.color;
      l.points?.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
      ctx.stroke();
    } else if (l.kind === 'text' || l.kind === 'badge') {
      const pad = l.kind === 'badge' ? 0.06 * w : 0;
      if (l.kind === 'badge') {
        ctx.fillStyle = l.fill || '#103d34';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = l.color;
        ctx.shadowColor = 'transparent';
      }
      const lines = (l.text || '').split('\n');
      const size = Math.min((l.size ?? 0.05) * width, h / (1.15 * lines.length));
      const family = fontFamily(l.font);
      ctx.font =
        (l.italic ? 'italic ' : '') + (l.bold ? '700 ' : '400 ') + size + 'px "' + family + '", sans-serif';
      if (l.tracking && 'letterSpacing' in ctx) ctx.letterSpacing = l.tracking * size + 'px';
      ctx.textAlign = l.align || 'center';
      ctx.textBaseline = 'middle';
      const x = l.align === 'left' ? pad : l.align === 'right' ? w - pad : w / 2;
      lines.forEach((text, i) => {
        const y = h / 2 + (i - (lines.length - 1) / 2) * size * 1.15;
        ctx.fillText(text, x, y, w - 2 * pad);
        if (l.underline) {
          const len = Math.min(ctx.measureText(text).width, w - 2 * pad);
          ctx.fillRect(
            x - (l.align === 'left' ? 0 : l.align === 'right' ? len : len / 2),
            y + 0.5 * size,
            len,
            size * 0.055,
          );
        }
      });
    } else ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}
