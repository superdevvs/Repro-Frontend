import type { Layer } from '../layers';
import {
  createScene,
  resizeDesign,
  verticalSafeArea,
  type SocialDesign,
  type SocialScene,
  type SocialMedia,
} from './editorModel';
import catalog from './templates.json';

export const socialFormats = ['post', 'carousel', 'story', 'vertical-videos'] as const;
export type GalleryFormat = (typeof socialFormats)[number];
export type ArtworkFormat = Exclude<GalleryFormat, 'vertical-videos'>;
export type SocialIdea = {
  id: string;
  format: ArtworkFormat;
  group: string;
  title: string;
  description: string;
  pages: Array<{ asset: string; asset2?: string; kicker: string; headline: string; detail: string }>;
};

export const ideas = catalog as SocialIdea[];
export const postSizes = [
  { width: 1080, height: 1080, title: 'Square' },
  { width: 1360, height: 1080, title: 'Landscape' },
  { width: 1080, height: 1350, title: 'Portrait' },
  { width: 1080, height: 1920, title: 'Vertical' },
  { width: 1920, height: 1080, title: 'Widescreen' },
];
const artwork: Record<string, string> = {
  aerial: new URL('./artwork/aerial.jpg', import.meta.url).href,
  bakery: new URL('./artwork/bakery.jpg', import.meta.url).href,
  bath: new URL('./artwork/bath.jpg', import.meta.url).href,
  bedroom: new URL('./artwork/bedroom.jpg', import.meta.url).href,
  bookshop: new URL('./artwork/bookshop.jpg', import.meta.url).href,
  cafe: new URL('./artwork/cafe.jpg', import.meta.url).href,
  cottage: new URL('./artwork/cottage.jpg', import.meta.url).href,
  courtyard: new URL('./artwork/courtyard.jpg', import.meta.url).href,
  day: new URL('./artwork/day.jpg', import.meta.url).href,
  dining: new URL('./artwork/dining.jpg', import.meta.url).href,
  dusk: new URL('./artwork/dusk.jpg', import.meta.url).href,
  facade: new URL('./artwork/facade.jpg', import.meta.url).href,
  farmhouse: new URL('./artwork/farmhouse.jpg', import.meta.url).href,
  flowers: new URL('./artwork/flowers.jpg', import.meta.url).href,
  foyer: new URL('./artwork/foyer.jpg', import.meta.url).href,
  garden: new URL('./artwork/garden.jpg', import.meta.url).href,
  guestBed: new URL('./artwork/guestBed.jpg', import.meta.url).href,
  keys: new URL('./artwork/keys.jpg', import.meta.url).href,
  kitchen: new URL('./artwork/kitchen.jpg', import.meta.url).href,
  living: new URL('./artwork/living.jpg', import.meta.url).href,
  lounge: new URL('./artwork/lounge.jpg', import.meta.url).href,
  manor: new URL('./artwork/manor.jpg', import.meta.url).href,
  market: new URL('./artwork/market.jpg', import.meta.url).href,
  modern: new URL('./artwork/modern.jpg', import.meta.url).href,
  ocean: new URL('./artwork/ocean.jpg', import.meta.url).href,
  office: new URL('./artwork/office.jpg', import.meta.url).href,
  park: new URL('./artwork/park.jpg', import.meta.url).href,
  patio: new URL('./artwork/patio.jpg', import.meta.url).href,
  pool: new URL('./artwork/pool.jpg', import.meta.url).href,
  porch: new URL('./artwork/porch.jpg', import.meta.url).href,
  rear: new URL('./artwork/rear.jpg', import.meta.url).href,
  river: new URL('./artwork/river.jpg', import.meta.url).href,
  sink: new URL('./artwork/sink.jpg', import.meta.url).href,
  sofa: new URL('./artwork/sofa.jpg', import.meta.url).href,
  stairs: new URL('./artwork/stairs.jpg', import.meta.url).href,
  study: new URL('./artwork/study.jpg', import.meta.url).href,
  table: new URL('./artwork/table.jpg', import.meta.url).href,
  terrace: new URL('./artwork/terrace.jpg', import.meta.url).href,
  town: new URL('./artwork/town.jpg', import.meta.url).href,
  trail: new URL('./artwork/trail.jpg', import.meta.url).href,
  villa: new URL('./artwork/villa.jpg', import.meta.url).href,
  window: new URL('./artwork/window.jpg', import.meta.url).href,
};

