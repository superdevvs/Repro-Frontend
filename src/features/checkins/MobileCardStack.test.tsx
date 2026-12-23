// @vitest-environment jsdom
import * as Dialog from '@radix-ui/react-dialog';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MobileCardStack, type MobileCardStackProps } from './MobileCardStack';

const advance = vi.fn();
const click = vi.fn();
const close = vi.fn();
const originalAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
const cancel = vi.fn();
const animate = vi.fn((_frames: Keyframe[], _options: KeyframeAnimationOptions) => ({ cancel }));
const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const modal = (props: Partial<MobileCardStackProps> = {}) => (
  <Dialog.Root defaultOpen onOpenChange={close}>
    <Dialog.Content className="mobile-card-dialog" aria-describedby={undefined}>
      <MobileCardStack
        labels={['Book a shoot', 'Question of the week', 'Listing Studio']}
        position={1} total={3} className="ci-card" onAdvance={advance} seconds={5} {...props}
      >
        <Dialog.Title tabIndex={-1}>Test card</Dialog.Title>
        <button type="button" onClick={click}>Book</button>
        <Dialog.Close aria-label="Close" />
        <textarea aria-label="Comment" />
        <video data-testid="native-video" controls />
      </MobileCardStack>
    </Dialog.Content>
  </Dialog.Root>
);

const stack = () => screen.getByTestId('mobile-card-stack');
const front = () => screen.getByTestId('mobile-card-front');
const button = (name: string) => screen.getByRole('button', { name });
function pointer(target: HTMLElement, type: string, clientX: number, clientY = 120) {
  const event = new MouseEvent('pointer' + type, { bubbles: true, clientX, clientY });
  Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true } });
  fireEvent(target, event);
}
function swipe(target: HTMLElement, delta: number, vertical = 0) {
  pointer(target, 'down', 140);
  pointer(target, 'move', 140 + delta, 120 + vertical);
  pointer(target, 'up', 140 + delta, 120 + vertical);
}

