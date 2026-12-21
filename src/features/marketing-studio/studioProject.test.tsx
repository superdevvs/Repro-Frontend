import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';
import { apiClient } from '@/services/api';
import { useStudioProject } from './studioProject';
import { type Layer, drawLayers, makeLayer, stroke } from './layers';
import { LayerPanel } from './LayerEditor';
import { useLayers } from './useLayers';
import { useState } from 'react';

vi.mock('@/services/api', () => ({ apiClient: { post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));
const post = vi.mocked(apiClient.post);
const response = (data: unknown) => Promise.resolve({ data });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  localStorage.clear();
});

function Example() {
  const studio = useStudioProject('print');
  return (
    <>
      <button
        onClick={() => {
          studio.accept('b');
          studio.accept('a');
          studio.accept('a');
        }}
      >
        Accept
      </button>
      <button onClick={() => studio.discard('a')}>Discard</button>
      <button disabled={studio.busy} onClick={() => void studio.save('House', { title: 'Hello' }, 'draft')}>
        Draft
      </button>
      <span>{studio.pending ? 'Pending' : 'Ready'}</span>
      {studio.dialog}
    </>
  );
}
const quote = {
  amount_cents: 180,
  available_cents: 1000,
  remaining_cents: 820,
  quote_id: 'one',
  can_save: true,
};
it('reviews only the combined total, bundles accepted edits and sends no new edits on a second save', async () => {
  post
    .mockImplementationOnce(() => response(quote))
    .mockImplementationOnce(() => response({ version: 1, amount_cents: 180 }))
    .mockImplementationOnce(() => response({ ...quote, quote_id: 'two', amount_cents: 0 }))
    .mockImplementationOnce(() => response({ version: 2, amount_cents: 0 }));
  render(<Example />);
  click('Accept');
  click('Draft');
  await screen.findByText('Save draft · $1.80');
  expect(post.mock.calls).toHaveLength(1);
  expect(document.body.textContent).not.toMatch(/API|cost|minimum|10×|provider|token/i);
  expect(post.mock.calls[0][1]).toMatchObject({ edit_ids: ['a', 'b'], version: 0 });
  click('Save draft · $1.80');
  await screen.findByText('Ready');
  expect(post.mock.calls[1][1]).toMatchObject({
    edit_ids: ['a', 'b'],
    mode: 'draft',
    quote_id: 'one',
    version: 0,
  });
  click('Draft');
  await waitFor(() => expect(post.mock.calls).toHaveLength(4));
  expect(post.mock.calls[3][1]).toMatchObject({ edit_ids: [], version: 1, quote_id: 'two' });
});
it('keeps unconfirmed work pending and never submits a charge on dismissal or insufficient funds', async () => {
  post
    .mockImplementationOnce(() => response(quote))
    .mockImplementationOnce(() => response({ ...quote, can_save: false }));
  render(<Example />);
  click('Accept');
  click('Discard');
  click('Draft');
  await screen.findByText('Keep editing');
  click('Keep editing');
  await waitFor(() => expect(screen.getByText('Draft').hasAttribute('disabled')).toBe(false));
  click('Draft');
  await screen.findByText(/need more editing credit/);
  expect(screen.queryByText('Save draft · $1.80')).toBeNull();
  expect(
    post.mock.calls.every(
      ([url, body]) =>
        url.endsWith('/quote') && JSON.stringify((body as { edit_ids: string[] }).edit_ids) === '["b"]',
    ),
  ).toBe(true);
  expect(screen.getByText('Pending')).toBeTruthy();
});
it('replays an uncertain save with the same idempotency key and no second quote', async () => {
  post
    .mockImplementationOnce(() => response(quote))
    .mockRejectedValueOnce(Error('private provider error'))
    .mockImplementationOnce(() => response({ version: 1, amount_cents: 180 }));
  render(<Example />);
  click('Accept');
  click('Draft');
  await screen.findByText('Save draft · $1.80');
  click('Save draft · $1.80');
  await screen.findByText('Save needs attention');
  expect(document.body.textContent).not.toContain('provider');
  click('Keep editing');
  click('Draft');
  await screen.findByText('Ready');
  expect(post.mock.calls).toHaveLength(3);
  expect(post.mock.calls[2][1]).toEqual(post.mock.calls[1][1]);
});
it.each([
  {},
  { version: 2, amount_cents: 180 },
  { version: 1, amount_cents: 360 },
  { version: 1, amount_cents: 180, project_id: 'different' },
])('keeps the confirmed request available after an invalid receipt %o', async (receipt) => {
  post
    .mockImplementationOnce(() => response(quote))
    .mockImplementationOnce(() => response(receipt))
    .mockImplementationOnce(() => response({ version: 1, amount_cents: 180 }));
  render(<Example />);
  click('Accept');
  click('Draft');
  await screen.findByText('Save draft · $1.80');
  click('Save draft · $1.80');
  await screen.findByText('Save needs attention');
  expect(screen.getByText('Pending')).toBeTruthy();
  click('Keep editing');
  click('Draft');
  await screen.findByText('Ready');
  expect(post.mock.calls[2][1]).toEqual(post.mock.calls[1][1]);
});
it('does not send a save after the signed-in client changes', async () => {
  localStorage.setItem('authToken', 'test-one');
  render(<Example />);
  localStorage.setItem('authToken', 'test-two');
  click('Draft');
  await screen.findByText('Save needs attention');
  expect(post).not.toHaveBeenCalled();
});
it('converts pen strokes to movable layers and skips hidden content when rendering', () => {
  const path = stroke([
    [0.2, 0.4],
    [0.4, 0.3],
    [0.7, 0.5],
  ]);
  expect(path.points[0][0]).toBe(0);
  const text = makeLayer('text', { text: 'For sale' }),
    hidden = makeLayer('badge', { hidden: true });
  const ctx = {
    canvas: { width: 1080 },
    globalAlpha: 1,
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fillText: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
  };
  drawLayers(ctx as unknown as CanvasRenderingContext2D, [path, hidden, text], 1080, 1350);
  expect(ctx.fillText).toHaveBeenCalledTimes(1);
  expect(ctx.fillText.mock.calls[0][0]).toEqual('For sale');
  expect(ctx.stroke).toHaveBeenCalledOnce();
  expect(ctx.restore).toHaveBeenCalledTimes(2);
});
it('creates, edits, duplicates, locks and deletes individual layers', () => {
  function Panel() {
    const [items, set] = useState<Layer[]>([]);
    const tools = useLayers(items, set);
    return <LayerPanel tools={tools} />;
  }
  render(<Panel />);
  click('Badge');
  fireEvent.change(screen.getByLabelText('Layer text'), { target: { value: 'Tour today' } });
  click('Duplicate layer');
  expect(screen.getAllByRole('button', { name: 'Tour today' })).toHaveLength(2);
  fireEvent.click(screen.getAllByLabelText('Lock layer')[0]);
  expect(screen.getByLabelText('Layer text').matches(':disabled')).toBe(true);
  click('Unlock layer');
  click('Delete layer');
  expect(screen.getAllByRole('button', { name: 'Tour today' })).toHaveLength(1);
});
