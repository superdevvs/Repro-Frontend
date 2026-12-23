import * as Dialog from '@radix-ui/react-dialog';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MobileCardStack, type MobileCardStackProps } from './MobileCardStack';

const advance = vi.fn();
const click = vi.fn();
const close = vi.fn();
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
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('only previews real upcoming cards, outside of the focus and accessibility trees', () => {
    const view = render(modal());
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getAllByTestId('mobile-card-back').map(e => e.getAttribute('data-label')))
      .toEqual(['Question of the week', 'Listing Studio']);
    for (const back of screen.getAllByTestId('mobile-card-back')) {
      expect(back.getAttribute('aria-hidden')).toBe('true');
      expect(back.childElementCount).toBe(0);
    }
    view.rerender(modal({ position: 3 }));
    expect(screen.queryByTestId('mobile-card-back')).toBeNull();
    fireEvent.click(button('Done'));
    tick(200);
    expect(advance).toHaveBeenCalledTimes(1);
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
    fireEvent.click(button('Next'));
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

  it('keeps elapsed time across a held finger, scroll, manual pause, and parent pause', () => {
    const view = render(modal());
    tick(2000);
    pointer(front(), 'down', 10);
    tick(6000);
    pointer(front(), 'up', 10);
    fireEvent.scroll(front());
    tick(900);
    fireEvent.click(button('Pause timer'));
    tick(6000);
    fireEvent.click(button('Resume timer'));
    view.rerender(modal({ paused: true }));
    tick(6000);
    view.rerender(modal());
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

  it('cancels a pending exit while locked, including further next and swipe attempts', () => {
    const view = render(modal());
    fireEvent.click(button('Next'));
    view.rerender(modal({ locked: true }));
    expect(button('Close all')).toHaveProperty('disabled', true);
    swipe(front(), 120);
    fireEvent.click(button('Next'));
    fireEvent.click(button('Book'));
    tick(6000);
    expect(click).not.toHaveBeenCalled();
    expect(advance).not.toHaveBeenCalled();
    view.rerender(modal({ paused: true }));
    fireEvent.click(button('Next'));
    tick(200);
    expect(advance).toHaveBeenCalledTimes(1);
  });

  it('closes the entire stack via Radix and clears the pending timer', () => {
    render(modal());
    fireEvent.click(button('Close all'));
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

  it('executes reduced-motion swipes immediately and never schedules a disabled timer', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(modal({ total: 1, labels: ['Test'], seconds: 0 }));
    expect(screen.queryByTestId('mobile-card-close-all')).toBeNull();
    expect(screen.queryByTestId('mobile-card-pause')).toBeNull();
    tick(60000);
    expect(advance).not.toHaveBeenCalled();
    swipe(front(), -100);
    expect(advance).toHaveBeenCalledTimes(1);
  });
});
