import { clamp, newId, createDesign, type SocialMedia } from '../social/editorModel';
import type { Asset, Listing } from '../social/studioApi';
import type { StudioPlan } from '../studioProject';

export type Layout = 'cover' | 'feature' | 'gallery' | 'detail' | 'closing';
export type Photo = { assetId: string; x: number; y: number; zoom: number; alt: string };
export type Section = {
  id: string;
  title: string;
  body: string;
  layout: Layout;
  caption: string;
  notes: string;
  clipId?: string;
  clipMode?: 'silent' | 'sound' | 'voice';
  seconds: number;
  reveal: number;
  push: boolean;
  photos: Photo[];
  locked: boolean;
};
export const trims = {
  Letter: [612, 792],
  A4: [595.28, 841.89],
  '6 × 9': [432, 648],
  '8 × 8': [576, 576],
} as const;
export type Publication = {
  designId?: string;
  style?: import('./collections').Treatment;
  schema: 1;
  title: string;
  edition: 'presentation' | 'book';
  brand: string;
  contact: string;
  listing: Pick<Listing, 'id' | 'address' | 'city' | 'state' | 'zip'> | null;
  assets: Asset[];
  sections: Section[];
  ink: string;
  font: 'serif' | 'sans';
  motion: boolean;
  folios: boolean;
  binding: 'Saddle stitch' | 'Perfect bound' | 'Half fold';
  trim: keyof typeof trims;
  spine: number;
};
export const photo = (assetId: string): Photo => ({ assetId, x: 50, y: 50, zoom: 100, alt: '' });
export function section(title: string, layout: Layout = 'feature', src?: Asset): Section {
  return {
    id: newId(),
    title,
    body: '',
    caption: '',
    notes: '',
    layout,
    photos: src ? [photo(src.id)] : [],
    seconds: 6,
    reveal: 0.5,
    push: true,
    locked: false,
  };
}
export function initialDocument(edition: Publication['edition'], motion = false, contact = ''): Publication {
  return {
    schema: 1,
    title: edition === 'book' ? 'Property book' : 'Buyer tour',
    edition,
    brand: 'Private tour',
    contact,
    listing: null,
    assets: [],
    sections: [
      section('A place to call home.', 'cover'),
      section('First impressions.'),
      section('Room to gather.', 'gallery'),
      section('The details.', 'detail'),
      section('Arrange a visit.', 'closing'),
    ],
    ink: '#113c36',
    font: 'serif',
    motion,
    folios: true,
    binding: 'Saddle stitch',
    trim: 'Letter',
    spine: 0,
  };
}
export function isPublication(raw: unknown): raw is Publication {
  const d = raw as Publication;
  return (
    d?.schema === 1 &&
    (d.designId === undefined || typeof d.designId === 'string') &&
    ['book', 'presentation'].includes(d.edition) &&
    Object.hasOwn(trims, d.trim) &&
    ['serif', 'sans'].includes(d.font) &&
    typeof d.ink === 'string' &&
    /^#[\da-f]{6}$/i.test(d.ink) &&
    [d.title, d.brand, d.contact].every((t) => typeof t === 'string') &&
    Array.isArray(d.assets) &&
    d.assets.every(
      (a) => typeof a?.id === 'string' && typeof a?.name === 'string' && typeof a?.mime === 'string',
    ) &&
    (!d.listing ||
      [d.listing.id, d.listing.address, d.listing.city, d.listing.state, d.listing.zip].every(
        (t) => typeof t === 'string',
      )) &&
    typeof d.motion === 'boolean' &&
    typeof d.folios === 'boolean' &&
    ['Half fold', 'Saddle stitch', 'Perfect bound'].includes(d.binding) &&
    Number.isFinite(d.spine) &&
    Array.isArray(d.sections) &&
    d.sections.length >= 2 &&
    d.sections.length <= 40 &&
    new Set(d.sections.map((s) => s?.id)).size === d.sections.length &&
    d.sections.every(
      (s) =>
        [s?.id, s?.title, s?.body, s?.notes, s?.caption].every((t) => typeof t === 'string') &&
        ['feature', 'gallery', 'cover', 'closing', 'detail'].includes(s.layout) &&
        (!s.clipId ||
          (['voice', 'silent', 'sound'].includes(s.clipMode) &&
            d.assets.some((v) => v.id === s.clipId && v.mime.startsWith('video/')))) &&
        Number.isFinite(s.seconds) &&
        s.seconds >= 2 &&
        s.seconds <= 30 &&
        Number.isFinite(s.reveal) &&
        s.reveal >= 0 &&
        s.reveal <= 1.5 &&
        Array.isArray(s.photos) &&
        s.photos.length <= 3 &&
        s.photos.every(
          (p) =>
            typeof p?.assetId === 'string' &&
            d.assets.some((v) => v.id === p.assetId && v.mime.startsWith('image/')) &&
            typeof p.alt === 'string' &&
            [p.x, p.y, p.zoom].every(Number.isFinite) &&
            p.zoom >= 100 &&
            p.zoom <= 220 &&
            p.x >= 0 &&
            p.x <= 100 &&
            p.y >= 0 &&
            p.y <= 100,
        ),
    )
  );
}
// Place the main shots first. Only newly filled sections receive surplus shots,
// so adding a batch never touches a previous crop or a locked section.
export function fillCollectionDetails(d: Publication, sections: Section[], ids: string[]): Section[] {
  if (!d.designId || !ids.length) return sections;
  const used = new Set(sections.flatMap((s) => s.photos.map((p) => p.assetId)));
  const more = [...new Set(ids)].filter((id) => !used.has(id));
  return sections.map((s, i) => {
    if (s.locked || !more.length || !s.photos.length || d.sections[i] === s) return s;
    const capacity =
      s.layout === 'gallery'
        ? 3
        : s.layout !== 'cover'
          ? 1
          : d.designId === 'day' && d.edition === 'presentation'
            ? 2
            : d.designId === 'return'
              ? 3
              : 1;
    if (s.photos.length >= capacity) return s;
    return { ...s, photos: [...s.photos, ...more.splice(0, capacity - s.photos.length).map(photo)] };
  });
}
export function linkListing(d: Publication, l: Listing): Publication {
  const { id, address, city, state, zip } = l;
  const assets = l.assets.map(({ id, mime, name }) => ({ id, mime, name }));
  const photos = assets.filter((a) => a.mime.startsWith('image/'));
  const linked = { id, address: address || '', city: city || '', state: state || '', zip: zip || '' };
  if (d.listing?.id === id) {
    const uploaded = d.assets.filter((a) => isUpload(a.id));
    const fresh = [...assets, ...uploaded.filter((a) => !assets.some((v) => a.id === v.id))];
    const allowed = new Set(fresh.map((a) => a.id));
    return {
      ...d,
      listing: linked,
      title: d.title === d.listing.address ? address || d.title : d.title,
      assets: fresh,
      sections: d.sections.map((s) => ({
        ...s,
        photos: s.photos.filter((p) => allowed.has(p.assetId)),
        ...(s.clipId && !allowed.has(s.clipId) ? { clipId: undefined, clipMode: undefined } : {}),
      })),
    };
  }
  return {
    ...d,
    listing: linked,
    assets,
    title: address || d.title,
    sections: fillCollectionDetails(
      d,
      d.sections.map((s, i) => ({
        ...s,
        clipId: undefined,
        clipMode: undefined,
        photos: photos[i] ? [photo(photos[i].id)] : [],
      })),
      photos.slice(d.sections.length).map((a) => a.id),
    ),
  };
}

