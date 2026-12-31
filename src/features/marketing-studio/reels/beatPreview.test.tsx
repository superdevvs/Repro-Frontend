// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createMotion } from './motion';
import { FilmStrip } from './ReelFrame';
import { sourceKey, type Recipe } from './reelModel';
import { usePlayer } from './usePlayer';
import { beatTour } from './verticals';

const paint = vi.hoisted(() => vi.fn());
vi.mock('./beatEffects', () => ({ createBeatEffects: () => ({ draw: paint, prepare: vi.fn() }) }));
vi.mock('./beatPosters', () => ({ beatPoster: (key: string) => 'poster-' + key }));

const recipe = beatTour.recipe;
const urls = Object.fromEntries(recipe.shots.map(s => [sourceKey(s), '/' + s.demoStill + '.jpg']));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  paint.mockClear();
});

function fixture() {
  const ctx = {
    scale: vi.fn(), fillRect: vi.fn(), drawImage: vi.fn(), save: vi.fn(),
    restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  const images: HTMLImageElement[] = [];
  vi.stubGlobal('Image', class {
    src = '';
    get complete() { return this.src.startsWith('poster'); }
    naturalWidth = 216;
    removeAttribute() {}
    constructor() { images.push(this as unknown as HTMLImageElement); }
  });
  const canvas = document.createElement('canvas');
  const stage = createMotion(canvas, urls, 2, 'preview');
  return { stage, ctx, frames, images, canvas };
}

it('doubles only the Beat tour editor canvas and keeps composition coordinates unchanged', () => {
  const { ctx, stage } = fixture();
  stage.dispose();
  function Player({ value }: { value: Recipe }) {
    const { canvas } = usePlayer(value, urls, false);
    return <canvas ref={canvas} />;
  }
  const view = render(<Player value={recipe} />);
  const canvas = view.container.querySelector('canvas');
  expect([canvas.width, canvas.height]).toEqual([1080, 1920]);
  expect(ctx.scale).toHaveBeenLastCalledWith(2, 2);
  view.rerender(<Player value={{ ...recipe, id: 1 }} />);
  expect([canvas.width, canvas.height]).toEqual([540, 960]);
  expect(ctx.scale).toHaveBeenLastCalledWith(1, 1);
});

it('paints immediately, upgrades the paused opening once, and leaves the playing clock alone', async () => {
  const { stage, images, frames } = fixture();
  expect(await stage.ready(recipe)).toBe(true);
  stage.draw(recipe, 0, false);
  expect(paint.mock.calls[0][1].src).toBe('poster-demo-photo:1');
  const details = images.filter(image => image.src.startsWith('/'));
  expect(details.map(image => image.src)).toEqual(['/1.jpg', '/2.jpg', '/3.jpg']);
  for (const image of details.slice(0, 2)) {
    Object.defineProperty(image, 'complete', { value: true });
    image.onload(new Event('load'));
  }
  expect(frames).toHaveLength(1);
  frames.shift()(0);
  expect(paint.mock.calls[1][1].src).toBe('/1.jpg');
  expect(paint.mock.calls[1][7][0].source.src).toBe('/2.jpg');
  stage.draw({ ...recipe, shots: recipe.shots.slice(0, 3) }, 0.3, true);
  details[2].onload(new Event('load'));
  expect(frames).toHaveLength(0);
  stage.dispose();
});

it('uses the billiards photo until the HD insert decodes, without stalling a seek', async () => {
  const { stage, ctx, frames } = fixture();
  const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  expect(await stage.ready(recipe, 15)).toBe(true);
  stage.draw(recipe, 15, false);
  expect(paint.mock.calls[0][1].src).toBe('poster-demo-photo:9');
  const video = load.mock.contexts[0] as HTMLVideoElement;
  expect(video.src).toContain('/studio-video/beat/brett-break.mp4?v=hd3');
  Object.defineProperties(video, {
    readyState: { value: 2 }, duration: { value: 4 },
    videoWidth: { value: 1080 }, videoHeight: { value: 1920 },
  });
  video.dispatchEvent(new Event('loadeddata'));
  frames.shift()(0);
  expect(ctx.drawImage.mock.calls[0][0]).toBe(video);
  expect(video.currentTime).toBeCloseTo(3, 2);
  stage.dispose();
});

it('keeps the embedded poster out of HD exports', async () => {
  const { stage, images, canvas } = fixture();
  stage.dispose();
  const exporter = createMotion(canvas, urls, 2);
  const ready = exporter.ready(recipe);
  expect(images.map(i => i.src)).toEqual(['/1.jpg', '/2.jpg', '/3.jpg']);
  for (const image of images) {
    Object.defineProperty(image, 'complete', { value: true });
    image.onload(new Event('load'));
  }
  expect(await ready).toBe(true);
  exporter.dispose();
});

it('upgrades only visible oversized film cells and falls back on a failed request', () => {
  const observers: ((entries: Partial<IntersectionObserverEntry>[]) => void)[] = [];
  vi.stubGlobal('IntersectionObserver', class {
    constructor(cb: typeof observers[number]) { observers.push(cb); }
    observe() {}
    disconnect() {}
  });
  const view = render(<>{recipe.shots.map(s => <FilmStrip key={s.demoStill} shot={s} urls={urls} />)}</>);
  const tiles = [...view.container.querySelectorAll('img')];
  expect(tiles.filter(tile => tile.src.includes('poster-'))).toHaveLength(19);
  act(() => {
    observers[0]([{ isIntersecting: true, boundingClientRect: new DOMRect(0, 0, 300, 60) }]);
    observers[1]([{ isIntersecting: true, boundingClientRect: new DOMRect(0, 0, 40, 60) }]);
  });
  expect(tiles[0].getAttribute('src')).toBe('/1.jpg');
  expect(tiles.filter(tile => tile.src.includes('poster-'))).toHaveLength(18);
  fireEvent.error(tiles[0]);
  expect(tiles[0].getAttribute('src')).toBe('poster-demo-photo:1');
});
