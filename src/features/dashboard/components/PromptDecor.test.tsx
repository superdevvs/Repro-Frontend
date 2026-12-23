// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PromptDecor } from './PromptDecor';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it.each([
  ['2026-12-23T04:59:59Z', 'plain'],
  ['2026-12-23T05:00:00Z', 'ornaments'],
  ['2026-12-27T04:59:59Z', 'ornaments'],
  ['2026-12-27T05:00:00Z', 'fireworks'],
  ['2027-01-11T04:59:59Z', 'fireworks'],
  ['2027-01-11T05:00:00Z', 'plain'],
])('renders the Eastern winter artwork for %s (%s)', (time, phase) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(time));
  const { container } = render(<PromptDecor />);
  expect(container.querySelector('.client-prompt-art')?.getAttribute('aria-hidden')).toBe('true');
  expect(Boolean(container.querySelector('.client-prompt-snow'))).toBe(phase !== 'plain');
  expect(Boolean(container.querySelector('.client-prompt-trim'))).toBe(phase !== 'plain');
  expect(Boolean(container.querySelector('.new-year'))).toBe(phase === 'fireworks');
});
