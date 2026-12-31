import { beatTour } from './verticals';
import { fillSamples, type BeatFocus, type Recipe, type Shot, type Source } from './reelModel';

export type FrameNote = {
  focus?: BeatFocus;
  labels: string[];
  quality: number;
  light?: number;
  center?: number;
};

export async function studyPhoto(image: HTMLImageElement): Promise<FrameNote> {
  const canvas = document.createElement('canvas');
  const ratio = Math.min(1, 480 / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { labels: [], quality: 0 };
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  // Frame the strongest structural edges when there isn't a movable detail.
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let light = 0, samples = 0, moment = 0, weight = 0;
  for (let y = 2; y < canvas.height - 2; y += 3) {
    for (let x = 2; x < canvas.width - 2; x += 3) {
      const pos = (y * canvas.width + x) * 4;
      const g = data[pos + 1];
      light += (data[pos] + 2 * g + data[pos + 2]) / 4;
      samples++;
      const edge = Math.min(75, Math.abs(g - data[pos - 7]) + Math.abs(g - data[pos - canvas.width * 8 + 1]));
      moment += edge * x / canvas.width;
      weight += edge;
    }
  }
  const composition = { light: samples ? light / samples : 128, center: weight ? moment / weight : 0.5 };
  try {
    const { detectFeature } = await import('./detectFeature');
    return { ...composition, ...await detectFeature(canvas) };
  } catch {
    // Unsupported WASM and offline first edits can still use manual framing.
    return { ...composition, quality: 0, labels: [] };
  }
}

const rooms = ['front exterior', 'aerial', 'entry', 'foyer', 'exterior', 'kitchen', 'dining room', 'living room',
  'library', 'office', 'lounge', 'sunroom', 'bedroom', 'bathroom', 'terrace', 'deck', 'pool', 'garden', 'patio', 'backyard'];
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function scene(name: string, labels: string[], focus?: BeatFocus) {
  const words = ' ' + name.toLowerCase().replace(/[^a-z]+/g, ' ') + ' ';
  const named = rooms.find(room => words.includes(' ' + room + ' '));
  if (named) return title(named);
  if (labels.includes('bed')) return 'Bedroom';
  if (labels.includes('toilet')) return 'Bathroom';
  if (labels.some(l => ['oven', 'refrigerator', 'microwave'].includes(l))) return 'Kitchen';
  if (labels.includes('couch')) return 'Seating area';
  if (focus) return title(focus.label);
  return '';
}

export function directShot(shot: Shot, note?: FrameNote, closing = false): Shot {
  const focus = closing || !shot.photo ? undefined : note?.focus;
  const room = scene(shot.source?.name ?? '', note?.labels ?? [], focus);
  const demo = beatTour.recipe.shots[(shot.demoStill ?? 0) - 1];
  const custom = !!shot.line && (shot.autoLine ?? demo?.line) !== shot.line;
  const line = closing ? 'One last look' : room || (shot.sec <= 0.5 ? 'A closer look'
    : note?.light > 172 ? 'In the light' : note?.light < 106 ? 'Deep tones'
      : shot.sec >= 3 ? 'Take a look around' : 'Another angle');
  const motion = closing ? 'Ease back and settle on the last beat.'
    : focus ? 'Follow the ' + focus.label + ' on the beat, keeping the background steady.'
      : shot.sec <= 0.5 ? 'Cut on the accent and move through the detail.'
        : 'Glide across the frame with the music.';
  return {
    ...shot, focus, room: room || (closing ? 'Closing view' : 'Property view'), motion,
    line: custom ? shot.line : line, autoLine: line, audio: undefined, zoom: 1,
    focalX: focus ? undefined : note?.center ?? 0.5, focalY: focus ? undefined : 0.5,
  };
}

export function retarget(shot: Shot, changes: Partial<Shot>, closing: boolean): Shot {
  const focus = changes.focus ? { ...changes.focus, brettBreak: undefined } : undefined;
  const old = shot.focus && title(shot.focus.label);
  const room = !shot.room || shot.room === old || shot.room === 'Property view'
    ? focus ? title(focus.label) : 'Property view' : shot.room;
  const autoLine = !closing && room !== 'Property view' ? room : closing ? 'One last look' : 'A closer look';
  const motion = closing ? 'Ease back and settle on the last beat.'
    : focus ? 'Follow the ' + focus.label.toLowerCase() + ' on the beat, keeping the background steady.'
      : 'Glide across the frame with the music.';
  return { ...shot, ...changes, focus, room, motion, autoLine, line: shot.line === shot.autoLine ? autoLine : shot.line };
}

export function directTour(recipe: Recipe, sources: Source[], photos?: Set<string>,
  notes = new Map<string, FrameNote>(), arrange = true) {
  const order = [...sources];
  const slots = recipe.shots.flatMap((s, i) => s.source ? [] : [i]);
  const hold = slots.indexOf(8);
  // Preserve the opening and closing views. Put the strongest subject on the
  // eight-beat hold, returning to the rest of the walkthrough in pick order.
  if (arrange && hold >= 0 && order.length >= 3 && recipe.shots.length > 9) {
    const target = Math.floor(hold * order.length / slots.length);
    const candidates = order.map((s, i) => ({ i, quality: notes.get(s.id)?.quality ?? 0 }))
      .filter(c => c.i > 0 && c.i < order.length - 1).sort((a, b) => b.quality - a.quality);
    if (target > 0 && target < order.length - 1 && candidates[0]?.quality > 0)
      order.splice(target, 0, ...order.splice(candidates[0].i, 1));
  }
  // With fewer stills than cuts, use adjacent wide/detail pairs rather than
  // restarting the walkthrough from the front halfway through.
  const sequence = order.length && order.every(s => photos?.has(s.id)) && order.length < slots.length
    ? slots.map((_, i) => order[Math.floor(i * order.length / slots.length)]) : order;
  const filled = fillSamples(recipe, sequence, photos);
  const shots = filled.shots.map((shot, i) => {
    if (recipe.shots[i].source) return shot;
    const note = notes.get(shot.source.id);
    const next = directShot(shot, note, i === recipe.shots.length - 1);
    const prev = filled.shots[i - 1]?.source;
    if (shot.photo && prev && i !== recipe.shots.length - 1) {
      if (prev.id === shot.source.id) {
        next.zoom = [1.18, 1.32, 1.08][i % 3];
        next.fx = 'snap';
      } else if (shot.fx === 'cut' && i !== 8) {
        const change = (note?.light ?? 128) - (notes.get(prev.id)?.light ?? 128);
        if (next.focus && shot.sec <= 1) next.fx = 'snap';
        else if (change > 65 && shot.sec >= 1) next.fx = 'flash';
        else if (change < -55 && shot.sec >= 1) next.fx = 'wipe';
      }
    }
    return next;
  });
  const cues = [...new Set(shots.filter(s => s.source).map(s => s.room).filter(s => s && s !== 'Property view'))];
  return { ...filled, shots, brief: shots.length + ' shots · ' + (cues.join(' → ') || 'A walkthrough cut to the music') };
}