export function samplePhoto(key?: string): SocialMedia | undefined {
  if (!key || !/^[A-Za-z]+$/.test(key)) return;
  const url = Object.hasOwn(artwork, key) ? artwork[key] : undefined;
  if (url) return { id: 'sample-' + key, name: 'Sample · ' + key, kind: 'image', url };
}

const palette = [
  ['#133933', '#fffaed'],
  ['#faf4e9', '#142b28'],
  ['#f2e4cc', '#422d2b'],
  ['#182b3f', '#f7edda'],
  ['#782f2f', '#fff1da'],
  ['#f2f2e8', '#192f47'],
  ['#d7e2d6', '#183936'],
  ['#212723', '#fff5e3'],
  ['#fff9ee', '#26362b'],
];

function layout(idea: SocialIdea, index: number, media?: SocialMedia): SocialScene {
  const page = idea.pages[index],
    number = Number(idea.id.slice(1)) - 1;
  const tall = idea.format === 'story',
    portrait = idea.format === 'carousel';
  const h = tall ? 1778 : portrait ? 1250 : 1000,
    bottom = tall ? Math.ceil(h * verticalSafeArea.bottom) + 24 : portrait ? 66 : 46;
  const storyTop = Math.ceil(h * verticalSafeArea.top) + 24;
  const style = page.asset2
    ? 8
    : (number + Math.floor(number / 8) * 3 + (tall ? 2 : portrait ? 1 : 0) + index) % 8;
  const [background, ink] = palette[style];
  const layers: Layer[] = [];
  const scene: SocialScene = {
    ...createScene(media),
    layers,
    background,
    template: 'blank',
    art: {
      sample: media ? undefined : page.asset,
      samplePage: media ? undefined : { idea: idea.id, index },
      second: media ? undefined : page.asset2,
      shade: [0, 4, 7].includes(style) ? 0.85 : 0,
    },
  };
  const frame = (x: number, y: number, w: number, height: number) => {
    scene.art.frame = { x: x / 1000, y: y / h, w: w / 1000, h: height / h };
  };
  function shape(x: number, y: number, w: number, height: number, color: string) {
    layers.push({
      id: scene.id + '-' + layers.length,
      kind: 'rectangle',
      x: x / 1000,
      y: y / h,
      w: w / 1000,
      h: height / h,
      angle: 0,
      color,
      opacity: 1,
    });
  }
  function text(
    value: string,
    x: number,
    y: number,
    w: number,
    size: number,
    color: string,
    kind: 'title' | 'detail' | 'kicker' | 'bold',
    align: Layer['align'] = 'center',
    italic = false,
  ) {
    if (tall) {
      // Keep centered type aligned with the page and its decorative rules. The
      // right action rail needs more room than the left edge of the artwork.
      const right = 1000 * (1 - verticalSafeArea.right) - 15;
      x = Math.max(x, align === 'center' ? 1000 - right : 1000 * verticalSafeArea.left + 15);
      w = Math.min(w, right - x);
    }
    const serif = kind === 'title';
    const content = kind === 'kicker' ? value.toUpperCase() : value;
    const metric = Array.from(content).reduce(
      (sum, c) =>
        sum +
        (' ,.:;ilIt|’.! '.includes(c)
          ? 0.28
          : 'MW@mw%'.includes(c)
            ? 0.89
            : /[A-Z0-9$]/.test(c)
              ? 0.68
              : 0.53),
      0,
    );
    const tracking = kind === 'kicker' ? 0.14 : 0;
    const fitted = Math.min(size, (w * 0.98) / Math.max(metric + tracking * content.length, 1));
    layers.push({
      id: scene.id + '-' + layers.length,
      kind: 'text',
      text: content,
      tracking,
      font: serif ? 'SocialSerif' : 'Inter',
      align,
      italic,
      bold: kind === 'kicker' || kind === 'bold',
      x: x / 1000,
      y: y / h,
      w: w / 1000,
      h: (1.22 * size) / h,
      color,
      angle: 0,
      opacity: 1,
      size: fitted / 1000,
    });
  }
  const { kicker, headline, detail } = page;
  const trio = (
    y: number,
    x: number,
    w: number,
    color: string,
    align: Layer['align'] = 'center',
    italic = true,
  ) => {
    text(kicker, x, y, w, 30, color, 'kicker', align);
    text(headline, x, y + 48, w, 117, color, 'title', align, italic);
    text(detail, x, y + 207, w, 35, color, 'detail', align);
  };
  switch (style) {
    case 0:
      trio(h - bottom - 267, 52, 896, '#fffdf4');
      break;
    case 1: {
      const y = h - (tall ? bottom + 315 : 340);
      frame(0, 0, 1000, y);
      text(kicker, 42, y + 36, 916, 30, ink, 'kicker');
      text(headline, 44, y + 84, 912, 122, ink, 'title');
      text(detail, 50, y + 248, 900, 34, ink, 'detail');
      break;
    }
    case 2: {
      const y = h - (tall ? 692 : 410),
        top = y + (tall ? 72 : 44);
      shape(74, y, 852, tall ? 460 : 360, background);
      text(kicker, 102, top, 796, 30, ink, 'kicker');
      shape(442, top + 61, 116, 3, ink);
      text(headline, 86, top + 81, 828, 110, ink, 'title', 'center', true);
      text(detail, 98, top + 226, 804, 32, ink, 'detail');
      break;
    }
    case 3: {
      const y = tall ? storyTop : 51;
      frame(48, y + 211, 904, h - y - 211 - bottom - 86);
      text(kicker, 57, y, 818, 30, ink, 'kicker', 'left');
      text(headline, 48, y + 54, 900, 110, ink, 'title', 'left');
      text(detail, 53, h - bottom - 53, 894, 35, ink, 'detail', 'left');
      break;
    }
    case 4: {
      const y = h - bottom - 330;
      shape(52, y, Math.min(850, kicker.length * 26 + 75), 75, background);
      text(kicker, 81, y + 19, Math.min(788, kicker.length * 26 + 16), 28, ink, 'kicker', 'left');
      text(headline, 46, y + 102, 914, 106, '#ffffff', 'bold', 'left');
      text(detail, 53, y + 241, 894, 34, '#ffffff', 'detail', 'left');
      break;
    }
    case 5: {
      const top = tall ? storyTop : 46,
        y = top + 210;
      frame(0, y, 1000, h - y - bottom - 74);
      text(kicker, 40, top, 920, 30, ink, 'kicker');
      text(headline, 34, top + 44, 932, 120, ink, 'title', 'center', true);
      text(detail, 42, h - bottom - 46, 916, 34, ink, 'detail');
      break;
    }
    case 6: {
      const y = h - (tall ? 600 : 375);
      frame(48, 48, 904, y - 48);
      shape(52, y + 54, 100, 4, ink);
      text(kicker, 184, y + 34, 768, 31, ink, 'kicker', 'left');
      text(headline, 44, y + 100, 920, 118, ink, 'title', 'left');
      text(detail, 52, y + 261, 895, 33, ink, 'detail', 'left');
      break;
    }
    case 7: {
      const y = h - bottom - 290;
      shape(51, y + 12, 5, 231, ink);
      trio(y, 89, 868, ink, 'left', false);
      break;
    }
    case 8:
      shape(80, h * 0.5 - 183, 840, 366, background);
      trio(h * 0.5 - 127, 103, 794, ink);
  }
  scene.art.textLayerIds = layers.filter((layer) => layer.kind === 'text').map((layer) => layer.id);
  return scene;
}

export function designFromIdea(
  idea: SocialIdea,
  photos: SocialMedia[] = [],
  dimensions = postSizes[0],
): SocialDesign {
  const format = idea.format === 'post' ? 'image' : idea.format;
  const scenes = idea.pages.map((_, i) => layout(idea, i, photos[i % photos.length]));
  const size = idea.format === 'post' ? dimensions : postSizes[idea.format === 'story' ? 3 : 2];
  const design: SocialDesign = {
    format,
    template: 'blank',
    width: 1080,
    height: format === 'image' ? 1080 : size.height,
    cover: 0,
    scenes,
  };
  return format === 'image' ? resizeDesign(design, size.width, size.height) : design;
}
