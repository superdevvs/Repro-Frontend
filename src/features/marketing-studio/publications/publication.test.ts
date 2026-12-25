import { describe, expect, it, vi } from 'vitest';
import { shootPhotos } from '../media/mediaApi';
import { placePhotos } from './placePhotos';
import {
  addressOf,
  bindingIssues,
  carousel,
  countLeaves,
  initialDocument,
  isPublication,
  linkListing,
  moveSection,
  photo,
  planDocument,
  removedSources,
  section,
  type Section,
  type Publication,
} from './publication';
import { inspectPages, pagesFor, photoPosition, ppi, type Picture } from './layout';
import { escapeHTML, sheets, verifyListing } from './exports';
import { studio, type Listing } from '../social/studioApi';
import type { StudioPlan } from '../studioProject';

vi.mock('@/services/api', () => ({ apiClient: {} }));
const listing: Listing = {
  id: 'abc',
  coverId: 'img0',
  address: '18 Hawthorne Lane',
  city: 'Austin',
  state: 'TX',
  zip: '',
  assetCount: 8,
  assets: Array.from({ length: 8 }, (_, i) => ({
    id: 'img' + i,
    name: 'Photo ' + i,
    mime: i === 7 ? 'video/mp4' : 'image/jpeg',
  })),
};
function create(edition: Publication['edition'] = 'book') {
  return linkListing(initialDocument(edition, true, 'Agent'), listing);
}
function plan(): StudioPlan {
  return {
    title: 'Proposal',
    accent: '#112233',
    summary: 'Overview',
    shots: [],
    pages: Array.from({ length: 5 }, (_, i) => ({
      id: String(i),
      assetIndex: 0,
      title: 'Chapter ' + i,
      body: 'New copy',
      caption: 'See the space',
      notes: 'Private',
      layout: i === 2 ? 'gallery' : 'feature',
    })),
  };
}
describe('Publication structure', () => {
  it('keeps media picker address fields for export and preserves crops when confirming the same photo', async () => {
    const fresh = { ...listing, zip: '78701' };
    const picks = shootPhotos({
      ...fresh,
      shootId: 42,
      assets: fresh.assets.map((item, index) => ({ ...item, fileId: index + 1 })),
    });
    const draft = placePhotos(initialDocument('presentation'), picks.slice(0, 1));
    const selected = draft.sections[0].photos[0];
    Object.assign(selected, { zoom: 165, x: 23, y: 44, alt: 'Front porch at twilight' });
    const same = placePhotos(draft, picks.slice(0, 1), { index: 0, slot: 0 });
    expect(same).toBe(draft);
    expect(addressOf(same)).toBe('18 Hawthorne Lane, Austin, TX, 78701');
    const load = vi.spyOn(studio, 'listing').mockResolvedValueOnce(fresh);
    try {
      await expect(verifyListing(same, new AbortController().signal)).resolves.toBeUndefined();
      load.mockResolvedValueOnce({ ...fresh, zip: '78702' });
      await expect(verifyListing(same, new AbortController().signal)).rejects.toThrow('listing changed');
    } finally {
      load.mockRestore();
    }
  });

  it('refreshes the same listing without replacing approved crops, voice takes or a custom project title', () => {
    const d = create();
    d.title = 'Buyer presentation';
    d.sections[1].photos[0].zoom = 180;
    d.sections[1].photos[0].alt = 'Evening exterior';
    const clip = { id: '02b72526-d21b-4c1b-b800-dd538450d97b', name: 'Narration', mime: 'video/webm' };
    d.assets.push(clip);
    d.sections[1].clipId = clip.id;
    d.sections[1].clipMode = 'voice';
    const listingUpdate = {
      ...listing,
      address: '19 Hawthorne Lane',
      assets: [...listing.assets].reverse(),
    };
    expect(removedSources(d, listingUpdate)).toHaveLength(0);
    const next = linkListing(d, listingUpdate);
    expect(next.title).toBe(d.title);
    expect(next.listing?.address).toBe(listingUpdate.address);
    expect(next.sections).toEqual(d.sections);
    expect(isPublication(next)).toBe(true);
  });
  it('flags removed photos and clips before allowing the current edition to be exported', async () => {
    const d = create();
    d.sections[1].clipId = 'img7';
    d.sections[1].clipMode = 'sound';
    const revoked = {
      ...listing,
      assets: listing.assets.filter((a) => !['img7', 'img2'].includes(a.id)),
    };
    expect(removedSources(d, revoked)).toHaveLength(2);
    vi.spyOn(studio, 'listing').mockResolvedValueOnce(revoked);
    await expect(verifyListing(d, new AbortController().signal)).rejects.toThrow('no longer available');
    const updated = linkListing(d, revoked);
    expect(updated.sections[1].clipId).toBeUndefined();
    expect(updated.sections[2].photos).toHaveLength(0);
    expect(isPublication(updated)).toBe(true);
    vi.restoreAllMocks();
  });
  it('round trips editable fields while keeping media as private source references', () => {
    const d = create();
    d.sections[0].notes = 'Remember to ask about timing.';
    d.sections[1].photos[0].x = 24;
    const copy = JSON.parse(JSON.stringify(d));
    expect(isPublication(copy)).toBe(true);
    expect(copy.assets).toHaveLength(8);
    expect(copy.sections.every((s: Section) => s.photos[0].assetId !== 'img7')).toBe(true);
    expect(copy).toEqual(d);
    expect(addressOf(copy)).toBe('18 Hawthorne Lane, Austin, TX');
    expect(isPublication({ ...copy, trim: 'unsupported' })).toBe(false);
    expect(isPublication({ ...copy, sections: [] })).toBe(false);
  });
  it('keeps linked fields and locked content, gives priority to distinct main photos, and adds gallery details', () => {
    const d = create();
    d.sections[0].locked = true;
    const draft = planDocument(d, plan());
    expect(draft.sections[0]).toEqual(d.sections[0]);
    expect(draft.sections.map((s) => s.photos[0].assetId)).toEqual(
      d.sections.map((s) => s.photos[0].assetId),
    );
    expect(draft.sections[2].photos.map((p) => p.assetId)).toEqual(['img2', 'img5', 'img6']);
    expect(draft.listing).toEqual(d.listing);
    expect(draft.contact).toBe(d.contact);
    expect(d.sections[2].photos).toHaveLength(1);
  });
  it('rewrites only the requested section and preserves its crop and timing', () => {
    const d = create();
    d.sections[2].seconds = 13;
    d.sections[2].photos[0].zoom = 140;
    const draft = planDocument(d, plan(), 2);
    expect(draft.sections[2]).toEqual({
      ...d.sections[2],
      title: 'Chapter 0',
      body: 'New copy',
      caption: 'See the space',
      notes: 'Private',
      layout: 'feature',
    });
    expect(draft.sections.slice(3)).toEqual(d.sections.slice(3));
    expect(draft.sections.slice(0, 2)).toEqual(d.sections.slice(0, 2));
    expect(draft.title).toBe(d.title);
  });
  it('reorders in a copy with stable identities and adapts only selected sections', () => {
    const d = create();
    const reordered = moveSection(d, 4, 1);
    expect(reordered.sections[1].id).toBe(d.sections[4].id);
    expect(reordered.sections[2].id).toBe(d.sections[1].id);
    const social = carousel(reordered, [0, 1]);
    expect(social.format).toBe('carousel');
    expect(social.scenes[1].media.id).toBe('img4');
    expect(social.scenes[1].headline).toBe(d.sections[4].title);
    expect(() => carousel(d, [1])).toThrow();
  });
  it('refuses to export when the current listing has changed', async () => {
    vi.spyOn(studio, 'listing').mockResolvedValueOnce({ ...listing, address: 'New location' });
    await expect(verifyListing(create(), new AbortController().signal)).rejects.toThrow(
      'listing changed',
    );
    vi.restoreAllMocks();
  });
});
describe('Output geometry', () => {
  it('makes physical front and back pages, interior pairs, two-up handouts, and back-to-front cover wraps', () => {
    const d = create();
    const pages = pagesFor(d);
    expect(pages.map((s) => s.length)).toEqual([1, 2, 2, 2, 1]);
    expect(countLeaves(d)).toBe(8);
    expect(pages.flat().map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(sheets(d, 'interior').placements.map((p) => p.leaf.number)).toEqual([2, 3, 4, 5, 6, 7]);
    const wrap = sheets(d, 'wrap');
    expect(wrap.width).toEqual(1224);
    expect(wrap.placements.map((p) => p.leaf.number)).toEqual([8, 1]);
    const deck = create('presentation');
    expect(sheets(deck, 'handout').placements.map((p) => p.page)).toEqual([0, 0, 1, 1, 2]);
    expect(pagesFor({ ...deck, motion: false })).toEqual(pagesFor(deck));
  });
  it('validates folding increments and printer measurements', () => {
    const d = create();
    expect(bindingIssues(d)).toEqual([]);
    d.sections.push(section('More'));
    expect(bindingIssues(d)[0]).toContain('multiple of four');
    expect(() => sheets(d, 'wrap')).toThrow();
    d.binding = 'Half fold';
    d.sections = d.sections.slice(0, 3);
    expect(bindingIssues(d)).toEqual([]);
    d.binding = 'Perfect bound';
    expect(bindingIssues(d)[0]).toContain('spine');
    d.spine = 0.5;
    expect(sheets(d, 'wrap').width).toBe(1260);
  });
  it('keeps image crops inside their frames and checks effective resolution', () => {
    const frame: Picture = {
      kind: 'image',
      photo: { ...photo('id'), x: 100, y: 0 },
      slot: 0,
      x: 0,
      y: 0,
      width: 144,
      height: 144,
    };
    expect(photoPosition(frame, { width: 1200, height: 600 })).toEqual({
      x: -144,
      y: 0,
      width: 288,
      height: 144,
    });
    expect(ppi(frame, { width: 1200, height: 600 })).toBe(300);
    frame.photo!.zoom = 200;
    expect(ppi(frame, { width: 1200, height: 600 })).toBe(150);
  });
  it('flags overflow, low resolution and missing sources while excluding notes from layout', () => {
    const d = create();
    d.sections[0].notes = 'SECRET';
    d.sections[1].title = 'word'.repeat(60);
    const pages = pagesFor(d);
    expect(JSON.stringify(pages)).not.toContain('SECRET');
    const result = inspectPages(d, pages, { img0: { width: 100, height: 100 }, img2: null }, true);
    expect(result.some((v) => v.index === 0 && v.reason.includes('ppi'))).toBe(true);
    expect(result.some((v) => v.index === 1 && v.blocking)).toBe(true);
    expect(result.some((v) => v.index === 2 && v.blocking)).toBe(true);
    expect(escapeHTML('</article><script>alert(1)</script>')).not.toContain('<script>');
  });
});