describe('Mobile card stack', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
    Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
  });
  afterEach(() => {
    cleanup();
    if (originalAnimate) Object.defineProperty(Element.prototype, 'animate', originalAnimate);
    else Reflect.deleteProperty(Element.prototype, 'animate');
    vi.clearAllMocks();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('only previews real upcoming cards without controls, focus targets or announcements', () => {
    const view = render(modal());
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(stack().dataset.position).toBe('1');
    expect(stack().dataset.depth).toBe('2');
    expect(stack().querySelector('.mobile-card-controls,.mobile-card-navigation,.mobile-card-progress,.mobile-card-count')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getAllByRole('button')).toEqual([button('Book'), button('Close')]);
    expect(screen.getAllByTestId('mobile-card-back').map(e => e.getAttribute('data-label')))
      .toEqual(['Question of the week', 'Listing Studio']);
    for (const back of screen.getAllByTestId('mobile-card-back')) {
      expect(back.getAttribute('aria-hidden')).toBe('true');
      expect(back.childElementCount).toBe(0);
    }
    view.rerender(modal({ position: 3 }));
    expect(stack().dataset.position).toBe('3');
    expect(stack().dataset.depth).toBe('0');
    expect(screen.queryByTestId('mobile-card-back')).toBeNull();
    expect(screen.getAllByRole('button')).toEqual([button('Book'), button('Close')]);
    swipe(front(), -105);
    tick(200);
    expect(advance).toHaveBeenCalledTimes(1);
  });

  it.each([1, 3])('gives the first of %i cards one rightward tilt and cancels it on touch', total => {
    const view = render(modal({ total }));
    expect(animate).toHaveBeenCalledOnce();
    const [frames, options] = animate.mock.calls[0];
    expect(options.iterations ?? 1).toBe(1);
    const tilted = frames.find(({ transform }) => /translateX\([1-9][\d.]*px\)/.test(String(transform)));
    const degrees = /rotate\((-?[\d.]+)deg\)/.exec(String(tilted?.transform));
    expect(Math.abs(Number(degrees?.[1]))).toBeGreaterThan(0);
    expect(Math.abs(Number(degrees?.[1]))).toBeLessThan(10);
    view.rerender(modal({ total, paused: true }));
    expect(animate).toHaveBeenCalledOnce();
    expect(cancel).not.toHaveBeenCalled();
    pointer(front(), 'down', 140);
    expect(cancel).toHaveBeenCalledOnce();
    pointer(front(), 'move', 250);
    expect(front().style.transform).toContain('110px');
    pointer(front(), 'up', 250);
    tick(250);
    expect(advance).toHaveBeenCalledOnce();
    expect(animate).toHaveBeenCalledOnce();
  });

  it('skips the intro on later cards', () => {
    render(modal({ position: 2 }));
    tick(1000);
    expect(animate).not.toHaveBeenCalled();
    expect(stack().dataset.depth).toBe('1');
  });

  it.each([-110, 110])('follows a drag of %i px, suppresses the button click and advances once', delta => {
    render(modal());
    const target = button('Book');
    pointer(target, 'down', 140);
    pointer(target, 'move', 140 + delta);
    expect(stack().dataset.state).toBe('dragging');
    expect(front().style.transform).toContain(delta + 'px');
    pointer(target, 'up', 140 + delta);
    expect(stack().dataset.state).toBe('exiting');
    fireEvent.click(target);
    swipe(front(), -delta);
    expect(click).not.toHaveBeenCalled();
    expect(advance).not.toHaveBeenCalled();
    tick(10000);
    expect(advance).toHaveBeenCalledTimes(1);
  });

  it('snaps back on short or canceled drags, allows a fresh tap, and preserves vertical scroll', () => {
    render(modal());
    const target = button('Book');
    swipe(target, 28);
    expect(front().style.transform).toBe('');
    fireEvent.click(target);
    expect(click).not.toHaveBeenCalled();
    swipe(target, 0);
    fireEvent.click(target);
    expect(click).toHaveBeenCalledTimes(1);
    swipe(target, 90, 150);
    pointer(target, 'down', 150);
    pointer(target, 'move', 20);
    pointer(target, 'cancel', 20);
    expect(stack().dataset.state).toBe('idle');
    tick(400);
    expect(advance).not.toHaveBeenCalled();
  });

  it('leaves native video controls and text selection alone, and pauses while editing', () => {
    render(modal());
    swipe(screen.getByTestId('native-video'), 100);
    const comment = screen.getByRole('textbox');
    swipe(comment, -100);
    fireEvent.focus(comment);
    tick(7000);
    expect(advance).not.toHaveBeenCalled();
    fireEvent.blur(comment);
    tick(5250);
    expect(advance).toHaveBeenCalledTimes(1);
  });

  it('keeps elapsed time across a held finger, scroll and parent pause', () => {
    const view = render(modal());
    tick(2000);
    pointer(front(), 'down', 10);
    expect(stack().dataset.paused).toBe('true');
    tick(6000);
    pointer(front(), 'up', 10);
    fireEvent.scroll(front());
    expect(stack().dataset.paused).toBe('true');
    tick(900);
    expect(stack().dataset.paused).toBe('false');
    view.rerender(modal({ paused: true }));
    expect(stack().dataset.paused).toBe('true');
    tick(6000);
    view.rerender(modal());
    expect(stack().dataset.paused).toBe('false');
    tick(2950);
    expect(advance).not.toHaveBeenCalled();
    tick(250);
    expect(advance).toHaveBeenCalledTimes(1);
  });

  it('pauses outside the active visible page without consuming the rest of the timer', () => {
    render(modal());
    tick(1400);
    fireEvent(window, new Event('blur'));
    tick(6000);
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    fireEvent(window, new Event('focus'));
    tick(6000);
    hidden.mockReturnValue(false);
    fireEvent(document, new Event('visibilitychange'));
    tick(3500);
    expect(advance).not.toHaveBeenCalled();
    tick(300);
    expect(advance).toHaveBeenCalledTimes(1);
  });

  it('cancels a pending exit while locked and rejects further swipe, close and tap attempts', () => {
    const view = render(modal());
    swipe(front(), -120);
    expect(stack().dataset.state).toBe('exiting');
    view.rerender(modal({ locked: true }));
    expect(stack().dataset.state).toBe('idle');
    swipe(front(), 120);
    fireEvent.click(button('Close'));
    fireEvent.click(button('Book'));
    tick(6000);
    expect(close).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
    expect(advance).not.toHaveBeenCalled();
    view.rerender(modal({ paused: true }));
    swipe(front(), -110);
    tick(200);
    expect(advance).toHaveBeenCalledTimes(1);
  });

  it('closes via the in-card Radix button and clears the pending timer', () => {
    render(modal());
    fireEvent.click(button('Close'));
    expect(close).toHaveBeenCalledWith(false);
    tick(10000);
    expect(advance).not.toHaveBeenCalled();
  });

  it('lets a lone splash swipe away with no timer, controls, counter or backing cards on screen', () => {
    render(modal({ total: 1, labels: ['Booking'] }));
    expect(stack().querySelector('.mobile-card-controls,.mobile-card-navigation,.mobile-card-back')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    swipe(front(), 115);
    tick(250);
    expect(advance).toHaveBeenCalledTimes(1);
    tick(10000);
    expect(advance).toHaveBeenCalledTimes(1);
  });

  it('suppresses the intro for reduced motion, swipes immediately and respects a disabled timer', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(modal({ total: 1, labels: ['Test'], seconds: 0 }));
    expect(screen.queryByTestId('mobile-card-close-all')).toBeNull();
    expect(screen.queryByTestId('mobile-card-pause')).toBeNull();
    tick(60000);
    expect(animate).not.toHaveBeenCalled();
    expect(advance).not.toHaveBeenCalled();
    swipe(front(), -100);
    expect(advance).toHaveBeenCalledTimes(1);
  });
});
