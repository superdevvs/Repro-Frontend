import { describe, expect, it } from 'vitest';
import { buildPublicTourEndpoint, normalizePublicTourData, publicGalleryPhotos } from './publicTourData';

describe('public tour photo order', () => {
  const first = 'https://media.test/z.jpg';
  const second = 'https://media.test/a.jpg';
  const cover = 'https://media.test/cover.jpg';
  const archived = 'https://media.test/extra.jpg';

  it('keeps the saved sequence without a hero and honours a hero-only tour', () => {
    expect(publicGalleryPhotos({ photos: [first, second] })).toEqual([first, second]);
    expect(publicGalleryPhotos({ hero_photos: [cover] })).toEqual([cover]);
  });

  it('pins only the selected cover and retains historical cover-only images once', () => {
    const payload = { photos: [first, second, cover], hero_photos: [cover, second, archived] };
    expect(publicGalleryPhotos(payload)).toEqual([cover, first, second, archived]);
    expect(publicGalleryPhotos({ ...payload, locked: true })).toEqual([]);
  });
});

describe('public tour endpoint selection', () => {
  it.each([
    ['branded', 'branded'], ['mls', 'mls'], ['generic-mls', 'g-mls'],
  ] as const)('uses the %s public endpoint', (variant, endpoint) => {
    expect(buildPublicTourEndpoint('?shootId=123&style=homeify', variant)).toMatch(new RegExp(`/123/${endpoint}$`));
  });

  it('retains address lookup precedence, encodes values, and excludes layout parameters', () => {
    const endpoint = buildPublicTourEndpoint('?shootId=1&address=1+Oak+%26+Pine&city=New+York&state=NY&zip=10001&style=homeify', 'mls');
    expect(endpoint).toMatch(/\/mls\?address=1\+Oak\+%26\+Pine&city=New\+York&state=NY&zip=10001$/);
    expect(endpoint).not.toContain('/1/');
  });

  it('needs a complete lookup and encodes an ID as one path segment', () => {
    expect(buildPublicTourEndpoint('?address=1+Oak&city=New+York', 'branded')).toBeNull();
    expect(buildPublicTourEndpoint('?shootId=123%2Fmls', 'branded')).toMatch(/\/123%2Fmls\/branded$/);
  });
});

