// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { VideoRobbie } from './VideoRobbie';
import { useVideoRobbie } from './useVideoRobbie';

const pause = vi.fn();
const undo = vi.fn();
const plan = vi.fn();
const edit = vi.fn();

function Harness({ portrait = true, disabled = false }) {
  const panel = useVideoRobbie(portrait);
  const [value, change] = useState({});
  return (
    <>
      <button {...panel.button}>Robbie</button>
      <button onClick={() => change({})}>Manual edit</button>
      <VideoRobbie
        panel={panel}
        draftKey="draft"
        seconds={4}
        canUndo={true}
        scene={1}
        count={5}
        state={value}
        pause={pause}
        undo={undo}
        plan={plan}
        disabled={disabled}
        edit={(text) => {
          const result = edit(text);
          if (result?.after) change(result.after);
          return result;
        }}
      />
    </>
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  sessionStorage.clear();
});

const button = (name: string) => screen.getByRole('button', { name });
const input = () => screen.getByRole('textbox', { name: 'Edit with Robbie' }) as HTMLTextAreaElement;
const type = (value: string) => fireEvent.change(input(), { target: { value } });
const enter = () => fireEvent.keyDown(input(), { key: 'Enter' });

it('keeps an unsent draft when switching between the open portrait rail and a landscape popup', () => {
  const { rerender } = render(<Harness />);
  expect(screen.getByRole('complementary')).toBeTruthy();
  type('Make this scene 4 seconds');
  rerender(<Harness portrait={false} />);
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(button('Robbie'));
  expect(document.activeElement).toBe(input());
  expect(input().value).toBe('Make this scene 4 seconds');
  fireEvent.keyDown(input(), { key: 'Escape' });
  expect(document.activeElement).toBe(button('Robbie'));
  rerender(<Harness />);
  expect(input().value).toBe('Make this scene 4 seconds');
  fireEvent.click(button('Close Robbie'));
  expect(screen.queryByRole('textbox')).toBeNull();
  fireEvent.click(button('Robbie'));
  expect(input().value).toBe('Make this scene 4 seconds');
  expect(edit).not.toHaveBeenCalled();
});

it('offers a different duration for a four-second scene and leaves a typed draft intact', () => {
  edit.mockReturnValue({ message: 'Shortened scene 2', after: {} });
  render(<Harness />);
  type('Move captions to the top');
  fireEvent.click(button('Make this scene 3 seconds'));
  expect(edit).toHaveBeenCalledWith('Make this scene 3 seconds');
  expect(input().value).toBe('Move captions to the top');
});

it('opens on demand on phones and dismisses outside without losing text', () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  render(<Harness />);
  expect(screen.queryByRole('textbox')).toBeNull();
  fireEvent.click(button('Robbie'));
  expect(screen.getByRole('dialog')).toBeTruthy();
  type('Set a caption');
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole('textbox')).toBeNull();
  fireEvent.click(button('Robbie'));
  expect(input().value).toBe('Set a caption');
});

it('submits once with Enter and only offers direct undo while that change is current', () => {
  edit.mockReturnValue({ message: 'Updated scene 2', after: {} });
  render(<Harness />);
  type('Change the caption to Welcome home');
  fireEvent.keyDown(input(), { key: 'Enter', shiftKey: true });
  fireEvent.keyDown(input(), { key: 'Enter', isComposing: true });
  expect(edit).not.toHaveBeenCalled();
  enter();
  expect(edit).toHaveBeenCalledTimes(1);
  expect(pause).toHaveBeenCalled();
  expect(input().value).toBe('');
  expect(screen.getByText('Updated scene 2')).toBeTruthy();
  fireEvent.click(button('Undo Robbie edit'));
  expect(undo).toHaveBeenCalledOnce();
  fireEvent.click(button('Manual edit'));
  expect(screen.queryByText('Undo change')).toBeNull();
});

it('waits for explicit planner handoff and preserves invalid instructions for correction', () => {
  const { rerender } = render(<Harness />);
  type('Give the reel a new story');
  fireEvent.click(button('Send to Robbie'));
  expect(plan).not.toHaveBeenCalled();
  expect(input().value).toBe('Give the reel a new story');
  fireEvent.click(button('Open planner'));
  expect(plan).toHaveBeenCalledWith('Give the reel a new story');
  edit.mockReturnValue({ error: 'Outside the time limit' });
  type('Set scene 2 to 100 seconds');
  enter();
  expect(screen.getByText('Outside the time limit')).toBeTruthy();
  expect(input().value).toBe('Set scene 2 to 100 seconds');
  rerender(<Harness disabled />);
  expect(input().disabled).toBe(true);
  fireEvent.click(button('Send to Robbie'));
  expect(edit).toHaveBeenCalledTimes(2);
});
