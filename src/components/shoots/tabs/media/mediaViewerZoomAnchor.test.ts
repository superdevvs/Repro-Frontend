import { describe, expect, it, vi } from 'vitest';
import { readZoomAnchor, restoreZoomAnchor } from './mediaViewerZoomAnchor';

describe('lightbox zoom focus', () => {
  it.each([1, 1.25])('keeps the same photo detail above the rail at layout scale %s', layoutScale => {
    const scroller = document.createElement('div');
    scroller.innerHTML = '<div class="media-viewer-photo"><img></div>';
    scroller.style.setProperty('--viewer-rail-clearance', '100px');
    const image = scroller.querySelector('img')!;
    Object.defineProperties(scroller, {
      clientWidth: { value: 800 }, clientHeight: { value: 600 }, offsetWidth: { value: 800 },
    });
    Object.defineProperties(image, { naturalWidth: { value: 1600 }, naturalHeight: { value: 900 } });
    const box = (x: number, y: number, width: number, height: number) =>
      new DOMRect(x * layoutScale, y * layoutScale, width * layoutScale, height * layoutScale);
    vi.spyOn(scroller, 'getBoundingClientRect').mockImplementation(() => box(0, 0, 800, 600));
    let zoom = 1;
    vi.spyOn(image, 'getBoundingClientRect').mockImplementation(() => zoom === 1
      ? box(0, 0, 800, 600)
      : box(-scroller.scrollLeft, -scroller.scrollTop, 600 * 16 / 9 * zoom, 600 * zoom));
    Object.defineProperty(scroller, 'scrollTo', { value: (position: ScrollToOptions) => {
      scroller.scrollLeft = position.left!;
      scroller.scrollTop = position.top!;
    } });
    image.style.objectFit = 'cover';
    const initial = readZoomAnchor(scroller);
    zoom = 1.25;
    image.style.objectFit = 'contain';
    restoreZoomAnchor(scroller, initial);
    expect(scroller.scrollLeft).toBeCloseTo(266.6667);
    expect(scroller.scrollTop).toBeCloseTo(62.5);
    scroller.scrollTo({ left: 350, top: 120 });
    const panned = readZoomAnchor(scroller);
    zoom = 1.5;
    restoreZoomAnchor(scroller, panned);
    expect(scroller.scrollLeft).toBeCloseTo(500);
    expect(scroller.scrollTop).toBeCloseTo(194);
    const enlarged = readZoomAnchor(scroller);
    zoom = 1.25;
    restoreZoomAnchor(scroller, enlarged);
    expect(scroller.scrollLeft).toBeCloseTo(350);
    expect(scroller.scrollTop).toBeCloseTo(120);
  });
});
