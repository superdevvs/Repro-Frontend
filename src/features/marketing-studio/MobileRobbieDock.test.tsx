import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MobileRobbieDock } from './MobileRobbieDock';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(studio: 'social' | 'listing', blocked = false) {
  const submit = vi.fn();
  function Demo() {
    const [draft, write] = useState('');
    return <MobileRobbieDock studio={studio} draft={draft} write={write} onSubmit={submit}
      listing="17 / A" blocked={blocked} />;
  }
  render(<MemoryRouter><Demo /></MemoryRouter>);
  return submit;
}

const trigger = () => screen.getByRole('button', { name: 'Edit with Robbie' });
const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const open = () => {
  fireEvent.click(trigger());
  return screen.getByRole('textbox');
};

it.each(['social', 'listing'] as const)('opens %s from the center and compacts at five empty seconds', studio => {
  const submit = setup(studio);
  const control = trigger();
  expect(control).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('textbox')).toBeNull();
  const social = screen.getByRole('link', { name: 'Social Media Studio' });
  const print = screen.getByRole('link', { name: 'Print Studio' });
  expect(social).toHaveAttribute('href', '/marketing-studio/social?view=home&listing=17%20%2F%20A');
  expect(print).toHaveAttribute('href', '/marketing-studio/print?listing=17%20%2F%20A');
  expect(social.nextElementSibling).toContainElement(control);
  expect(print.previousElementSibling).toContainElement(control);
  const field = open();
  expect(field).toHaveFocus();
  expect(field).toHaveAttribute('maxlength', studio === 'social' ? '1800' : '1200');
  tick(4999);
  expect(control).toHaveAttribute('aria-expanded', 'true');
  tick(1);
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(control).toHaveFocus();
  expect(submit).not.toHaveBeenCalled();
});

it('protects composed text and drafts, restarting the timer only when cleared', () => {
  setup('social');
  const field = open();
  tick(4000);
  fireEvent.compositionStart(field);
  tick(5100);
  expect(field).toHaveFocus();
  fireEvent.change(field, { target: { value: 'A sunny tour' } });
  fireEvent.compositionEnd(field);
  tick(12000);
  expect(field).toHaveFocus();
  fireEvent.keyDown(field, { key: 'Escape' });
  expect(open()).toHaveValue('A sunny tour');
  fireEvent.pointerDown(document.body);
  expect(trigger()).toBeInTheDocument();
  expect(open()).toHaveValue('A sunny tour');
  fireEvent.change(field, { target: { value: '' } });
  tick(4999);
  expect(field).toHaveFocus();
  tick(1);
  expect(trigger()).toHaveAttribute('aria-expanded', 'false');
});

it('does not send an empty or blocked edit, even via keyboard submit', () => {
  const submit = setup('listing', true);
  const field = open();
  fireEvent.change(field, { target: { value: 'Dusk' } });
  expect(screen.getByRole('button', { name: 'Review your edit' })).toBeDisabled();
  fireEvent.submit(screen.getByRole('form'));
  expect(submit).not.toHaveBeenCalled();
});

it('tracks the keyboard as the visual viewport scrolls and removes its inset when closed', () => {
  const viewport = Object.assign(new EventTarget(), { offsetTop: 0, height: window.innerHeight - 312 });
  vi.stubGlobal('visualViewport', viewport);
  const submit = setup('social');
  const dock = screen.getByRole('navigation');
  const field = open();
  expect(dock.style.getPropertyValue('--keyboard')).toBe('312px');
  viewport.offsetTop = 96;
  viewport.dispatchEvent(new Event('scroll'));
  expect(dock.style.getPropertyValue('--keyboard')).toBe('216px');
  fireEvent.submit(screen.getByRole('form'));
  expect(submit).not.toHaveBeenCalled();
  fireEvent.change(field, { target: { value: 'A Reel' } });
  fireEvent.click(screen.getByRole('button', { name: 'Start with Robbie' }));
  expect(submit).toHaveBeenCalledOnce();
  expect(dock.style.getPropertyValue('--keyboard')).toBe('');
  viewport.dispatchEvent(new Event('resize'));
  expect(dock.style.getPropertyValue('--keyboard')).toBe('');
});
