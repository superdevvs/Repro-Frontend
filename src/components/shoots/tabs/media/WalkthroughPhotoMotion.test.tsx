import { act, cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, expect, it, vi } from 'vitest';
import { WalkthroughPhotoMotion } from './WalkthroughPhotoMotion';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it.each([0, 240])('keeps the blur up before revealing a result ready in %sms', readyDelay => {
  vi.useFakeTimers();
  const { rerender } = render(<WalkthroughPhotoMotion previewReady={readyDelay === 0} />);
  const cover = screen.getByTestId('walkthrough-reveal');
  expect(cover).toHaveAttribute('data-phase', 'arranging');

  if (readyDelay) {
    act(() => vi.advanceTimersByTime(readyDelay));
    rerender(<WalkthroughPhotoMotion previewReady />);
  }

  act(() => vi.advanceTimersByTime(949 - readyDelay));
  expect(screen.getByTestId('walkthrough-reveal')).toBe(cover);
  expect(cover).toHaveAttribute('data-phase', 'arranging');

  act(() => vi.advanceTimersByTime(1));
  expect(cover).toHaveAttribute('data-phase', 'revealing');
});
