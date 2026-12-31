import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShootData } from '@/types/shoots';
import { useShootTourPropertyEditor } from './useShootTourPropertyEditor';

const toast = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));

const request = vi.fn();
const update = vi.fn();
const saved = 'Single Family Residential';
const chosen = 'Multi-Family Residential';
const shoot = { id: '6153', editVersion: 'before', canManageBooking: true } as ShootData;
const defaults = {
  shoot,
  isAdmin: true,
  onShootUpdate: update,
  sourceTourLinks: {},
  sourcePropertyDetails: { property_type: saved, propertyType: 'residential' },
  normalizedPropertyDetails: { property_type: saved, bedrooms: 4, bathrooms: '2 and half', sqft: 1750 },
};
const patch = {
  property_details: { property_type: chosen },
  expected_edit_version: 'before',
  notify_client: false,
  notify_photographer: false,
};

beforeEach(() => {
  request.mockResolvedValue({ ok: true });
  vi.stubGlobal('fetch', request);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('Tours property type', () => {
  it.each([{ isAdmin: true }, { isAdmin: false, isRep: true }])('sends only the changed type for %j and reads the refreshed type', async role => {
    const { result, rerender } = renderHook(props => useShootTourPropertyEditor(props), { initialProps: { ...defaults, ...role } });
    expect(result.current.propertyType).toBe(saved);
    act(() => result.current.setPropertyType(chosen));
    await act(() => result.current.savePropertyDetails());
    expect(request).toHaveBeenCalledWith(expect.stringMatching(/\/api\/shoots\/6153$/), expect.objectContaining({ method: 'PATCH' }));
    expect(JSON.parse(request.mock.calls[0][1].body)).toEqual(patch);
    expect(update).toHaveBeenCalledOnce();
    rerender({ ...defaults, ...role, normalizedPropertyDetails: { ...defaults.normalizedPropertyDetails, property_type: chosen } });
    expect(result.current.savedPropertyType).toBe(chosen);
    await act(() => result.current.savePropertyDetails());
    expect(request).toHaveBeenCalledOnce();
  });

  it.each([
    { isAdmin: false, isClient: true },
    { isAdmin: false, isRep: true, shoot: { ...shoot, canManageBooking: false } },
    { isAdmin: true, unitId: 12 },
    { isAdmin: false },
  ])('does not accept property type edits for %j', async role => {
    const { result } = renderHook(() => useShootTourPropertyEditor({ ...defaults, ...role }));
    expect(result.current.canEditPropertyType).toBe(false);
    act(() => result.current.setPropertyType(chosen));
    await act(() => result.current.savePropertyDetails());
    expect(result.current.propertyType).toBe(saved);
    expect(request).not.toHaveBeenCalled();
  });

  it('preserves metric editing for clients and never echoes the type or other facts', async () => {
    const { result } = renderHook(() => useShootTourPropertyEditor({ ...defaults, isClient: true, isAdmin: false }));
    act(() => result.current.setPropertyBedrooms('3'));
    await act(() => result.current.savePropertyDetails());
    expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ bedrooms: 3 });
  });

  it('can save the type together with deliberately edited facts', async () => {
    const { result } = renderHook(() => useShootTourPropertyEditor(defaults));
    act(() => {
      result.current.setPropertyType(chosen);
      result.current.setPropertyBathrooms('2.5');
    });
    await act(() => result.current.savePropertyDetails());
    expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ ...patch, bathrooms: 2.5 });
  });

  it('keeps the original edit version and reports a stale save without claiming success', async () => {
    request.mockResolvedValueOnce({ ok: false, status: 409 });
    const { result, rerender } = renderHook(props => useShootTourPropertyEditor(props), { initialProps: defaults });
    act(() => result.current.setPropertyType(chosen));
    rerender({ ...defaults, shoot: { ...shoot, editVersion: 'after' } });
    await act(() => result.current.savePropertyDetails());
    expect(JSON.parse(request.mock.calls[0][1].body)).toEqual(patch);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive', description: expect.stringContaining('Reload') }));
    expect(update).not.toHaveBeenCalled();
  });
});
