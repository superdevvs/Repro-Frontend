import { paintPhoto } from './photoEffects';
import { textAnchorX } from './typography';
import { createScene, type SocialDesign } from '../social/editorModel';
import { studio } from '../social/studioApi';
import { face, pagesFor, photoPosition, type Leaf, type Picture } from './layout';
import { addressOf, bindingIssues, removedSources, type Publication } from './publication';
import { openOriginal } from './photos';

export type OutputKind = 'pdf' | 'handout' | 'pptx' | 'mp4' | 'srt' | 'reader' | 'interior' | 'wrap';
export const extension = (kind: OutputKind) =>
  kind === 'reader' ? 'html' : kind === 'handout' || kind === 'interior' || kind === 'wrap' ? 'pdf' : kind;
export type Job = { d: Publication; signal: AbortSignal; progress: (n: number) => void };

export async function verifyListing(d: Publication, signal: AbortSignal) {
  if (!d.listing) return;
  const fresh = await studio.listing(d.listing.id);
  signal.throwIfAborted();
  if (addressOf({ ...d, listing: fresh }) !== addressOf(d))
    throw Error('This listing changed. Review the new address in Linked facts before exporting.');
  if (removedSources(d, fresh).length)
    throw Error('Some photos or clips are no longer available. Check for updates in Linked facts.');
}
async function jpeg(l: Picture, dpi: number, signal: AbortSignal) {
  const source = await openOriginal(l.photo!.assetId, signal);
  try {
    const crop = photoPosition(l, source);
    const c = document.createElement('canvas');
    const scale = Math.min(dpi / 72, source.width / crop.width, source.height / crop.height);
    c.width = Math.max(1, Math.round(l.width * scale));
    c.height = Math.max(1, Math.round(l.height * scale));
    const ctx = c.getContext('2d');
    if (!ctx) throw Error('Photo export unavailable.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(c.width / l.width, c.height / l.height);
    ctx.translate(-l.x, -l.y);
    paintPhoto(ctx, l, () => ctx.drawImage(source, crop.x, crop.y, crop.width, crop.height));
    const data = c.toDataURL('image/jpeg', 0.94);
    if (!data.startsWith('data:image/jpeg;')) throw Error('The photo could not be exported.');
    return data;
  } finally {
    source.close();
  }
}
async function encodedFont(file: string, signal: AbortSignal) {
  const response = await fetch('/fonts/homeify/' + file + '.ttf', { signal });
  if (!response.ok) throw Error('The document fonts did not load. Try again.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (let n = 0; n < bytes.length; n += 8192) binary += String.fromCharCode(...bytes.subarray(n, n + 8192));
  return btoa(binary);
}
type Placed = { leaf: Leaf; offsetX: number; offsetY: number; scale: number; page: number };
export function sheets(d: Publication, kind: OutputKind) {
  const leaves = pagesFor(d).flat();
  let { width, height } = leaves[0];
  let placements: Placed[] = leaves.map((leaf, page) => ({
    leaf,
    page,
    offsetX: 0,
    offsetY: 0,
    scale: 1,
  }));
  let spine = 0;
  if (kind === 'handout') {
    width = 612;
    height = 792;
    const scale = 540 / leaves[0].width;
    placements = placements.map(({ leaf }, i) => ({
      leaf,
      scale,
      offsetX: 36,
      offsetY: 56 + (i % 2) * 374,
      page: Math.floor(i / 2),
    }));
  }
  if (kind === 'interior') {
    placements = placements.slice(1, -1).map((p, page) => ({ ...p, page }));
    if (!placements.length) throw Error('Add at least one interior spread.');
  }
  if (kind === 'wrap') {
    const issues = bindingIssues(d);
    if (issues.length) throw Error(issues[0]);
    spine = d.binding === 'Perfect bound' ? d.spine * 72 : 0;
    placements = [
      { ...placements[placements.length - 1], page: 0 },
      { ...placements[0], offsetX: width + spine },
    ];
    width = width * 2 + spine;
  }
  return { width, height, placements, spine };
}

async function pdf(job: Job, kind: OutputKind) {
  const { d, signal, progress } = job;
  const [{ jsPDF }, serif, sans, semi] = await Promise.all([
    import('jspdf'),
    encodedFont('marcellus', signal),
    encodedFont('jost-regular', signal),
    d.designId ? encodedFont('jost-semibold', signal) : null,
  ]);
  const { width, height, placements, spine } = sheets(d, kind);
  const doc = new jsPDF({
    orientation: width > height ? 'landscape' : 'portrait',
    unit: 'pt',
    format: [width, height],
    compress: true,
  });
  for (const [face, bytes] of [
    ['PubSerif', serif],
    ['PubSans', sans],
    ['PubSemi', semi],
  ]) {
    if (!face || !bytes) continue;
    doc.addFileToVFS(face + '.ttf', bytes);
    doc.addFont(face + '.ttf', face, 'normal');
  }
  doc.setProperties({ title: d.title });
  if (spine) doc.setFillColor(d.ink).rect((width - spine) / 2, 0, spine, height, 'F');
  let page = 0,
    last = -1;
  for (const [i, { leaf, scale, offsetX, offsetY, page: n }] of placements.entries()) {
    signal.throwIfAborted();
    if (n > page) {
      doc.addPage();
      page = n;
    }
    if (leaf.index !== last) {
      doc.outline.add(null, d.sections[leaf.index].title, { pageNumber: page + 1 });
      last = leaf.index;
    }
    for (const l of leaf.layers) {
      const x = l.x * scale + offsetX,
        y = l.y * scale + offsetY,
        w = l.width * scale,
        h = l.height * scale;
      if (l.kind === 'box') doc.setFillColor(l.color).rect(x, y, w, h, 'F');
      else if (l.kind === 'text') {
        doc.setFont(l.serif ? 'PubSerif' : l.bold ? 'PubSemi' : 'PubSans', 'normal');
        doc.setTextColor(l.color);
        doc.setFontSize(l.size * scale);
        const charSpace = (l.tracking || 0) * scale;
        const extra = Math.max(0, Array.from(l.value).length - 1) * charSpace;
        const length = doc.getTextWidth(l.value);
        if (length + extra > w && length) doc.setFontSize((l.size * scale * (w - extra)) / length);
        const slack = w - doc.getTextWidth(l.value) - extra;
        const dx = l.align === 'center' ? slack / 2 : l.align === 'right' ? slack : 0;
        doc.text(l.value, x + dx, y + l.size * 0.9 * scale, { charSpace });
      } else if (l.photo)
        doc.addImage(await jpeg(l, d.edition === 'book' ? 300 : 150, signal), 'JPEG', x, y, w, h);
    }
    progress((i + 1) / placements.length);
  }
  return doc.output('blob');
}

async function powerPoint({ d, signal, progress }: Job) {
  const { default: Pptx } = await import('pptxgenjs');
  const ppt = new Pptx();
  ppt.layout = 'LAYOUT_WIDE';
  ppt.title = d.title;
  ppt.author = d.brand;
  const leaves = pagesFor(d).flat();
  for (const [index, leaf] of leaves.entries()) {
    signal.throwIfAborted();
    const slide = ppt.addSlide();
    for (const l of leaf.layers) {
      const bounds = { x: l.x / 72, y: l.y / 72, w: l.width / 72, h: l.height / 72 };
      if (l.kind === 'box')
        slide.addShape(ppt.ShapeType.rect, {
          ...bounds,
          fill: { color: l.color.slice(1) },
          line: { transparency: 100 },
        });
      if (l.kind === 'image' && l.photo)
        slide.addImage({ ...bounds, data: await jpeg(l, 160, signal), altText: l.photo.alt });
      if (l.kind === 'text')
        slide.addText(l.value, {
          ...bounds,
          fontFace: l.serif ? 'Georgia' : 'Arial',
          fontSize: l.size * 0.94,
          italic: l.italic,
          bold: l.bold,
          align: l.align,
          charSpacing: l.tracking,
          margin: 0,
          wrap: false,
          fit: 'shrink',
          color: l.color.slice(1),
          valign: 'middle',
          objectName: l.field,
        });
    }
    progress((index + 1) / leaves.length);
  }
  const bytes = (await ppt.write({ outputType: 'arraybuffer', compression: true })) as ArrayBuffer;
  return new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}

function timeline(d: Publication, urls: Map<string, string>): SocialDesign {
  const scenes = d.sections.map((s) => {
    const url = s.clipId && urls.get(s.clipId);
    const media = url ? { kind: 'video' as const, name: 'Clip', id: s.clipId, url } : undefined;
    return { ...createScene(media), duration: s.seconds, caption: s.caption };
  });
  return {
    scenes,
    format: 'custom',
    width: 1920,
    height: 1080,
    template: 'blank',
    cover: 0,
    muteClips: false,
  };
}
async function movie({ d, signal, progress }: Job) {
  const [{ encodeReel }, { SceneSources }, { mixAudio }] = await Promise.all([
    import('../social/reelEncode'),
    import('../social/renderScene'),
    import('../social/reelAudio'),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = 1920;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Video export unavailable.');
  const slides = pagesFor(d).flat();
  const duration = d.sections.reduce((sum, s) => sum + s.seconds, 0);
  const bitmaps = new Map<string, ImageBitmap>();
  if (duration > 180) throw Error('Reduce the video to three minutes or less for in-browser export.');
  const urls = new Map<string, string>();
  const clips = new SceneSources();
  let loaded = -1;
  function release() {
    bitmaps.forEach((v) => v.close());
    bitmaps.clear();
  }
  try {
    if (d.motion)
      for (const { clipId } of d.sections) {
        if (clipId && !urls.has(clipId)) {
          const file = await studio.asset(clipId, signal);
          if (!file.type.startsWith('video/')) throw Error('Replace an unavailable clip.');
          urls.set(clipId, URL.createObjectURL(file));
        }
      }
    const track = timeline(d, urls);
    const audible = {
      ...track,
      scenes: track.scenes.map((v, i) =>
        d.sections[i].clipMode === 'silent' ? { ...v, media: undefined } : v,
      ),
    };
    const audio = await mixAudio(audible, signal);
    return await encodeReel({
      canvas,
      duration,
      signal,
      audio,
      onProgress: progress,
      frame: async (time) => {
        signal.throwIfAborted();
        let n = 0;
        while (n < slides.length - 1 && time >= d.sections[n].seconds) {
          time -= d.sections[n++].seconds;
        }
        const s = d.sections[n];
        if (n !== loaded) {
          release();
          loaded = -1;
          for (const p of s.photos) {
            if (!bitmaps.has(p.assetId)) bitmaps.set(p.assetId, await openOriginal(p.assetId, signal));
          }
          loaded = n;
        }
        ctx.setTransform(2, 0, 0, 2, 0, 0);
        for (const l of slides[n].layers) {
          if (l.kind === 'box') {
            ctx.fillStyle = l.color;
            ctx.fillRect(l.x, l.y, l.width, l.height);
          }
          if (l.kind === 'image' && l.photo) {
            const clip =
              l.slot === 0 && s.clipMode !== 'voice' ? await clips.get(track.scenes[n], time, signal) : null;
            const source = clip instanceof HTMLVideoElement ? clip : bitmaps.get(l.photo.assetId)!;
            const dimensions =
              source instanceof HTMLVideoElement
                ? { width: source.videoWidth, height: source.videoHeight }
                : source;
            const crop = photoPosition(
              l,
              dimensions,
              !clip && d.motion && s.push ? 1 + (time / s.seconds) * 0.06 : 1,
            );
            paintPhoto(ctx, l, () => ctx.drawImage(source, crop.x, crop.y, crop.width, crop.height));
          }
          if (l.kind === 'text') {
            ctx.save();
            ctx.globalAlpha = d.motion && s.reveal ? Math.min(1, time / s.reveal) : 1;
            ctx.font = (l.italic ? 'italic ' : '') + l.size + 'px ' + face(l);
            ctx.fillStyle = l.color;
            ctx.textAlign = l.align || 'left';
            ctx.letterSpacing = (l.tracking || 0) + 'px';
            ctx.fillText(l.value, textAnchorX(l), l.y + l.size * 0.9, l.width);
            ctx.restore();
          }
        }
      },
    });
  } finally {
    release();
    clips.close();
    urls.forEach((url) => URL.revokeObjectURL(url));
  }
}

export const escapeHTML = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
async function reader({ d, signal, progress }: Job) {
  const spreads = pagesFor(d);
  const chapters = [];
  for (const [n, leaves] of spreads.entries()) {
    const s = d.sections[n];
    // A right-hand feature can follow its detail photos in print reading order.
    // Preserve the assigned lead photo in the reflowed digital edition.
    const photos: string[] = [];
    for (const layer of leaves.flatMap((l) => l.layers)) {
      if (layer.kind === 'image' && layer.photo) {
        const src = await jpeg(layer, 128, signal);
        photos[layer.slot] =
          '<img src="' + src + '" alt="' + escapeHTML(layer.photo.alt) + '" loading="lazy">';
      }
    }
    const detail = photos.slice(1).join('');
    chapters.push(
      '<article id="section-' +
        n +
        '">' +
        (photos[0] || '') +
        '<div><small>' +
        escapeHTML(d.brand) +
        '</small><h2>' +
        escapeHTML(s.title) +
        '</h2><p>' +
        escapeHTML(s.body || (!n ? addressOf(d) : '')) +
        '</p><aside>' +
        detail +
        '</aside><p>' +
        escapeHTML(s.caption) +
        '</p><small>' +
        escapeHTML(d.contact) +
        '</small></div></article>',
    );
    progress((n + 1) / spreads.length);
  }
  // Local-only edition. No remote URLs, project state, hidden notes or executable content.
  const nav = d.sections
    .map((s, i) => '<a href="#section-' + i + '">' + escapeHTML(s.title) + '</a>')
    .join('');
  return new Blob(
    [
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><title>' +
        escapeHTML(d.title) +
        '</title><style>body{margin:0;background:#e3e7ec;color:' +
        d.ink +
        ';font:18px/1.5 system-ui}h1,h2{font:clamp(2rem,5vw,4rem)/1.04 Georgia;margin:.5em 0}header,article{max-width:1100px;margin:2rem auto;break-inside:avoid}header{padding:0 5%}a{display:inline-block;color:inherit;margin:.4em 1em .4em 0}article{display:flex;background:#faf6ec}article:first-of-type,article:last-of-type{background:' +
        d.ink +
        ';color:#fff}article>img{width:50%;object-fit:cover}div{padding:5%;min-width:0;flex:1;overflow-wrap:anywhere}p{white-space:pre-line}aside{display:flex;gap:4%}aside img{width:48%}small{text-transform:uppercase;letter-spacing:.1em}@media(max-width:700px){article{display:block}article>img{width:100%}}</style><header><h1>' +
        escapeHTML(d.title) +
        '</h1><nav>' +
        nav +
        '</nav></header><main>' +
        chapters.join('') +
        '</main></html>',
    ],
    { type: 'text/html;charset=UTF-8' },
  );
}
export async function publish(job: Job, kind: OutputKind) {
  await verifyListing(job.d, job.signal);
  job.signal.throwIfAborted();
  if (kind === 'srt') {
    const { captions } = await import('../social/render');
    return new Blob([captions(timeline(job.d, new Map()))], { type: 'application/x-subrip' });
  }
  if (kind === 'reader') return reader(job);
  if (kind === 'mp4') return movie(job);
  if (kind === 'pptx') return powerPoint(job);
  return pdf(job, kind);
}
