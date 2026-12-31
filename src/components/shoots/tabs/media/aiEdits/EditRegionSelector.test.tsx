import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { lightboxAiEdits } from '@/services/lightboxAiEdits';
import type { DetectedItem } from '@/services/lightboxAiEdits';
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
  render(<EditRegionSelector {...props} sourceKind="review" onDone={done} />);
  await loadPhoto();
  expect(lightboxAiEdits.startMask).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Auto-select sky' }));
  await screen.findByText('Automatic selection');
  expect(lightboxAiEdits.selectionSource).toHaveBeenCalledExactlyOnceWith(props.path, props.signature, [4], expect.any(AbortSignal), 'review');
  expect(lightboxAiEdits.startMask).toHaveBeenCalledExactlyOnceWith(props.path, props.tool, props.signature, undefined, [4], expect.any(AbortSignal), 'review');
  expect(lightboxAiEdits.mask).toHaveBeenCalledExactlyOnceWith(props.path, props.tool, props.signature, undefined, [4], token, expect.any(AbortSignal), 'review');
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

const bottle: DetectedItem = { label: 'Bottle', region: [[.15,.31],[.18,.31],[.18,.4],[.15,.4]] };
const cable: DetectedItem = { label: 'Loose cable', region: [[.3,.67],[.46,.69],[.46,.7],[.3,.68]] };

it('marks detected clutter for review and submits just the chosen objects', async () => {
  const detect = vi.spyOn(lightboxAiEdits, 'declutterItems').mockResolvedValue({ token, status: 'ready', items: [bottle, { ...cable, approximate: true }] });
  const done = vi.fn();
  render(<EditRegionSelector {...props} tool="declutter" sourceKind="review" required detectItemsOnOpen onDone={done} />);
  await screen.findByAltText('Source photo for area selection');
  expect(detect).not.toHaveBeenCalled();
  await loadPhoto();
  const item = await screen.findByRole('button', { name: 'Bottle', pressed: true });
  expect(detect).toHaveBeenCalledExactlyOnceWith(props.path, props.signature, undefined, [4], expect.any(AbortSignal), undefined, 'review');
  expect(document.querySelectorAll('.ai-detected-polygon[data-selected=true]')).toHaveLength(2);
  expect(document.querySelectorAll('svg polygon')).toHaveLength(2);
  const estimate = screen.getByRole('button', { name: 'Loose cable' });
  expect(estimate).toHaveAccessibleDescription(/approximate outline.*trace around it manually/i);
  expect(estimate).toHaveTextContent('Approx.');
  expect(item).not.toHaveAttribute('aria-description');
  expect(document.querySelector('.ai-detected-polygon[data-approximate=true] title')).toHaveTextContent('Loose cable');
  await userEvent.click(item);
  expect(item).toHaveAttribute('aria-pressed', 'false');
  await userEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(done).toHaveBeenCalledWith([cable.region], undefined);
});

it('keeps hand-marking available if no loose objects are found', async () => {
  const detect = vi.spyOn(lightboxAiEdits, 'declutterItems').mockResolvedValue({ token, status: 'ready', items: [] });
  render(<EditRegionSelector {...props} tool="declutter" required onDone={vi.fn()} />);
  await loadPhoto();
  expect(detect).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Auto-select items' }));
  await screen.findByText(/No loose objects found/);
  expect(screen.getByRole('button', { name: 'Rectangle' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
});

it('offers manual marking after a provider error and lets the editor finish a mark during a retry', async () => {
  const message = 'Item detection is temporarily unavailable. Mark the items manually or try again.';
  const detect = vi.spyOn(lightboxAiEdits, 'declutterItems')
    .mockRejectedValueOnce({ response: { status: 503, data: { message } } })
    .mockImplementationOnce(() => new Promise(() => {}));
  const done = vi.fn();
  render(<EditRegionSelector {...props} tool="declutter" required detectItemsOnOpen onDone={done} />);
  await loadPhoto();
  await screen.findByText(message);
  await userEvent.click(screen.getByRole('button', { name: 'Auto-select items' }));
  expect(detect).toHaveBeenCalledTimes(2);
  await userEvent.click(screen.getByText('Enter rectangle coordinates'));
  for (const [label, value] of Object.entries({ Left: '10', Top: '10', Width: '40', Height: '30' })) {
    await userEvent.type(screen.getByLabelText(label + ' %'), value);
  }
  await userEvent.click(screen.getByRole('button', { name: 'Add rectangle' }));
  await userEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(done).toHaveBeenCalledWith([[[.1,.1],[.5,.1],[.5,.4],[.1,.4]]], undefined);
});
