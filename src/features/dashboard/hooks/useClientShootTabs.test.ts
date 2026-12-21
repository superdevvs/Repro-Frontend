import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { hasPendingVisit, useClientShootTabs } from './useClientShootTabs';

it.each([
  [false, 0, 3, 'upcoming'],
  [true, 0, 0, 'upcoming'],
  [true, 1, 3, 'upcoming'],
  [true, 0, 3, 'completed'],
] as const)('ready %s, scheduled %i and delivered %i defaults to %s', (ready, scheduled, delivered, expected) => {
  const { result } = renderHook(() => useClientShootTabs(ready, scheduled, delivered));
  expect(result.current.clientShootsTab).toBe(expected);
  expect(result.current.showDelivered).toBe(expected === 'completed');
});

it('follows loaded counts until the client picks a tab', () => {
  const { result, rerender } = renderHook((count: number) => useClientShootTabs(true, 0, count), { initialProps: 0 });
  rerender(1);
  expect(result.current.clientShootsTab).toBe('completed');
  act(() => result.current.setClientShootsTab('upcoming'));
  rerender(2);
  expect(result.current.clientShootsTab).toBe('upcoming');
  act(() => result.current.setClientShootsTab('hold'));
  rerender(3);
  expect(result.current.clientShootsTab).toBe('hold');
});

it('recognizes future visits on a partially delivered booking', () => {
  const now = Date.parse('2026-12-18T09:00:00Z');
  const visit = { id: 2, name: 'Video', workflowStatus: 'scheduled', scheduledAt: '2026-12-19T14:00:00Z' };
  expect(hasPendingVisit({ serviceItems: [visit] }, now)).toBe(true);
  expect(hasPendingVisit({ serviceItems: [{ ...visit, workflowStatus: 'cancelled' }] }, now)).toBe(false);
  expect(hasPendingVisit({ serviceItems: [visit] }, now + 172800000)).toBe(false);
});
