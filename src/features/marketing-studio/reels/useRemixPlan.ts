import { useEffect, useMemo, useRef, useState } from 'react';
import type { V4Media } from '@/components/studio/v4/types';
import { workspaceSources } from '@/services/studioWorkspaceService';
import { findPreset } from '@/components/studio/v4/presets';
import type { StudioMediaItem } from '../media/types';
import { independentPhotos } from './continuous';
import { inspectPhotos, type PhotoQuality } from './photoQuality';
import type { Recipe } from './reelModel';
import { suggestPhotos } from './robbiePlan';
import { shootPhoto } from './takePhotos';
import { rememberShots, restoreShots } from './takeSetup';

type Input = { items: StudioMediaItem[]; pool: V4Media[]; explicit: boolean };
type Plan = {
  photos: V4Media[];
  directions: Record<number, string>;
  variation: number;
  restored?: boolean;
  edited?: boolean;
};

export function selectionIssue(items: StudioMediaItem[], listing?: string, needsPlan = false) {
  if (needsPlan && items.some((item) => !item.fileId || !item.shootId))
    return 'Choose photos from one listing with a matching floor plan.';
  if (listing && items.some((item) => item.fileId && item.listingId !== listing))
    return 'Choose photos from this listing, or change the listing before you start.';
  if (new Set(items.map((item) => item.shootId || 'upload')).size !== 1)
    return 'Choose photos from one listing or use only your uploads for this Reel.';
}

function asMedia(item: StudioMediaItem): V4Media {
  if (item.fileId) return shootPhoto(item);
  if (!item.file) throw Error('Choose another photo or upload the original file.');
  return {
    id: 'local:' + item.id,
    name: item.name,
    kind: 'image',
    url: item.url,
    thumbnailUrl: item.thumbnail,
  };
}

export function fromPicker(items: StudioMediaItem[], explicit = true): Input {
  return { items, explicit, pool: independentPhotos(items.map(asMedia)) };
}

// A selection for this listing is a boundary, not a loose hint. Intersect
// it with the shoot's fresh release list before loading any thumbnails.
export function selectedPhotos(
  released: StudioMediaItem[],
  selection: StudioMediaItem[],
  listing?: string,
  needsPlan = false,
) {
  if (selection.some((item) => !item.fileId))
    return !needsPlan && selection.every((item) => item.file && !item.fileId)
      ? fromPicker(selection)
      : fromPicker([]);
  const relevant = selection.filter((item) => item.fileId && (!listing || item.listingId === listing));
  if (!relevant.length) return fromPicker(released, false);
  const allowed = new Map(released.map((item) => [item.fileId, item]));
  const items = relevant.flatMap((item) => {
    const current = allowed.get(item.fileId);
    return current && current.shootId === item.shootId ? [current] : [];
  });
  return fromPicker(items);
}

export async function prepareMedia(
  photos: V4Media[],
  items: StudioMediaItem[],
  check: () => AbortSignal,
  uploads = new Map<File, V4Media>(),
) {
  const result: V4Media[] = [];
  for (const photo of photos) {
    if (!photo.id.startsWith('local:')) {
      result.push(photo);
      continue;
    }
    const file = items.find((item) => 'local:' + item.id === photo.id)?.file;
    if (!file) throw Error('Choose the original photo again.');
    if (!uploads.has(file)) {
      check().throwIfAborted();
      const uploaded = await workspaceSources.upload([file], findPreset('video-editor').workflow);
      check().throwIfAborted();
      const m = uploaded.accepted[0];
      if (!m || m.mediaType !== 'image') throw Error('Choose another photo. This upload could not be added.');
      uploads.set(file, {
        id: 'upload:' + m.id,
        mediaRef: m.mediaRef,
        name: m.filename,
        kind: 'image',
        url: m.previewUrl || m.url,
        thumbnailUrl: m.previewUrl || m.url,
      });
    }
    result.push(uploads.get(file));
  }
  return result;
}

type Args = {
  onChange: () => void;
  enabled: boolean;
  auto: boolean;
  recipe: Recipe;
  key?: string;
  released: StudioMediaItem[];
  selection: StudioMediaItem[];
  listing?: string;
  needsPlan: boolean;
};

