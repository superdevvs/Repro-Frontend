import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HolidayBanner, HolidayProvider, HolidayTrim } from './Holiday';

function Preview() {
  return (
    <HolidayProvider>
      <HolidayBanner><span>Save on team revisions</span></HolidayBanner>
      {[0, 1, 2, 3].map(index => <article key={index}><HolidayTrim index={index} /></article>)}
    </HolidayProvider>
  );
}

function setDate(iso: string) {
  vi.setSystemTime(Date.parse(iso));
}

describe('Listing Studio holiday artwork', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setDate('2026-12-24T14:00:00Z');
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(['2026-12-23T04:59:59.999Z', '2027-01-11T05:00:00Z', '2027-12-25T17:00:00Z'])(
    'shows the regular comparison alone outside the one-time New York window at %s', date => {
      setDate(date);
      const { container } = render(<Preview />);
      expect(container.textContent).toBe('Save on team revisions');
      expect(container.querySelector('[data-holiday]')).toBeNull();
      expect(container.querySelector('button')).toBeNull();
    },
  );

  it('rolls over all three New York midnight boundaries while open', () => {
    setDate('2026-12-23T04:59:59.999Z');
    const { container } = render(<Preview />);
    const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
    const caps = () => container.querySelectorAll('.ls-holiday-cap').length;
    const day = 86_400_000;
    expect(caps()).toBe(0);
    tick(1);
    expect(caps()).toBe(4);
    expect(screen.getByText('Merry Christmas & Happy New Year')).toBeTruthy();
    expect(container.querySelectorAll('.ls-holiday-burst')).toHaveLength(0);
    tick(4 * day - 1);
    expect(screen.getByText('Merry Christmas & Happy New Year')).toBeTruthy();
    tick(1);
    expect(caps()).toBe(4);
    expect(screen.getByText('Happy New Year 2027')).toBeTruthy();
    expect(container.querySelectorAll('.ls-holiday-ornaments .ls-holiday-burst')).toHaveLength(8);
    tick(15 * day - 1);
    expect(caps()).toBe(4);
    tick(1);
    expect(caps()).toBe(0);
    expect(container.textContent).toBe('Save on team revisions');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('resynchronizes on focus after sleep and clears its timer on unmount', () => {
    const { container, unmount } = render(<Preview />);
    setDate('2027-01-04T17:00:00Z');
    fireEvent.focus(window);
    expect(screen.getByText('Happy New Year 2027')).toBeTruthy();
    expect(container.querySelectorAll('.ls-holiday-trim')).toHaveLength(4);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('uses independent SVG definitions and scopes pause and resume to the owning comparison', () => {
    const { container } = render(<><Preview /><Preview /></>);
    const ids = Array.from(container.querySelectorAll('svg [id]'), node => node.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    expect(container.querySelectorAll('.ls-holiday-trim[aria-hidden="true"]')).toHaveLength(8);
    fireEvent.click(screen.getAllByRole('button', { name: 'Pause snowfall' })[0]);
    expect(container.querySelectorAll('.ls-holiday-trim[data-still]')).toHaveLength(4);
    expect(container.querySelectorAll('.ls-holiday-banner[data-still]')).toHaveLength(1);
    expect(document.documentElement.hasAttribute('data-holiday')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Resume snowfall' }));
    expect(container.querySelector('[data-still]')).toBeNull();
  });

  it('honors the motion preference at mount and updates when it changes', () => {
    const media = Object.assign(new EventTarget(), { matches: true });
    vi.stubGlobal('matchMedia', () => media);
    const { container } = render(<Preview />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.querySelectorAll('.ls-holiday-trim[data-still]')).toHaveLength(4);
    act(() => {
      media.matches = false;
      media.dispatchEvent(new Event('change'));
    });
    expect(screen.getByRole('button', { name: 'Pause snowfall' })).toBeTruthy();
    expect(container.querySelector('[data-still]')).toBeNull();
  });
});
