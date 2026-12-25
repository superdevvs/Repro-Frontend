import { composeEdition, composePress, type PressText } from './printCompositions';
import { printEditions, type PrintEdition } from './printEditions';
import { drawLayers, ensureFamily, fontFamily } from './layers';
import { formats, inkOnPaper, inkText, paper, type Artwork } from './printModel';
import { readImage } from './printStore';

// Keep gallery cards, proofs and PDF text metrics identical even when the browser
// has no access to Google Fonts. A brand font always takes precedence.
let pressFonts: Promise<void> | undefined;
function loadPressFonts() {
  if (typeof FontFace === 'undefined' || !document.fonts?.add) return;
  pressFonts ??= Promise.all(
    [
      new FontFace('PrintJost', 'url(/fonts/homeify/jost-regular.ttf)'),
      new FontFace('PrintJost', 'url(/fonts/homeify/jost-semibold.ttf)', { weight: '600' }),
      new FontFace('PrintMarcellus', 'url(/fonts/homeify/marcellus.ttf)'),
      new FontFace('PrintItalic', 'url(/fonts/maison/fraunces-latin-opsz-italic.woff2)', { style: 'italic' }),
    ].map(async (font) => document.fonts.add(await font.load())),
  )
    .then(() => undefined)
    .catch(() => {
      pressFonts = undefined;
      throw new Error('Could not load the print fonts. Please retry.');
    });
  return pressFonts;
}

export async function loadPrintFonts(art: Artwork) {
  await Promise.all([
    art.layoutVersion === 2 ? loadPressFonts() : undefined,
    ...[art.headingFont, art.bodyFont, art.accentFont]
      .filter(Boolean)
      .map((f) => ensureFamily(fontFamily(f))),
  ]);
}

export type Proof = { dpi: number; warnings: string[] };
export type PrintHit = {
  section: 'Text' | 'Photos' | 'Brand';
  x: number;
  y: number;
  width: number;
  height: number;
  address?: boolean;
};
export type Photos = { hero?: HTMLImageElement; second?: HTMLImageElement; logo?: HTMLImageElement };
export async function getPhotos(
  scope: string,
  art: Artwork,
  side: 'front' | 'back' | 'both' = 'both',
): Promise<Photos> {
  const front = side !== 'back';
  const back = side !== 'front' && formats[art.format].sides === 2;
  const textOnly = art.format === 'sign' || art.format === 'sale';
  const usesLogo = art.format === 'card' ? back : !textOnly && formats[art.format].kind !== 'Postcard';
  const [hero, second, logo] = await Promise.all([
    front && !textOnly ? readImage(scope, art.hero) : undefined,
    back && art.format !== 'card' ? readImage(scope, art.second) : undefined,
    usesLogo && art.logo ? readImage(scope, art.logo) : undefined,
  ]);
  return { hero, second, logo };
}