const blank: Plan = { photos: [], directions: {}, variation: 0 };

function routeFor(recipe: Recipe, input: Input, scores: Map<string, PhotoQuality>, previous = blank, variation = 0) {
  const route = suggestPhotos(recipe.shots, input.pool, scores, previous.photos, variation, recipe.loop);
  if (!recipe.loop || route.length || !input.explicit || !input.pool.length) return route;
  // The user can deliberately reuse fewer photos than the loop's room guide.
  // Keep the opening and return linked even when filling those gaps manually.
  const count = recipe.shots.length - 1;
  const pool = input.pool;
  return recipe.shots.map((_, i) => pool[(Math.floor(((i % count) * pool.length) / count) + variation) % pool.length]);
}

export function useRemixPlan({
  enabled,
  auto,
  recipe,
  key,
  released,
  selection,
  listing,
  needsPlan,
  onChange,
}: Args) {
  const [picked, setPicked] = useState<Input>();
  const uploads = useRef(new Map<File, V4Media>());
  const automatic = useMemo(
    () => (auto ? selectedPhotos(released, selection, listing, needsPlan) : undefined),
    [auto, released, selection, listing, needsPlan],
  );
  const input = picked || automatic;
  const [result, setResult] = useState<{
    input: Input;
    plan: Plan;
    scores: Map<string, PhotoQuality>;
    undo?: Plan;
  }>();
  const current = input === result?.input ? result : undefined;
  const plan = current?.plan || blank;
  const loading = enabled && !!input?.pool.length && !current;

  useEffect(() => {
    if (!loading) return;
    const controller = new AbortController();
    const indices = recipe.shots.map((_, i) => i);
    const draft = !picked && restoreShots(key, input.pool, indices, true);
    const saved = draft && (!recipe.loop || draft.photos[0]?.id === draft.photos.at(-1)?.id) && draft;
    void inspectPhotos(input.pool, controller.signal)
      .catch(() => new Map<string, PhotoQuality>())
      .then((scores) => {
        if (controller.signal.aborted) return;
        const plan = saved
          ? { ...blank, ...saved, restored: true }
          : { ...blank, photos: routeFor(recipe, input, scores) };
        if (picked) rememberShots(key, plan.photos, plan.directions);
        setResult({ input, plan, scores });
      });
    return () => controller.abort();
  }, [input, picked, key, loading, recipe]);

  function update(next: Plan, undo?: Plan) {
    onChange();
    setResult({ ...current, plan: next, undo });
    rememberShots(key, next.photos, next.directions, next.variation);
  }

  const choices = independentPhotos([...plan.photos, ...(input?.pool ?? [])]);
  const byId = new Map(input?.items.map((item) => [asMedia(item).id, item]));
  // Reopen with Robbie's route first, retaining alternatives the user explicitly picked.
  const selected = (input?.explicit ? choices : independentPhotos(plan.photos)).flatMap(
    (p) => byId.get(p.id) || [],
  );
  return {
    ...plan,
    available: choices.length,
    used: independentPhotos(plan.photos).length,
    selected,
    loading,
    choices,
    inspected: current?.scores.size ?? 0,
    prepare: (photos: V4Media[], check: () => AbortSignal) =>
      prepareMedia(photos, input?.items || [], check, uploads.current),
    // The shared picker publishes its result to context before validating the
    // order. Keep this route intact on invalid applies and clip-only changes.
    hold: () => {
      if (current) setPicked(input);
    },
    select: (items: StudioMediaItem[]) => {
      const next = fromPicker(items);
      if (current && next.pool.length === input.pool.length && next.pool.every((p) => byId.has(p.id))) return;
      setPicked(next);
    },
    selectMedia: (photos: V4Media[]) =>
      setPicked({ pool: independentPhotos(photos), items: [], explicit: true }),
    edit: (photos: V4Media[], directions: Plan['directions']) =>
      update({ photos, directions, variation: plan.variation, edited: true }),
    regenerate: () => {
      const variation = plan.variation + 1;
      const photos = routeFor(recipe, input, current.scores, plan, variation);
      update({ ...blank, photos, variation }, plan);
    },
    undo: current?.undo ? () => update(current.undo) : undefined,
  };
}
