import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CinemaWall } from './CinemaWall';
import { cinemaCatalog, key } from './cinemaCatalog';
import { ideas } from './templateArt';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('keeps a bounded window across passes, returns to the same ideas from Saved, and scrolls back', () => {
  vi.useFakeTimers();
  const { wall } = cinemaCatalog(ideas);
  const app = (saved: boolean) => (
    <section className="cf-feed">
      <CinemaWall
        entries={saved ? wall.slice(0, 1) : wall}
        saved={saved}
        render={(item, style) => (
          <article key={key(item)} style={style}>
            {key(item)}
          </article>
        )}
        onExplore={vi.fn()}
        onStudio={vi.fn()}
      />
    </section>
  );
  const { container, rerender } = render(app(false));
  const feed = container.querySelector<HTMLElement>('.cf-feed')!;
  const pane = container.querySelector<HTMLElement>('.cf-wall')!;
  Object.defineProperty(feed, 'clientWidth', { value: 1250 });
  Object.defineProperties(pane, { clientWidth: { value: 800 }, clientHeight: { value: 620 } });
  pane.style.overflowY = 'auto';
  fireEvent.resize(window);
  const cards = () => [...pane.querySelectorAll('article')].map((card) => card.textContent);
  const height = () => parseFloat(pane.querySelector<HTMLElement>('.cf-masonry')!.style.height);
  const scroll = (y: number) => {
    pane.scrollTop = y;
    fireEvent.scroll(pane);
    act(() => vi.advanceTimersByTime(40));
  };

  const first = cards();
  const stride = height();
  expect(first).toContain('p09');
  scroll(stride - 610);
  expect(height()).toBeCloseTo(2 * stride);
  expect(cards()).toContain(key(wall.at(-1)!));
  expect(cards()).toContain('p09');
  expect(new Set(cards()).size).toBe(cards().length);
  scroll(stride + 8700);
  const deep = cards();
  expect(deep.length).toBeLessThan(36);
  expect(deep).not.toContain('p09');

  rerender(app(true));
  expect(cards()).toEqual(['p09']);
  expect(pane.scrollTop).toBe(0);
  rerender(app(false));
  expect(pane.scrollTop).toBeCloseTo(stride + 8700);
  expect(cards()).toEqual(deep);
  scroll(0);
  expect(cards()).toEqual(first);
});
