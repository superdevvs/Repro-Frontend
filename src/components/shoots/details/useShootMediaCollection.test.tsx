import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useShootMediaCollection } from './useShootMediaCollection';

const ready = { shootId: '156', status: 'ready', editedCount: 55, canReviewDelivery: true, isClient: false };

describe('useShootMediaCollection', () => {
  it('opens Edited for staff reviewing a ready shoot with edits', () => {
    const { result } = renderHook(() => useShootMediaCollection(ready));
    expect(result.current[0]).toBe('edited');
  });

  it.each([
    { status: 'editing' },
    { editedCount: 0 },
    { canReviewDelivery: false },
    { requested: 'uploaded' as const },
  ])('opens Raw Uploads for %j', overrides => {
    const { result } = renderHook(() => useShootMediaCollection({ ...ready, ...overrides }));
    expect(result.current[0]).toBe('uploaded');
  });

  it('keeps an explicit Raw choice when the same shoot refreshes and resets for the next shoot', () => {
    const { result, rerender } = renderHook(useShootMediaCollection, { initialProps: ready });

    act(() => result.current[1]('uploaded'));
    rerender({ ...ready, status: 'delivered', editedCount: 56 });
    expect(result.current[0]).toBe('uploaded');

    rerender({ ...ready, shootId: '157' });
    expect(result.current[0]).toBe('edited');
  });

  it('clears the prior tab choice when the modal closes', () => {
    const { result, rerender } = renderHook(useShootMediaCollection, { initialProps: { ...ready, open: true } });
    act(() => result.current[1]('uploaded'));
    rerender({ ...ready, open: false });
    rerender({ ...ready, open: true });
    expect(result.current[0]).toBe('edited');
  });
});
