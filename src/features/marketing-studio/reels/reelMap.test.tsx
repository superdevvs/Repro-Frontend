// @vitest-environment jsdom
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { V4Workspace } from '@/components/studio/v4/types';
import { studioWorkspaceService } from '@/services/studioWorkspaceService';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import { useReelMap } from './useReelMap';
import { ReelMapDialog } from './ReelMapDialog';
import { diagramKey, mapMaster, normalizedPoint, routeAfterEdit, type ReelMap } from './reelMap';
import { filmCard } from './verticals';
import { asTemplate, validRecipe, type Recipe } from './reelModel';

vi.mock('@/services/api', () => ({ apiClient: {} }));
const source = { kind: 'generated' as const, workspace: 'order', id: 'clip', name: 'One tour', duration: 30 };
const base = filmCard(1111).recipe;
const recipe: Recipe = { ...base, shots: base.shots.map((shot, i) => ({ ...shot, source, trim: i * 5 })) };
const floorplan: ReelMap = {
  shootId: 24,
  fileId: 99,
  reviewed: true,
  points: recipe.shots.map((_, i) => ({ x: i / 6, y: 0.7 })),
};
const saved = { ...recipe, floorplan };
const job = {
  id: 'order',
  status: 'completed',
  media: [{ shootId: 24 }],
  videoFiles: { clips: { clip: 'signed' } },
  config: { timeline: { continuousReel: { templateId: 1111, floorplanMediaId: 'file:99' } } },
} as unknown as V4Workspace;
const signal = new AbortController().signal;
const check = () => signal;
const urls = {};
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('accepts only reviewed normalized positions for a single generated layout order', () => {
  expect(validRecipe(saved)).toBe(true);
  expect(mapMaster({ ...saved, id: 1114 })).toBe(source);
  expect(validRecipe({ ...saved, id: 1112 })).toBe(false);
  expect(validRecipe({ ...saved, shots: [saved.shots[0], null, ...saved.shots.slice(2)] })).toBe(false);
  for (const changes of [
    { reviewed: false },
    { points: floorplan.points.slice(1) },
    { fileId: -1 },
    { points: floorplan.points.map(() => ({ x: 1.01, y: 0.5 })) },
  ])
    expect(validRecipe({ ...saved, floorplan: { ...floorplan, ...changes } })).toBe(false);
  expect(asTemplate(saved, 'Template').floorplan).toBeUndefined();
  expect(normalizedPoint(23, 68, { left: 3, top: 8, width: 100, height: 80 })).toEqual({ x: 0.2, y: 0.75 });
});

it('keeps points with edits, reordering, duplicate scenes and deletion, and drops them for new footage', () => {
  const shots = [...saved.shots].reverse();
  const moved = routeAfterEdit(saved, { ...saved, shots });
  expect(moved.floorplan.points).toEqual([...floorplan.points].reverse());
  const copy = routeAfterEdit(saved, { ...saved, shots: [...saved.shots, { ...saved.shots[1] }] });
  expect(copy.floorplan.points.at(-1)).toEqual(floorplan.points[1]);
  expect(routeAfterEdit(saved, { ...saved, shots: saved.shots.slice(1) }).floorplan.points).toEqual(
    floorplan.points.slice(1),
  );
  const edits = saved.shots.map((s) => ({ ...s, sec: 3 }));
  expect(routeAfterEdit(saved, { ...saved, shots: edits }).floorplan).toEqual(floorplan);
  edits[1].source = { ...source, workspace: 'another' };
  expect(routeAfterEdit(saved, { ...saved, shots: edits }).floorplan).toBeUndefined();
});

it('opens only the authorized diagram on reload and releases it when switching away', async () => {
  const order = vi.spyOn(studioWorkspaceService, 'get').mockResolvedValue(job);
  const diagram = vi
    .spyOn(studioVideoService, 'reelDiagram')
    .mockResolvedValue(new Blob(['demo'], { type: 'image/png' }));
  const revoke = vi.fn();
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:diagram', revokeObjectURL: revoke });
  vi.stubGlobal(
    'Image',
    class {
      decode = () => Promise.resolve();
    },
  );
  const loaded = JSON.parse(JSON.stringify(saved)) as Recipe;
  const { result, rerender } = renderHook((item: Recipe) => useReelMap(item, false, check, urls), {
    initialProps: recipe,
  });
  expect(order).not.toHaveBeenCalled();
  rerender(loaded);
  await waitFor(() => expect(result.current.urls[diagramKey(floorplan)]).toBe('blob:diagram'));
  expect(diagram).toHaveBeenCalledWith(24, 99, expect.any(AbortSignal));
  expect(JSON.stringify(loaded)).not.toContain('blob:');
  rerender(recipe);
  expect(revoke).toHaveBeenCalledWith('blob:diagram');
  expect(result.current.urls).toEqual({});
});

it.each([403, 404, 422, 500])(
  'blocks a saved inset without exposing a source image on HTTP %i',
  async (status) => {
    vi.spyOn(studioWorkspaceService, 'get').mockResolvedValue(job);
    vi.spyOn(studioVideoService, 'reelDiagram').mockRejectedValue({ response: { status } });
    const { result } = renderHook(() => useReelMap(saved, false, check, urls));
    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.diagram).toBeUndefined();
    expect(result.current.urls).toEqual({});
    const apply = vi.fn();
    render(<ReelMapDialog recipe={saved} map={result.current} apply={apply} close={vi.fn()} />);
    expect(screen.queryByRole('img')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove map' }));
    expect(apply).toHaveBeenCalledWith();
  },
);
