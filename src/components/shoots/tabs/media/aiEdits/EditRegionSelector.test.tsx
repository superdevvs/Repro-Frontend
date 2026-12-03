import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { lightboxAiEdits } from '@/services/lightboxAiEdits';
import { EditRegionSelector } from './EditRegionSelector';

const props = { tool: 'sky-replacement' as const, path: '/shoots/12/files/4/ai-edits', signature: 'a'.repeat(64),
  parentId: undefined, stack: [4], regions: [], required: false, onCancel: vi.fn(), onRefresh: vi.fn() };
const token = 'b'.repeat(64);
beforeEach(() => {
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:private') });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  vi.spyOn(lightboxAiEdits, 'selectionSource').mockResolvedValue(new Blob(['photo']));
  vi.spyOn(lightboxAiEdits, 'startMask').mockResolvedValue(token);
  vi.spyOn(lightboxAiEdits, 'mask').mockResolvedValue(new Blob(['mask']));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function loadPhoto() {
  const image = await screen.findByAltText('Source photo for area selection');
  Object.defineProperties(image, { naturalWidth: { value: 800 }, naturalHeight: { value: 600 } });
  fireEvent.load(image);
}

it('selects sky only on request and submits the cached mask together with a hand-drawn area', async () => {
  const done = vi.fn();
  render(<EditRegionSelector {...props} onDone={done} />);
  await loadPhoto();
  expect(lightboxAiEdits.startMask).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Auto-select sky' }));
  await screen.findByText('Automatic selection');
  expect(lightboxAiEdits.startMask).toHaveBeenCalledExactlyOnceWith(props.path, props.tool, props.signature, undefined, [4], expect.any(AbortSignal));
  expect(document.querySelector('svg mask image')).toHaveAttribute('href', 'blob:private');
  await userEvent.click(screen.getByText('Enter rectangle coordinates'));
  for (const [label, value] of Object.entries({ Left: '10', Top: '10', Width: '40', Height: '30' })) {
    await userEvent.type(screen.getByLabelText(label + ' %'), value);
  }
  await userEvent.click(screen.getByRole('button', { name: 'Add rectangle' }));
  expect(document.querySelectorAll('svg mask polygon')).toHaveLength(1);
  await userEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(done).toHaveBeenCalledWith([[[.1, .1], [.5, .1], [.5, .4], [.1, .4]]], token);
});

it('reopens a saved grass selection with a read-only fetch and can clear it', async () => {
  const done = vi.fn();
  render(<EditRegionSelector {...props} tool="green-grass" autoMask={token} onDone={done} />);
  await loadPhoto();
  await screen.findByText('Automatic selection');
  expect(lightboxAiEdits.startMask).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
  await userEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(done).toHaveBeenCalledWith([], undefined);
});