// Preview, proof, PNG and PDF share exactly the same composition in trim-relative coordinates.
export function drawPage(
  canvas: HTMLCanvasElement,
  art: Artwork,
  images: Photos,
  back = false,
  dpi = 90,
  guides = false,
  targets?: PrintHit[],
): Proof {
  const sheet = paper(art),
    format = formats[art.format],
    [inchW, inchH] = format.size;
  const w = 1000,
    h = (1000 * inchH) / inchW,
    edge = (sheet.edge * 1000) / inchW;
  canvas.width = Math.round(sheet.w * dpi);
  canvas.height = Math.round(sheet.h * dpi);
  const c = canvas.getContext('2d', { alpha: false });
  if (!c) throw new Error('Canvas unavailable. Try a smaller format.');
  c.scale(canvas.width / (w + 2 * edge), canvas.height / (h + 2 * edge));
  c.translate(edge, edge);
  const ink = art.ink,
    contrast = inkText(ink),
    white = '#ffffff',
    black = '#182327';
  const family = art.serif ? 'Georgia, serif' : 'Arial, sans-serif';
  const body = art.bodyFont
    ? '"' + fontFamily(art.bodyFont) + '", sans-serif'
    : art.layoutVersion === 2
      ? 'PrintJost, Arial'
      : 'Arial';
  const warnings: string[] = [];
  let resolution = Infinity;
  function target(
    section: PrintHit['section'],
    x: number,
    y: number,
    width: number,
    height: number,
    address = false,
  ) {
    targets?.push({
      section,
      x: (x + edge) / (w + edge * 2),
      y: (y + edge) / (h + edge * 2),
      width: width / (w + edge * 2),
      height: height / (h + edge * 2),
      address,
    });
  }
  function rect(x: number, y: number, width: number, height: number, color: string) {
    c.fillStyle = color;
    c.fillRect(x, y, width, height);
  }
  function photo(x: number, y: number, width: number, height: number, source: 'hero' | 'second' = 'hero') {
    target('Photos', x, y, width, height);
    const img = images[source];
    if (!img) throw new Error('Missing local photo. Choose a replacement to continue.');
    const crop = source === 'hero' ? art : art.backCrop;
    const scale = Math.max(width / img.width, height / img.height) * (crop?.zoom ?? 1);
    resolution = Math.min(resolution, Math.floor(1000 / inchW / scale));
    c.save();
    c.beginPath();
    c.rect(x, y, width, height);
    c.clip();
    c.drawImage(
      img,
      x - ((scale * img.width - width) * (crop?.x ?? 50)) / 100,
      y - ((scale * img.height - height) * (crop?.y ?? 50)) / 100,
      img.width * scale,
      img.height * scale,
    );
    c.restore();
  }
  function line(
    value: string,
    x: number,
    y: number,
    size: number,
    max: number,
    color = black,
    style = '600 Arial',
    center = false,
  ) {
    if (!value.trim()) return;
    const [weight, ...name] = style.split(' ');
    const setting =
      style === headline || value === art.address
        ? art.headingFont
        : value.toLowerCase() === art.title.toLowerCase() || value === art.price
          ? art.accentFont
          : art.bodyFont;
    const typeface = setting ? '"' + fontFamily(setting) + '", sans-serif' : name.join(' ');
    c.font = weight + ' ' + size + 'px ' + typeface;
    const factor = Math.min(1, max / c.measureText(value).width);
    if (factor < 0.58) warnings.push('Shorten “' + value.slice(0, 23) + '…” to improve legibility.');
    c.font = weight + ' ' + size * factor + 'px ' + typeface;
    c.fillStyle = color;
    c.textAlign = center ? 'center' : 'left';
    c.textBaseline = 'middle';
    c.fillText(value, x, y);
    if (targets) {
      const width = Math.min(max, c.measureText(value).width + 32);
      const height = Math.max(54, size * factor * 1.4);
      const brand =
        art.format === 'card' ||
        [art.agent, art.firm, art.website, art.phone].some((field) => field && value.includes(field));
      target(
        brand ? 'Brand' : 'Text',
        center ? x - width / 2 : x - 10,
        y - height / 2,
        width,
        height,
        value === art.address,
      );
    }
  }
  function logo(x: number, y: number, width: number, height: number) {
    const img = images.logo;
    if (!img) return;
    target('Brand', x, y, width, height);
    const s = Math.min(width / img.width, height / img.height);
    c.drawImage(
      img,
      x + (width - img.width * s) / 2,
      y + (height - img.height * s) / 2,
      img.width * s,
      img.height * s,
    );
    resolution = Math.min(resolution, Math.floor(1000 / inchW / s));
  }
  function paragraphLines(width: number, size: number) {
    c.font = '400 ' + size + 'px ' + body;
    const lines: string[] = [];
    for (const word of art.description.trim().split(/\s+/)) {
      const last = lines.length - 1;
      if (last < 0 || c.measureText(lines[last] + ' ' + word).width > width) lines.push(word);
      else lines[last] += ' ' + word;
    }
    return lines;
  }
  function paragraph(x: number, y: number, width: number, rows: number, size: number) {
    const lines = paragraphLines(width, size);
    lines
      .slice(0, rows)
      .forEach((row, i) =>
        line(
          row,
          x,
          y + i * size * 1.4,
          size,
          width,
          black,
          art.layoutVersion === 2 ? '400 PrintJost, Arial' : '400 Arial',
        ),
      );
    if (lines.length > rows)
      warnings.push('The description is too long for this page. Shorten it before export.');
  }
  const headline = '400 ' + family,
    contact = [art.phone, art.website].filter(Boolean).join('   /   ');
  const credit = [art.agent, art.firm].filter(Boolean).join('   ·   ');
  const large = art.fontScale;
  function footer() {
    const height = h > 1000 ? 157 : 110;
    rect(-edge, h - height, w + edge * 2, height + edge, ink);
    const start = images.logo ? 211 : 67;
    logo(58, h - height + 18, 120, height - 36);
    line(credit, start, h - height * (contact ? 0.67 : 0.5), h > 1000 ? 34 : 26, 930 - start, contrast);
    line(
      contact,
      start,
      h - height * (credit ? 0.32 : 0.5),
      h > 1000 ? 29 : 23,
      930 - start,
      contrast,
      '400 Arial',
    );
  }
  rect(-edge, -edge, w + 2 * edge, h + 2 * edge, white);
  // Use the same layout for every preview and export. Earlier projects keep their
  // original geometry so freehand annotations and custom layers stay registered.
  if (art.layoutVersion === 2) {
    const text: PressText = (
      value,
      x,
      y,
      max,
      size,
      color,
      face,
      align = 'left',
      tracking = 0,
      wrap = false,
    ) => {
      if (!value.trim()) return;
      const title = face === 'display' || face === 'italic' || face === 'label';
      const brandFont = face === 'heading' ? art.headingFont : title ? art.accentFont : art.bodyFont;
      const familyName = brandFont
        ? '"' + fontFamily(brandFont) + '", sans-serif'
        : face === 'heading'
          ? family
          : face === 'display'
            ? 'PrintMarcellus, Georgia, serif'
            : face === 'italic'
              ? 'PrintItalic, Georgia, serif'
              : 'PrintJost, Arial, sans-serif';
      const weight = face === 'label' || face === 'bold' ? '600' : face === 'italic' ? 'italic' : '400';
      const setSize = (factor: number) => {
        c.font = weight + ' ' + size * factor + 'px ' + familyName;
        c.letterSpacing = tracking * factor + 'px';
      };
      c.save();
      setSize(1);
      const measure = (s: string) => c.measureText(s).width;
      let rows = [value];
      // Balance long addresses by their optical width. Keep each word intact.
      const original = measure(value);
      let widest = original;
      if (wrap && original > max * 1.15) {
        for (let i = 1; i < value.length - 1; i++) {
          if (value[i] !== ' ') continue;
          const left = value.slice(0, i).trim(),
            right = value.slice(i + 1).trim();
          const candidate = Math.max(measure(left), measure(right));
          if (candidate < widest) {
            widest = candidate;
            rows = [left, right];
          }
        }
      }
      // WebKit can drop the whole line when fillText also receives a maxWidth.
      // Shrink once here, leaving room for subpixel rounding.
      const factor = Math.min(1, (max - 1) / widest);
      const fontSize = size * factor;
      if (fontSize < Math.min(size * 0.58, 22))
        warnings.push('Shorten “' + value.slice(0, 23) + '…” to improve legibility.');
      setSize(factor);
      c.fillStyle = color;
      c.textBaseline = 'middle';
      c.textAlign = align;
      const leading = fontSize * 1.08;
      rows.forEach((s, i) => c.fillText(s, x, y + (i - (rows.length - 1) / 2) * leading));
      c.restore();
      if (!targets) return;
      const width = Math.min(max, widest * factor + 20),
        height = Math.max(50, rows.length * leading);
      const brand =
        art.format === 'card' ||
        [art.agent, art.firm, art.website, art.phone].some(
          (field) => field && value.toLowerCase().includes(field.toLowerCase()),
        );
      target(
        brand ? 'Brand' : 'Text',
        align === 'center' ? x - width / 2 : align === 'right' ? x - width : x - 8,
        y - height / 2,
        width,
        height,
        value === art.address,
      );
    };
    composePress(art, back, {
      photo,
      rect,
      text,
      logo: images.logo ? logo : undefined,
      paragraph,
      paragraphLines,
      edge,
      h,
      shade(x, y, width, height, reverse = false) {
        const fade = c.createLinearGradient(x, reverse ? y : y + height, x, reverse ? y + height : y);
        fade.addColorStop(0, 'rgba(8,13,17,0.94)');
        fade.addColorStop(0.55, 'rgba(8,13,17,0.68)');
        fade.addColorStop(1, 'rgba(8,13,17,0)');
        c.fillStyle = fade;
        c.fillRect(x, y, width, height);
      },
      arch(x, y, width, height) {
        c.save();
        c.beginPath();
        c.moveTo(x, y + height);
        c.lineTo(x, y + width / 2);
        c.arc(x + width / 2, y + width / 2, width / 2, Math.PI, 2 * Math.PI);
        c.lineTo(x + width, y + height);
        c.clip();
        photo(x, y, width, height);
        c.restore();
      },
    });
  } else if (art.format === 'card') {
    if (back) {
      rect(-edge, -edge, w + edge * 2, h + edge * 2, ink);
      logo(350, 68, 300, 155);
      line(art.firm || art.agent, 500, images.logo ? 320 : 239, 74 * large, 820, contrast, headline, true);
      line(art.website, 500, images.logo ? 413 : 348, 37, 810, contrast, '400 Arial', true);
    } else {
      photo(644, -edge, 356 + edge, h + edge * 2);
      rect(616, -edge, 28, h + edge * 2, ink);
      line(art.agent, 83, 147, 64 * large, 482, black, headline);
      line(art.firm.toUpperCase(), 83, 224, 30, 478, black);
      rect(83, 294, 107, 7, ink);
      line(art.phone, 83, 376, 38, 475);
      line(art.website, 83, 444, 33, 478, black, '400 Arial');
    }
  } else if (back) {
    const small = h < 1000;
    if (small) {
      photo(-edge, -edge, 386 + edge, h + 2 * edge, 'second');
      line(art.title.toUpperCase(), 434, 84, 29, 490);
      line(art.address, 434, 165, 47 * large, 500, black, headline);
      line(art.details, 434, 228, 26, 492);
      paragraph(434, 299, 501, 4, 24);
      line(credit, 434, 510, 26, 492);
      line(contact, 434, 566, 25, 492, black, '400 Arial');
    } else {
      photo(-edge, -edge, w + edge * 2, h * 0.52 + edge, 'second');
      line(art.address, 66, h * 0.59, 68 * large, 862, black, headline);
      line(art.details, 66, h * 0.66, 32, 862);
      paragraph(66, h * 0.73, 850, 4, 33);
      footer();
    }
  } else if (art.format === 'sign' || art.format === 'sale') {
    rect(-edge, -edge, w + edge * 2, h * 0.39 + edge, ink);
    line(art.title.toUpperCase(), 500, h * 0.2, 138 * large, 878, contrast, '800 Arial', true);
    line(art.address, 500, h * 0.5, 62, 884, black, headline, true);
    line(art.details, 500, h * 0.63, 40, 880, black, '400 Arial', true);
    line(art.phone, 500, h * 0.76, 76, 870, black, '700 Arial', true);
    line(credit, 500, h * 0.91, 30, 850, black, '500 Arial', true);
  } else if (Object.hasOwn(printEditions, art.format)) {
    composeEdition(art.format as PrintEdition, art, {
      rect,
      photo,
      paragraph,
      footer,
      line,
      contrast,
      headline,
      edge,
      h,
    });
  } else if (art.format === 'postcard') {
    photo(-edge, -edge, w + edge * 2, h + edge * 2);
    rect(43, 345, 605, 274, ink);
    line(art.title.toUpperCase(), 84, 397, 30, 518, contrast);
    line(art.address, 84, 478, 49 * large, 518, contrast, headline);
    line(art.price, 84, 557, 37, 505, contrast);
  } else if (art.format === 'signature') {
    photo(402, -edge, 598 + edge, h + edge * 2);
    rect(-edge, -edge, 402 + edge, h + 2 * edge, ink);
    line(art.title, 54, 168, 64 * large, 296, contrast, headline);
    rect(54, 251, 91, 4, contrast);
    line(art.address, 54, 344, 34, 296, contrast);
    line(art.price, 54, 430, 44, 296, contrast, headline);
    line(art.agent, 54, 558, 27, 296, contrast);
  } else if (art.format === 'heritage') {
    const cream = '#faf6eb';
    const lettering = inkOnPaper(ink, cream);
    rect(-edge, -edge, w + edge * 2, h + edge * 2, cream);
    rect(-edge, -edge, w + 2 * edge, 82 + edge, ink);
    line((art.firm || art.agent).toUpperCase(), 50, 41, 25, 550, contrast);
    line(art.phone, 816, 41, 26, 298, contrast, '400 Arial', true);
    const facts = !!(art.details.trim() || art.price.trim());
    const copy = !!art.description.trim();
    // Give the listing image the unused text area when the listing only has an address.
    const extra = copy ? 0 : facts ? 192 : 274;
    photo(-edge, 82, w + 2 * edge, 548 + extra);
    if (art.title.trim()) {
      rect(51, 134, 302, 68, '#f6e6b5');
      line(art.title.toUpperCase(), 202, 169, 26, 259, '#103d34', '700 Arial', true);
    }
    line(
      art.address,
      500,
      730 + extra + (!facts && !copy ? 16 : 0),
      87 * large,
      895,
      lettering,
      headline,
      true,
    );
    if (facts || copy) rect(58, 803 + extra, 884, 2, '#d5d0c4');
    if (facts) {
      line(
        art.details,
        art.price ? 337 : 500,
        862 + extra,
        32,
        art.price ? 538 : 875,
        black,
        '400 Arial',
        true,
      );
      line(
        art.price,
        art.details ? 792 : 500,
        862 + extra,
        42,
        art.details ? 289 : 875,
        lettering,
        headline,
        true,
      );
    }
    if (copy) paragraph(65, facts ? 942 : 874, 870, facts ? 5 : 6, 28);
    footer();
  } else if (art.format === 'modern' || art.format === 'poster') {
    photo(-edge, -edge, w + edge * 2, h * 0.57 + edge);
    rect(56, h * 0.47, 605, 168, ink);
    line(art.title, 94, h * 0.47 + 86, 85 * large, 525, contrast, headline);
    line(art.address, 63, h * 0.67, 62, 875, black, headline);
    line(art.details, 63, h * 0.735, 32, 862);
    line(art.price, 63, h * 0.813, 53, 843, black, headline);
    footer();
  } else {
    const editorial = art.format === 'editorial';
    line(art.title.toUpperCase(), 61, 76, 32, 546);
    line(art.price, 792, 76, 34, 278, black, '600 Arial', true);
    line(art.address, 60, 183, 78 * large, 884, black, headline);
    photo(editorial ? 60 : -edge, 255, editorial ? 880 : w + edge * 2, h * 0.53);
    line(art.details, 500, h * 0.53 + 337, 36, 875, black, '400 Arial', true);
    if (editorial) paragraph(66, h * 0.53 + 405, 860, 2, 27);
    footer();
  }
  drawLayers(c, back ? art.reverseLayers : art.layers, w, h);
  if (guides) {
    c.save();
    c.lineWidth = 3;
    c.strokeStyle = '#169ce6';
    c.setLineDash([10, 8]);
    c.strokeRect(0, 0, w, h);
    c.strokeStyle = '#dc6d14';
    c.strokeRect(42, 42, w - 84, h - 84);
    c.restore();
  }
  return { dpi: resolution, warnings };
}