// The social media library uses UUIDs for private uploads and opaque shoot
// references for listing assets. Access to either is enforced by the server.
const isUpload = (id: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
export function removedSources(d: Publication, listing: Listing) {
  const available = new Set(listing.assets.map((a) => a.id));
  const missing = (id: string) => !isUpload(id) && !available.has(id);
  return d.sections.filter(
    (s) => s.photos.some((p) => missing(p.assetId)) || (s.clipId && missing(s.clipId)),
  );
}
export const images = (d: Publication) => d.assets.filter((a) => a.mime.startsWith('image/'));
export function planDocument(d: Publication, plan: StudioPlan, selected?: number): Publication {
  if (!plan.pages?.length) throw Error('The proposal has no pages. Try a shorter brief.');
  const used = new Set<string>();
  const media = images(d);
  d.sections.forEach((s, i) => {
    if (s.locked || (selected != null && i !== selected)) s.photos.forEach((p) => used.add(p.assetId));
  });
  const pages = plan.pages.slice(0, 40);
  const mapped = (p: StudioPlan['pages'][number], old: Section | undefined) => {
    if (old?.locked) return old;
    const first = media[p.assetIndex];
    const next = first && !used.has(first.id) ? first : media.find((a) => !used.has(a.id));
    const src = old?.photos.length && selected !== undefined ? old.photos : next ? [photo(next.id)] : [];
    src.forEach((m) => used.add(m.assetId));
    return {
      ...(old || section(p.title)),
      layout: p.layout,
      title: p.title,
      body: p.body,
      caption: p.caption,
      notes: p.notes,
      photos: src,
    };
  };
  if (selected !== undefined)
    return { ...d, sections: d.sections.map((s, i) => (i === selected ? mapped(pages[0], s) : s)) };
  const sections = pages.map((p, i) => mapped(p, d.sections[i]));
  sections.push(...d.sections.slice(pages.length).filter((s) => s.locked));
  if (sections.length < 2) sections.push(section('Arrange a visit.', 'closing'));
  // Fill gallery slots only after the primary photo for every section is chosen.
  for (const section of sections) {
    if (section.locked || section.layout !== 'gallery') continue;
    for (const media of images(d)) {
      if (section.photos.length === 3) break;
      if (!used.has(media.id)) {
        used.add(media.id);
        section.photos.push(photo(media.id));
      }
    }
  }
  return { ...d, title: plan.title || d.title, sections };
}
export function moveSection(d: Publication, from: number, to: number): Publication {
  const sections = d.sections.slice();
  if (from === to || !sections[from] || !sections[to]) return d;
  sections.splice(to, 0, ...sections.splice(from, 1));
  return { ...d, sections };
}
export const addressOf = (d: Publication) =>
  d.listing
    ? [d.listing.address, d.listing.city, d.listing.state, d.listing.zip].filter(Boolean).join(', ')
    : '';
export const countLeaves = (d: Publication) => d.sections.length * 2 - 2;
export function bindingIssues(d: Publication) {
  const issues: string[] = [];
  const total = countLeaves(d);
  if (d.binding === 'Saddle stitch' && total % 4)
    issues.push('Add or remove one spread. Saddle stitch requires a multiple of four pages.');
  if (d.binding === 'Half fold' && total !== 4)
    issues.push('A single half-fold sheet needs a front, one inside spread and a back.');
  if (d.binding === 'Perfect bound') {
    if (!(d.spine > 0 && d.spine <= 3))
      issues.push('Enter a spine width from the printer for the selected stock and page count.');
    if (total <= 2) issues.push('Add inside pages for the bound book.');
  }
  return issues;
}
export function carousel(d: Publication, indices: number[]) {
  const source = indices.map((i) => d.sections[i]);
  if (source.length < 2 || source.length > 10 || source.some((s) => !s?.photos[0]))
    throw Error('Choose 2–10 sections with a main photo.');
  const assets: SocialMedia[] = source.map((s) => ({
    id: s.photos[0].assetId,
    kind: 'image',
    name: d.assets.find((a) => a.id === s.photos[0].assetId)?.name || 'Photo',
    url: '',
  }));
  const design = createDesign('carousel', assets);
  design.scenes = design.scenes.map((scene, i) => ({
    ...scene,
    headline: source[i].title,
    subtitle: source[i].body,
    eyebrow: d.brand,
    caption: source[i].caption,
    alt: source[i].photos[0].alt,
    x: clamp(source[i].photos[0].x / 100, 0, 1),
    y: clamp(source[i].photos[0].y / 100, 0, 1),
    font: d.font,
  }));
  return design;
}