describe('normalizePublicTourData', () => {
  it('retains a Zillow-only branded walkthrough even when listing videos are restricted', () => {
    const url = 'https://www.zillow.com/view-imx/example?wl=true';
    const payload = { video_access_restricted: true, tour_links: { zillow_3d: url } };
    const branded = normalizePublicTourData(payload, 'branded');
    expect(branded.zillowUrl).toBe(url);
    expect(branded.empty).toBe(false);
    expect(normalizePublicTourData({ ...payload, locked: true }, 'branded').zillowUrl).toBe('');
    for (const variant of ['mls', 'generic-mls'] as const) {
      expect(normalizePublicTourData(payload, variant).zillowUrl).toBe('');
      expect(normalizePublicTourData(payload, variant).empty).toBe(true);
    }
  });

  it('keeps only visible rendition metadata and falls back for older payloads', () => {
    const result = normalizePublicTourData({ photos: ['/web.jpg'], photo_renditions: [
      { url: '/web.jpg', thumbnail_url: '/thumb.jpg', grid_url: '/grid.jpg', web_url: '/web.jpg' },
      { url: '/hidden.jpg', thumbnail_url: '/hidden-thumb.jpg' },
    ] }, 'branded');
    expect(result.photoRenditions).toEqual({ 'http://localhost:3000/web.jpg': { thumbnail: 'http://localhost:3000/thumb.jpg', grid: 'http://localhost:3000/grid.jpg', web: 'http://localhost:3000/web.jpg' } });
    expect(normalizePublicTourData({ locked: true, photos: ['/web.jpg'], photo_renditions: [{ url: '/web.jpg', grid_url: '/grid.jpg' }] }, 'branded').photoRenditions).toEqual({});
    expect(normalizePublicTourData({ photos: ['/web.jpg'] }, 'mls').photoRenditions).toEqual({});
  });

  it('exposes the approved AI disclosure only on the corresponding published image', () => {
    const result = normalizePublicTourData({ photos: ['/dining.jpg', '/raw.jpg'], photo_renditions: [
      { url: '/dining.jpg', disclosure: 'Virtually staged' },
      { url: '/raw.jpg', disclosure: 'private draft' },
      { url: '/unpublished.jpg', disclosure: 'AI edited' },
    ] }, 'branded');
    expect(result.photoRenditions['http://localhost:3000/dining.jpg'].disclosure).toBe('Virtually staged');
    expect(result.photoRenditions['http://localhost:3000/raw.jpg'].disclosure).toBeUndefined();
    expect(result.photoRenditions['http://localhost:3000/unpublished.jpg']).toBeUndefined();
  });

  it.each(['branded', 'mls', 'generic-mls'] as const)('prefers the published %s video over uploaded copies while retaining distinct explicit embeds', (variant) => {
    const video = 'https://vimeo.com/1234761777?share=copy';
    const result = normalizePublicTourData({ video_link: video, videos: ['https://media.test/4421-Bradley-Lane.mp4'], tour_links: { embeds: [
      { id: 'same', branded: 'https://player.vimeo.com/video/1234761777', mls: 'https://player.vimeo.com/video/1234761777' },
      { id: 'other', branded: 'https://youtu.be/AbCdEfGhijk', mls: 'https://youtu.be/abcdefghijk' },
    ] } }, variant);
    expect(result.videoLink).toBe(video);
    expect(result.videos).toEqual([]);
    expect(result.embeds.map((embed) => embed.id)).toEqual(['other']);
    expect(result.embeds[0].value).toBe(variant === 'branded' ? 'https://youtu.be/AbCdEfGhijk' : 'https://youtu.be/abcdefghijk');
  });

  it('retains separate historical videos in delivery order and removes canonical provider duplicates', () => {
    const result = normalizePublicTourData({ historical_import: true, video_link: 'https://vimeo.com/123456789', videos: [
      'https://player.vimeo.com/video/123456789', 'https://media.test/additional.mp4', 'https://media.test/additional.mp4?autoplay=1', 'https://media.test/another.mp4',
    ] }, 'branded');
    expect(result.videos).toEqual(['https://media.test/additional.mp4', 'https://media.test/another.mp4']);
  });

  it('preserves real media order and complete floorplan preview metadata', () => {
    const floorplan = { url: 'https://media.test/floor.pdf', preview_images: ['https://media.test/floor.jpg'], label: 'First floor', floor_id: 5, units: 'imperial' };
    const result = normalizePublicTourData({
      shoot: { id: 27, address: '123 Oak Street' },
      photos: ['https://media.test/a.jpg', 'https://media.test/b.jpg', 'https://media.test/a.jpg'],
      hero_photos: ['https://media.test/b.jpg'], videos: ['https://media.test/video.mp4'], floorplans: [floorplan],
      tour_links: { tour_style: 'homeify' },
    }, 'branded');
    expect(result.photos).toEqual(['https://media.test/b.jpg', 'https://media.test/a.jpg']);
    expect(result.videos).toEqual(['https://media.test/video.mp4']);
    expect(result.floorplans).toEqual([floorplan]);
    expect(result.tourStyle).toBe('homeify');
    expect(result.analytics).toEqual({ shootId: 27, tourType: 'branded' });
    expect(result.empty).toBe(false);
  });

  it('derives half baths, formatted area, and garage totals without losing studio zero values', () => {
    const payload = { show_garage: true, property_details: {
      bedrooms: 0, building: [{ bedrooms: 3, fullBaths: 2, halfBaths: 1 }],
      areas: [{ type: 'Living area', areaSquareFeet: '2,500' }],
      garages: [{ carCount: 2 }, { carCount: 1 }],
      lotSize: 8000, mlsId: 'MLS123', yearBuilt: 2020,
    } };
    const result = normalizePublicTourData(payload, 'branded');
    expect(result.stats).toEqual({ beds: 0, baths: 2.5, sqft: 2500, garageCars: 3 });
    expect(result.propertyDetails).toMatchObject({ lot_size: 8000, mls_id: 'MLS123', year_built: 2020 });
    expect(normalizePublicTourData({ ...payload, show_garage: false }, 'branded').stats.garageCars).toBeNull();
    expect(normalizePublicTourData({ ...payload, show_garage: 'false' }, 'branded').showGarage).toBe(false);
  });

  it.each(['mls', 'generic-mls'] as const)('strips contact and branded fallbacks for %s even if a response includes them', (variant) => {
    const result = normalizePublicTourData({
      shoot: { id: 18, address: '123 Oak', client_name: 'Private agent', client_email: 'private@example.test' },
      branding: { logo: 'https://brand.test/logo.svg' },
      tour_links: {
        realtor_info: 'Private realtor text', video_branded: 'https://brand.test/video', video_link: 'https://brand.test/legacy-video',
        matterport: 'https://brand.test/matterport', iguide_branded: 'https://brand.test/iguide',
        embeds: [{ id: 'private', branded: 'https://brand.test/embed' }, { id: 'public', mls: 'https://public.test/embed', branded: 'https://brand.test/embed' }],
      },
    }, variant);
    expect(result.shoot).not.toHaveProperty('client_name');
    expect(result.shoot).not.toHaveProperty('client_email');
    expect(result.branding).toBeNull();
    expect(result.tourSettings.realtor_info).toBe('');
    expect(result.videoLink).toBe('');
    expect(result.matterportUrl).toBe('');
    expect(result.iguide.inlineUrl).toBe('');
    expect(result.embeds).toEqual([{ id: 'public', title: 'Tour 2', branded: '', mls: 'https://public.test/embed', value: 'https://public.test/embed' }]);
    expect(result.analytics.tourType).toBe(variant === 'mls' ? 'mls' : 'generic_mls');
  });

  it('uses canonical signed iGUIDE sources and the featured unbranded embed', () => {
    const result = normalizePublicTourData({
      iguide_viewer: { inline_url: 'https://viewer.test/inline?signature=abc', open_url: 'https://viewer.test/open?signature=xyz', source: 'published_offline_package', expires_at: '2026-09-11' },
      tour_links: { featured_embed_id: 'second', embeds: [{ id: 'first', mls: 'https://tour.test/a' }, { id: 'second', mls_embed: 'https://tour.test/b' }] },
    }, 'mls');
    expect(result.iguide.inlineUrl).toBe('https://viewer.test/inline?signature=abc');
    expect(result.iguide.openUrl).toBe('https://viewer.test/open?signature=xyz');
    expect(result.embeds.map((embed) => embed.id)).toEqual(['second', 'first']);
  });

  it.each(['branded', 'mls', 'generic-mls'] as const)('honors an explicitly unavailable canonical source for %s', (variant) => {
    for (const unavailable of [null, '', '   ', 'javascript:alert(1)']) {
      const result = normalizePublicTourData({
        video_link: unavailable, matterport_url: unavailable,
        tour_links: {
          video_branded: 'https://brand.test/video', video_mls: 'https://mls.test/video', video_generic: 'https://generic.test/video',
          matterport_branded: 'https://brand.test/tour', matterport_mls: 'https://brand.test/tour',
        },
      }, variant);
      expect(result.videoLink).toBe('');
      expect(result.matterportUrl).toBe('');
    }
  });

  it('does not restore an MLS video into an unpublished generic MLS video slot', () => {
    // Mirrors public shoot 30: MLS has a video, but the generic response has no video.
    const tour_links = { video_mls: 'https://vimeo.com/1193958606', video_generic: null };
    expect(normalizePublicTourData({ video_link: null, tour_links }, 'generic-mls').videoLink).toBe('');
    expect(normalizePublicTourData({ tour_links }, 'generic-mls').videoLink).toBe('');
    expect(normalizePublicTourData({ tour_links }, 'mls').videoLink).toBe('https://vimeo.com/1193958606');
  });

  it.each([
    ['branded', 'video_branded', 'matterport_branded'],
    ['mls', 'video_mls', 'matterport_mls'],
    ['generic-mls', 'video_generic', 'matterport_mls'],
  ] as const)('uses only audience-specific legacy sources when canonical fields are absent for %s', (variant, videoKey, tourKey) => {
    const tour_links = { [videoKey]: 'https://legacy.test/video', [tourKey]: 'https://legacy.test/tour' };
    const legacy = normalizePublicTourData({ tour_links }, variant);
    expect(legacy.videoLink).toBe('https://legacy.test/video');
    expect(legacy.matterportUrl).toBe('https://legacy.test/tour');
    const canonical = normalizePublicTourData({ video_link: 'https://canonical.test/video', matterport_url: 'https://canonical.test/tour', tour_links }, variant);
    expect(canonical.videoLink).toBe('https://canonical.test/video');
    expect(canonical.matterportUrl).toBe('https://canonical.test/tour');
  });

  it('does not infer a published variant from an unscoped legacy video link', () => {
    for (const variant of ['branded', 'mls', 'generic-mls'] as const) {
      expect(normalizePublicTourData({ tour_links: { video_link: 'https://legacy.test/unpublished-video' } }, variant).videoLink).toBe('');
    }
  });

  it('hides restricted videos and keeps locked media inaccessible', () => {
    const payload = { shoot: { id: 4 }, photos: ['https://media.test/photo.jpg'], videos: ['https://media.test/video.mp4'],
      video_link: 'https://media.test/video', matterport_url: 'https://media.test/tour', floorplans: [{ url: 'https://media.test/plan.pdf' }],
      tour_links: { embeds: [{ url: 'https://media.test/embed' }] } };
    const restricted = normalizePublicTourData({ ...payload, video_access_restricted: true }, 'branded');
    expect(restricted.videos).toEqual([]);
    expect(restricted.videoLink).toBe('');
    expect(restricted.embeds).toEqual([]);
    const locked = normalizePublicTourData({ ...payload, locked: true, message: 'Awaiting payment' }, 'branded');
    expect(locked).toMatchObject({ locked: true, lockedMessage: 'Awaiting payment', photos: [], videos: [], videoLink: '', matterportUrl: '', floorplans: [], empty: false });
  });

  it('handles missing data, unsafe URLs, and fallback floorplans', () => {
    expect(normalizePublicTourData(undefined, 'branded').empty).toBe(true);
    const result = normalizePublicTourData({ photos: [null, 123, 'javascript:alert(1)'], floorplans: [], iguide_floorplans: [{ url: 'https://media.test/floor.pdf', preview_url: 'https://media.test/floor.jpg' }] }, 'branded');
    expect(result.photos).toEqual([]);
    expect(result.floorplans).toHaveLength(1);
  });

  it('keeps office phone on branded tours only when the payload includes it', () => {
    const shown = normalizePublicTourData({
      shoot: { id: 4, address: '1 Main', office_phone: '202-555-0144', client_phone: '202-555-0100' },
    }, 'branded');
    expect(shown.shoot?.office_phone).toBe('202-555-0144');
    expect(shown.shoot?.client_phone).toBe('202-555-0100');

    const hidden = normalizePublicTourData({
      shoot: { id: 4, address: '1 Main', office_phone: '202-555-0144', show_office_phone_on_tour: false },
    }, 'branded');
    expect(hidden.shoot?.office_phone).toBe('');

    const mls = normalizePublicTourData({
      shoot: { id: 4, address: '1 Main', office_phone: '202-555-0144', client_phone: '202-555-0100' },
    }, 'mls');
    expect(mls.shoot?.office_phone).toBeUndefined();
    expect(mls.shoot?.client_phone).toBeUndefined();
  });
});

it.each([
  ['branded', 'branded'], ['mls', 'mls'], ['generic-mls', 'g-mls'],
] as const)('accepts only the %s tour’s own 3D Plan route', (variant, audience) => {
  const url = `/api/public/shoots/42/${audience}/3d-plan/rev-a`;
  const payload = { shoot: { id: 42, address: '123 Oak Street' }, plan_3d: { url, revision: 'rev-a' } };
  expect(normalizePublicTourData(payload, variant).plan3d).toEqual({ url, revision: 'rev-a', address: '123 Oak Street' });
  expect(normalizePublicTourData({ ...payload, locked: true }, variant).plan3d).toBeUndefined();
  for (const invalid of [`https://example.test${url}`, url.replace('/42/', '/43/'), url.replace('rev-a', 'rev-b')]) {
    expect(normalizePublicTourData({ ...payload, plan_3d: { ...payload.plan_3d, url: invalid } }, variant).plan3d).toBeUndefined();
  }
});
