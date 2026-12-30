// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ReelControls } from './ReelControls';
import { beatTour } from './verticals';
import { recipes } from './recipes';
import { sourceKey, type Shot } from './reelModel';

const photo: Shot = {
  clip: 7, sec: 1, line: '', fx: 'cut', photo: true, focalX: 0.1, focalY: 0.8,
  source: { kind: 'social', id: 'room', name: 'room.jpg', duration: 5 },
};
const focus = { x: 0.5, y: 0.5, w: 0.2, h: 0.4, label: 'Chair' };
const button = (name: string) => screen.getByRole('button', { name });

function mount(shot = photo, recipe = beatTour.recipe) {
  const patchShot = vi.fn();
  const pause = vi.fn();
  const r = { ...recipe, shots: [shot, ...recipe.shots.slice(1)] };
  render(<ReelControls r={r} index={0} urls={{ [sourceKey(shot)]: 'blob:room' }} tab="Shots"
    move={vi.fn()} replace={vi.fn()} patch={vi.fn()} patchShot={patchShot} pause={pause} />);
  return { patchShot, pause };
}
function open() {
  fireEvent.click(button('Choose subject'));
  return surface();
}
function surface() {
  const area = button('Select subject area');
  vi.spyOn(area, 'getBoundingClientRect').mockReturnValue({
    left: 20, top: 10, width: 400, height: 200,
  } as DOMRect);
  return area;
}
function tap(area: HTMLElement, clientX: number, clientY: number) {
  fireEvent.pointerDown(area, { clientX, clientY });
  fireEvent.pointerUp(area, { clientX, clientY });
}

beforeEach(() => { vi.stubGlobal('PointerEvent', MouseEvent); });
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('draws in either direction on the full photo and saves one centered selection', () => {
  const { patchShot, pause } = mount();
  const area = open();
  expect(pause).toHaveBeenCalledOnce();
  expect(area.querySelector('img')?.getAttribute('src')).toBe('blob:room');
  fireEvent.pointerDown(area, { clientX: 320, clientY: 160 });
  fireEvent.pointerMove(area, { clientX: 170, clientY: 85 });
  fireEvent.pointerUp(area, { clientX: 120, clientY: 60 });
  fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Table' } });
  expect(patchShot).not.toHaveBeenCalled();
  fireEvent.click(button('Apply subject'));
  expect(patchShot).toHaveBeenCalledOnce();
  expect(patchShot.mock.calls[0][0]).toStrictEqual({
    focus: { x: 0.5, y: 0.5, w: 0.5, h: 0.5, label: 'Table' },
    focalX: undefined, focalY: undefined,
  });
});

it('keeps tap selections inside the photo and rolls back interrupted drags', () => {
  const { patchShot } = mount({ ...beatTour.recipe.shots[0], focus: undefined });
  const area = open();
  fireEvent.pointerDown(area, { clientX: 419, clientY: 11 });
  fireEvent.pointerUp(area, { clientX: 419, clientY: 11 });
  fireEvent.pointerDown(area, { clientX: 140, clientY: 100 });
  fireEvent.pointerCancel(area);
  fireEvent.click(button('Apply subject'));
  expect(patchShot.mock.calls[0][0].focus).toEqual({ x: 0.875, y: 0.15, w: 0.25, h: 0.3, label: 'Feature' });
});

it('traces normalized points, previews edges, undoes the last point and computes exact bounds', () => {
  const { patchShot } = mount();
  const area = open();
  fireEvent.click(button('Trace outline'));
  tap(area, 120, 60);
  tap(area, 320, 60);
  expect(area.querySelectorAll('svg circle')).toHaveLength(2);
  expect(area.querySelector('polyline')).toBeTruthy();
  expect(button('Apply subject').hasAttribute('disabled')).toBe(true);
  tap(area, 420, 210);
  fireEvent.click(button('Undo point'));
  expect(button('Apply subject').hasAttribute('disabled')).toBe(true);
  tap(area, 220, 160);
  fireEvent.click(button('Apply subject'));
  expect(patchShot.mock.calls[0][0].focus).toEqual({
    x: 0.5, y: 0.5, w: 0.5, h: 0.5, label: 'Feature',
    outline: [0.25, 0.25, 0.75, 0.25, 0.5, 0.75],
  });
});

it('preserves a saved contour and its original bounds on tool and label changes', () => {
  const existing = { ...focus, outline: [0.44, 0.45, 0.56, 0.45, 0.5, 0.6] };
  const { patchShot } = mount({ ...photo, focus: existing });
  fireEvent.click(button('Change subject'));
  expect(surface().querySelectorAll('svg circle')).toHaveLength(3);
  fireEvent.click(button('Box'));
  fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Lamp' } });
  fireEvent.click(button('Apply subject'));
  expect(patchShot.mock.calls[0][0].focus).toEqual({ ...existing, label: 'Lamp' });
});

it('limits manual outlines to 64 vertices and clears only the draft', () => {
  const { patchShot } = mount();
  const area = open();
  fireEvent.click(button('Trace outline'));
  for (let i = 0; i < 65; i++) {
    const angle = i * Math.PI / 32;
    tap(area, 220 + Math.cos(angle) * 150, 110 + Math.sin(angle) * 80);
  }
  expect(area.querySelectorAll('svg circle')).toHaveLength(64);
  expect(button('Apply subject').hasAttribute('disabled')).toBe(false);
  fireEvent.click(button('Clear'));
  expect(button('Apply subject').hasAttribute('disabled')).toBe(true);
  expect(patchShot).not.toHaveBeenCalled();
});

it('keeps the previous subject on cancel and clears it on Camera only', () => {
  const { patchShot } = mount({ ...photo, focus });
  expect(screen.getByText('Chair')).toBeTruthy();
  fireEvent.click(button('Change subject'));
  fireEvent.keyDown(button('Select subject area'), { key: 'ArrowRight' });
  fireEvent.click(button('Cancel'));
  expect(patchShot).not.toHaveBeenCalled();
  fireEvent.click(button('Camera only'));
  expect(patchShot.mock.calls[0][0]).toStrictEqual({ focus: undefined });
});

it('offers the subject picker only for Beat tour stills', () => {
  mount({ ...photo, photo: undefined });
  expect(screen.queryByLabelText('Choose subject')).toBeNull();
  cleanup();
  mount(photo, recipes[0]);
  expect(screen.queryByLabelText('Choose subject')).toBeNull();
});
