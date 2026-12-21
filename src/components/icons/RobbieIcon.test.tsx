import '@testing-library/jest-dom/vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReproAiIcon, REPRO_AI_ICON_PATH } from './ReproAiIcon';
import { RobbieIcon, type RobbieIconProps, type RobbieState } from './RobbieIcon';
import { robbieDurations, robbieStates } from './robbieStates';

const defaults = {
  ready: 'loop',
  listening: 'loop',
  thinking: 'loop',
  working: 'loop',
  blink: 'once',
  wink: 'once',
  curious: 'loop',
  surprised: 'once',
  sleepy: 'loop',
  worried: 'loop',
  happy: 'loop',
  done: 'once',
} satisfies Record<RobbieState, 'loop' | 'once'>;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('RobbieIcon', () => {
  it('keeps existing small icons still and shares the navigation path with the particle field', () => {
    const { container } = render(<><ReproAiIcon /><ReproAiIcon useSolid /></>);
    const [idle, solid] = container.querySelectorAll('svg');
    expect(idle).toHaveAttribute('data-motion', 'off');
    expect(solid.querySelector('path')).toHaveAttribute('d', REPRO_AI_ICON_PATH);
    expect(solid.querySelector('path')).toHaveAttribute('fill', 'currentColor');
    expect(REPRO_AI_ICON_PATH.match(/M/g)).toHaveLength(3);
    expect(REPRO_AI_ICON_PATH).not.toContain('M40.0312');
  });

  it('pauses active icons until both the document and the viewport are visible', () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    let intersect: (entries: {isIntersecting: boolean}[]) => void;
    const disconnect = vi.fn();
    vi.stubGlobal('IntersectionObserver', class {
      constructor(handler: typeof intersect) { intersect = handler; }
      observe() {}
      disconnect = disconnect;
    });
    const { container, unmount } = render(<ReproAiIcon state="working" />);
    const icon = container.querySelector('svg');
    act(() => intersect([{ isIntersecting: false }]));
    expect(icon).toHaveAttribute('data-paused', 'true');
    hidden.mockReturnValue(true);
    act(() => intersect([{ isIntersecting: true }]));
    expect(icon).toHaveAttribute('data-paused', 'true');
    hidden.mockReturnValue(false);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(icon).toHaveAttribute('data-paused', 'false');
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it('uses the complete sprite order', () => {
    expect(robbieStates).toEqual(Object.keys(defaults));
  });

  it('defaults to a decorative ready icon', () => {
    const { container } = render(<RobbieIcon />);
    const icon = container.querySelector('svg');
    expect(screen.queryByRole('img')).toBeNull();
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toHaveAttribute('data-state', 'ready');
    expect(icon).toHaveAttribute('data-paused', 'false');
    expect(icon).toHaveAttribute('width', '32');
    expect(icon).toHaveAttribute('height', '32');
    expect(icon).toHaveAttribute('viewBox', '0 0 100 100');
  });

  it.each(robbieStates)('renders %s with its default playback', (state) => {
    const label = `Robbie is ${state}`;
    render(<RobbieIcon state={state} label={label} className="assistant" size={48} />);
    const icon = screen.getByRole('img', { name: label });
    expect(icon).toHaveClass('assistant');
    expect(icon).toHaveAttribute('width', '48');
    expect(icon).toHaveAttribute('height', '48');
    expect(icon).toHaveAttribute('data-state', state);
    expect(icon).toHaveAttribute('data-motion', defaults[state]);
    expect(icon.style.getPropertyValue('--rbm-duration')).toBe(`${robbieDurations[state]}ms`);
    expect(icon.querySelector('path')).toBeInTheDocument();
    const stars = icon.querySelectorAll('[class*="rbm-star"]');
    expect(stars).toHaveLength(state === 'happy' || state === 'done' ? 5 : 0);
  });

  it('updates state, playback, pause and accessible name on the same mount', () => {
    const props: RobbieIconProps = { state: 'listening', label: 'Listening', paused: true };
    const { container, rerender } = render(<RobbieIcon {...props} />);
    expect(screen.getByRole('img', { name: 'Listening' })).toHaveAttribute('data-paused', 'true');

    rerender(<RobbieIcon state="done" label="Sent" motion="loop" />);
    const done = screen.getByRole('img', { name: 'Sent' });
    expect(done).toHaveAttribute('data-state', 'done');
    expect(done).toHaveAttribute('data-paused', 'false');
    expect(done).toHaveAttribute('data-motion', 'loop');

    rerender(<RobbieIcon state="working" label="Working" motion="once" />);
    expect(screen.getByRole('img')).toHaveAttribute('data-motion', 'once');
    rerender(<RobbieIcon state="done" motion="off" />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(container.querySelector('svg')).toHaveAttribute('data-motion', 'off');
  });

  it('replays a one-shot reaction without replacing the root or restarting on pause', () => {
    const { rerender, container } = render(<RobbieIcon state="done" replayKey={1} />);
    const root = container.querySelector('svg');
    const check = container.querySelector('.rbm-check');
    expect(check).toBeInTheDocument();

    rerender(<RobbieIcon state="done" replayKey={1} paused />);
    expect(container.querySelector('.rbm-check')).toBe(check);
    rerender(<RobbieIcon state="done" replayKey={2} />);
    expect(container.querySelector('svg')).toBe(root);
    expect(check?.isConnected).toBe(false);
    expect(container.querySelector('.rbm-check')).toBeInTheDocument();
  });

  it('keeps gradients and solid masks local to each instance', () => {
    const { container } = render(
      <>
        <RobbieIcon state="curious" />
        <RobbieIcon state="curious" />
        <RobbieIcon state="curious" useSolid />
        <RobbieIcon state="curious" useSolid />
      </>,
    );

    const ids = Array.from(container.querySelectorAll('[id]'), (element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
    const icons = container.querySelectorAll('svg');
    expect(icons).toHaveLength(4);
    icons.forEach((icon, index) => {
      const solid = index >= 2;
      expect(icon.querySelector(solid ? 'mask' : 'linearGradient')).toBeInTheDocument();
      const references = icon.querySelectorAll('[fill^="url"], [mask^="url"]');
      expect(references).toHaveLength(2);
      references.forEach((element) => {
        const ref = element.getAttribute('mask') ?? element.getAttribute('fill');
        const target = document.getElementById(ref?.slice(5, -1) ?? '');
        expect(icon).toContainElement(target);
      });
      if (solid) expect(icon.querySelector('[fill="currentColor"]')).toBeInTheDocument();
    });
  });
});
