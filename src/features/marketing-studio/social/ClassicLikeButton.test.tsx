import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { ClassicLikeButton } from './ClassicLikeButton';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const props = { title: 'One Last Light', onToggle: vi.fn(), liked: false, count: 0 };

it('shows the actual count and an independent personal check below and above 100', () => {
  const view = render(<ClassicLikeButton {...props} />);
  const button = screen.getByRole('button', { name: 'Like One Last Light, 0 likes', pressed: false });
  const check = button.querySelector<SVGPathElement>('path[pathLength]')!;
  expect(button).toHaveTextContent(/^0$/);
  expect(button.querySelector('linearGradient')).toBeNull();
  view.rerender(<ClassicLikeButton {...props} count={100} liked />);
  expect(button).toHaveTextContent(/^100$/);
  expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(button.querySelector('linearGradient')).toBeNull();
  view.rerender(<ClassicLikeButton {...props} count={101} />);
  expect(button.querySelector('linearGradient')).toBeInTheDocument();
  expect(button).toHaveAttribute('aria-pressed', 'false');
  expect(button).toContainElement(check);
  view.rerender(<ClassicLikeButton {...props} count={160} liked />);
  expect(button).toHaveTextContent(/^160$/);
  expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(button.querySelector('linearGradient')).toBeInTheDocument();
});

it('draws three stars in stages with a different pose every five likes', () => {
  const view = render(<ClassicLikeButton {...props} />);
  const stars = view.container.querySelectorAll('svg g path');
  expect(stars).toHaveLength(3);
  const poses = new Set<string>();
  for (let count = 0; count <= 100; count += 5) {
    view.rerender(<ClassicLikeButton {...props} count={count} />);
    poses.add(Array.from(stars, star => star.getAttribute('style')).join());
    if (count === 10) {
      expect(Number(stars[0].getAttribute('stroke-dashoffset'))).toBeCloseTo(1 - 10 / 18);
      expect(stars[1]).toHaveAttribute('stroke-dashoffset', '1');
    }
  }
  expect(poses.size).toBe(21);
  for (const star of stars) expect(star).toHaveAttribute('fill-opacity', '1');
});

it('handles keyboard and pointer input without opening the card or inventing likes', async () => {
  const user = userEvent.setup();
  const onToggle = vi.fn();
  const open = vi.fn();
  const view = render(
    <div onClick={open}>
      <ClassicLikeButton {...props} count={1} onToggle={onToggle} />
    </div>,
  );
  const button = screen.getByRole('button', { name: 'Like One Last Light, 1 like' });
  await user.tab();
  expect(button).toHaveFocus();
  await user.keyboard('{Enter}');
  await user.click(button);
  expect(onToggle).toHaveBeenCalledTimes(2);
  expect(open).not.toHaveBeenCalled();
  expect(button).toHaveTextContent(/^1$/);
  view.rerender(<ClassicLikeButton {...props} onToggle={onToggle} pending />);
  const pending = screen.getByRole('button');
  expect(pending).toBeDisabled();
  fireEvent.click(pending);
  expect(onToggle).toHaveBeenCalledTimes(2);
});

it('keeps full totals accessible and isolates gradients across repeated cards', () => {
  const { container } = render(
    <>
      <ClassicLikeButton {...props} count={12345} tone="dark" className="corner" />
      <ClassicLikeButton {...props} count={12345} />
    </>,
  );
  const [first, second] = screen.getAllByRole('button', { name: 'Like One Last Light, 12345 likes' });
  expect(first).toHaveTextContent('12.3K');
  expect(first).toHaveClass('corner');
  expect(first).toHaveAttribute('data-tone', 'dark');
  expect(second).toHaveAttribute('data-tone', 'light');
  const gradients = container.querySelectorAll('linearGradient');
  expect(gradients[0].id).not.toBe(gradients[1].id);
});

it('draws a finite pair of stars only on a personal like, including the first like', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const view = render(<ClassicLikeButton {...props} liked count={1} />);
  const sparks = () => view.container.querySelectorAll('svg g path');
  expect(sparks()).toHaveLength(3);
  fireEvent.click(screen.getByRole('button'));
  expect(sparks()).toHaveLength(3);
  view.rerender(<ClassicLikeButton {...props} />);
  fireEvent.click(screen.getByRole('button'));
  view.rerender(<ClassicLikeButton {...props} liked count={1} />);
  expect(sparks()).toHaveLength(5);
  // React selects the prefixed event in jsdom versions without AnimationEvent.
  const end = 'AnimationEvent' in window ? 'animationend' : 'webkitAnimationEnd';
  fireEvent(sparks()[4], new Event(end, { bubbles: true }));
  expect(sparks()).toHaveLength(3);
  view.rerender(<ClassicLikeButton {...props} count={100} />);
  fireEvent.click(screen.getByRole('button'));
  expect(sparks()).toHaveLength(5);
});

it('honors reduced motion without blocking a like', () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
  const onToggle = vi.fn();
  const { container } = render(<ClassicLikeButton {...props} onToggle={onToggle} />);
  fireEvent.click(screen.getByRole('button'));
  expect(onToggle).toHaveBeenCalledOnce();
  expect(container.querySelectorAll('svg g path')).toHaveLength(3);
});
