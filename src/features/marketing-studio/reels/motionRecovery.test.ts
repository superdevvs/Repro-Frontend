// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { createMotion } from './motion';
import { sourceKey } from './reelModel';
import { allRecipes } from './verticals';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function stalled() {
  vi.useFakeTimers();
  const recipe = { ...allRecipes[0], shots: allRecipes[0].shots.slice(0, 1) };
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'getContext', {value: () => ({scale: vi.fn()})});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(function (this: HTMLMediaElement) {
    Object.defineProperties(this, {
      readyState: { configurable:true, value: 2 },
      videoWidth: { configurable:true, value: 360 },
      duration: { configurable:true, value: 5 },
      seeking: { configurable:true, value: load.mock.calls.length === 1 },
    });
  });
  const stage = createMotion(canvas, { [sourceKey(recipe.shots[0])]: '/sample.mp4' });
  return { recipe, stage, load };
}

it('recovers a stalled video seek with one decoder reload', async () => {
  const { recipe, stage, load } = stalled();
  const result = stage.ready(recipe, 0);
  await vi.advanceTimersByTimeAsync(2401);
  expect(await result).toBe(true);
  expect(load).toHaveBeenCalledTimes(2);
  stage.dispose();
});

it('never restarts a decoder after playback has stopped', async () => {
  const { recipe, stage, load } = stalled();
  const result = stage.ready(recipe, 0);
  stage.stop();
  await vi.advanceTimersByTimeAsync(2401);
  expect(await result).toBe(false);
  expect(load).toHaveBeenCalledTimes(1);
  stage.dispose();
});

it('only retries the latest overlapping seek', async () => {
  const { recipe, stage, load } = stalled();
  const old = stage.ready(recipe, 0);
  const latest = stage.ready(recipe, 1.4);
  await vi.advanceTimersByTimeAsync(2401);
  expect(await old).toBe(false);
  expect(await latest).toBe(true);
  expect(load).toHaveBeenCalledTimes(2);
  stage.dispose();
});
