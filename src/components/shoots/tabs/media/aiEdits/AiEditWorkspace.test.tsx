import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MediaFile } from '@/hooks/useShootFiles';
import { editLabels, lightboxAiEdits, type EditCatalog, type EditJob } from '@/services/lightboxAiEdits';
import { MediaViewer } from '../MediaViewer';

const auth = vi.hoisted(() => ({ role: 'admin' }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 7, role: auth.role }, role: auth.role }) }));
vi.mock('@/services/api', () => ({ getApiHeaders: () => ({}), getImpersonatedUserId: () => null, apiClient: { get: vi.fn(async () => ({ data: { data: {} } })) } }));
vi.mock('framer-motion', async original => ({ ...await original<typeof import('framer-motion')>(), useReducedMotion: () => true }));

const source: MediaFile = { id: '13', filename: 'photo.CR3', shoot_id: 12, fileType: 'image/x-canon-cr3', media_type: 'raw', content_version: 2, width: 6000, height: 4000, web_path: '/web.jpg', web_url: '/web.jpg' };
const base = { isOpen: true, onClose: vi.fn(), files: [source], currentIndex: 0, sourceTab: 'uploaded' as const,
  stackFileIds: [12, 13, 14], onIndexChange: vi.fn(), getImageUrl: () => '/web.jpg', canInteractSingleMedia: true, isAdmin: true };
const path = '/shoots/12/files/13/ai-edits';
const edited = { ...source, filename: 'exterior.jpg', media_type: 'edited', fileType: 'image/jpeg', workflowStage: 'completed' };
const editedProps = { ...base, files: [edited], stackFileIds: undefined, sourceTab: 'edited' as const };
const ready: EditJob = { id: 6, shoot_file_id: 13, tool: 'sky-replacement', source_version: 2, source_signature: 'group', parent_id: null, settings: { sky: 'CLEAR' },
  lineage: ['sky-replacement'], status: 'ready', width: 2048, height: 1365, current_version: 2, can_undo: false, has_preview: true, has_download: true, has_original: true, expires_at: '2027-01-01' };
let catalog: EditCatalog;
function show() { return render(<MediaViewer {...base} />); }
async function openTab() { await userEvent.click(await screen.findByRole('tab', { name: 'AI edits' })); }
async function openReview() {
  await userEvent.click(await screen.findByRole('button', { name: 'View edited' }));
  const image = await screen.findByAltText('Sky replacement preview'); fireEvent.load(image);
  return screen.getByRole('region', { name: 'Review AI edit' });
}
beforeEach(() => {
  auth.role = 'admin';
  catalog = { source: { kind: 'raw', version: 2, signature: 'group', width: 6000, height: 4000 }, destination: 'versions', jobs: [],
    scene: { scene: 'exterior', status: 'ready', tools: ['sky-replacement', 'green-grass', 'twilight', 'golden-hour'], suggestions: ['sky-replacement', 'green-grass', 'twilight', 'golden-hour'] },
    tools: (Object.entries(editLabels) as [keyof typeof editLabels, string][]).map(([id, label]) => ({ id, label, enabled: true, remaining: id === 'twilight' ? 0 : 3, limit: 3, resets_at: null })) };
  vi.spyOn(lightboxAiEdits, 'catalog').mockImplementation(async () => structuredClone(catalog));
  vi.spyOn(lightboxAiEdits, 'start').mockImplementation(async () => { const job: EditJob = { ...ready, status: 'queued', has_preview: false }; catalog.jobs = [job]; return job; });
  vi.spyOn(lightboxAiEdits, 'image').mockResolvedValue(new Blob(['pixels']));
  vi.spyOn(lightboxAiEdits, 'selectionSource').mockResolvedValue(new Blob(['neutral']));
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ data: [] }) })));
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() });
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:private-preview') });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Lightbox AI edits', () => {
  it('lets reps review and download private edits of released photos without publishing to the gallery', async () => {
    auth.role = 'salesRep';
    catalog.jobs = [{ ...ready, can_undo: true }];
    catalog.source.kind = 'delivered';
    catalog.destination = 'gallery';
    const delivered = { ...source, filename: 'delivered.jpg', media_type: 'edited', fileType: 'image/jpeg' };
    render(<MediaViewer {...base} files={[delivered]} isAdmin={false} sourceTab="edited" />);
    const review = within(await openReview());
    expect(review.getByRole('button', { name: 'Download edited photo' })).toBeVisible();
    expect(review.queryByRole('button', { name: /Publish to gallery|Undo publish|Save to Versions/i })).toBeNull();
    expect(review.queryByRole('checkbox')).toBeNull();
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
  });

  it('locks a video deep link during beta without blocking an explicit photo preview', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-27T12:00:00Z'));
    catalog.scene.tools.push('holiday');
    render(<MediaViewer {...base} openAiEdits="holiday-video" />);
    expect(await screen.findByRole('radio', { name: /Photo \+ video/ })).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'Add Santa' })).toBeDisabled();
    const preview = screen.getByRole('button', { name: 'Preview edit' });
    expect(preview).toBeDisabled();
    await userEvent.click(screen.getByRole('radio', { name: 'Photo' }));
    expect(preview).toBeEnabled();
    await userEvent.click(preview);
    expect(lightboxAiEdits.start).toHaveBeenCalledWith(path, expect.objectContaining({
      tool: 'holiday', settings: { snow: 'light', decorations: 'medium', style: 'classic' },
    }), [12, 13, 14]);
  });

  it('opens the listing video preset with motion selected but no automatic render', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-01-02T12:00:00Z'));
    catalog.scene.tools.push('holiday');
    render(<MediaViewer {...base} openAiEdits="holiday-video" />);
    expect(await screen.findByRole('radio', { name: /Photo \+ video/ })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Add Santa' })).not.toBeChecked();
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
  });
  it('loads a private companion clip only on request while preserving the photo download', async () => {
    catalog.scene.tools.push('holiday');
    catalog.jobs = [{ ...ready, tool: 'holiday', settings: { video: true }, videoStatus: 'completed' }];
    const video = vi.spyOn(lightboxAiEdits, 'video').mockResolvedValue(new Blob(['mp4'], { type: 'video/mp4' }));
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'View edited' }));
    expect(video).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole('button', { name: 'View video' }));
    expect(video).toHaveBeenCalledWith(path, ready.id, expect.any(AbortSignal));
    expect(await screen.findByRole('link', { name: 'Download video' })).toHaveAttribute('download', 'holiday-video.mp4');
    expect(screen.getByRole('button', { name: 'Download edited photo' })).toBeInTheDocument();
  });

  it('applies Christmas settings to the selected property only on explicit preview', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-01-02T12:00:00Z'));
    catalog.scene.tools.push('holiday');
    show(); await openTab();
    await userEvent.click(await screen.findByRole('button', { name: /Christmas weather, 3 of 3/ }));
    await userEvent.click(screen.getByRole('switch', { name: 'Add Santa' }));
    await userEvent.click(screen.getByRole('button', { name: 'Randomize' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Less snow' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Minimal' }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Palette' }), 'woodland');
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Preview edit' }));
    expect(lightboxAiEdits.start).toHaveBeenCalledWith(path, expect.objectContaining({
      tool: 'holiday', settings: { snow: 'light', decorations: 'minimal', style: 'woodland', santa: true }, source_version: 2, source_signature: 'group',
    }), [12, 13, 14]);
  });
  it('shows one shared balance while retaining the included allowances in preset totals', async () => {
    catalog.source.kind = 'delivered';
    catalog.destination = 'gallery';
    catalog.tools = catalog.tools.map(tool => ({ ...tool, included_remaining: tool.remaining, remaining: tool.remaining + 135, limit: 138 }));
    show(); await openTab();
    expect(await screen.findByText('135 generation credits')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Twilight, 135 of 138 remaining' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Golden hour, 138 of 138 remaining' })).toBeVisible();
    catalog.tools = catalog.tools.map(tool => ({ ...tool, remaining: tool.included_remaining ?? 0 }));
    await act(async () => window.dispatchEvent(new Event('focus')));
    await waitFor(() => expect(screen.queryByText('135 generation credits')).not.toBeInTheDocument());
  });

  it('keeps ordered results private and offers staff review instead of a gallery update', async () => {
    catalog.source.kind = 'ordered';
    catalog.destination = 'review';
    catalog.jobs = [ready];
    catalog.tools = catalog.tools.filter(t => t.id === ready.tool).map(t => ({ ...t, order_label: 'Unit 2 · Digital dusk' }));
    show();
    await userEvent.click(await screen.findByRole('tab', { name: 'Listing Studio' }));
    expect(await screen.findByText(/Unit 2 · Digital dusk/)).toBeInTheDocument();
    const review = await openReview();
    expect(within(review).getByRole('button', { name: 'Save for review' })).toBeInTheDocument();
    expect(screen.queryByText('Publish to gallery')).not.toBeInTheDocument();
  });

  it('updates an unreleased photo in Edited and allows undo without a booked service or gallery release', async () => {
    catalog.source.kind = 'review';
    catalog.destination = 'edited';
    catalog.jobs = [ready];
    const update = vi.spyOn(lightboxAiEdits, 'update').mockImplementation(async (_path, job, action) => {
      const next = { ...job, status: 'published' as const, current_version: job.current_version + 1, can_undo: action === 'publish', undone_at: action === 'undo' ? 'today' : null };
      catalog.jobs = [next]; return next;
    });
    render(<MediaViewer {...editedProps} />);
    await openTab();
    expect(screen.getByText(/Previews use your staff allowance/)).toBeVisible();
    expect(screen.queryByRole('group', { name: 'Edit mode' })).toBeNull();
    const review = within(await openReview());
    expect(review.queryByText(/gallery/i)).toBeNull();
    expect(review.getByText(/photo stays private/i)).toBeVisible();
    const save = review.getByRole('button', { name: 'Save to Edited' });
    expect(save).toBeDisabled();
    await userEvent.click(review.getByRole('checkbox'));
    await userEvent.click(save);
    expect(update).toHaveBeenCalledWith(path, ready, 'publish', true);
    await userEvent.click(await review.findByRole('button', { name: 'Undo edit' }));
    expect(update).toHaveBeenLastCalledWith(path, expect.objectContaining({ current_version: 3 }), 'undo', false);
    expect(await review.findByText(/Previous photo restored/)).toBeVisible();
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
  });

  it.each(['ordered', 'review'] as const)('keeps the %s allowance selected through scene correction and preview', async mode => {
    const booked: EditCatalog = { ...catalog, can_switch_mode: true, source: { ...catalog.source, kind: 'ordered' }, destination: 'review' };
    const staff: EditCatalog = { ...catalog, can_switch_mode: true, source: { ...catalog.source, kind: 'review' }, destination: 'edited' };
    vi.mocked(lightboxAiEdits.catalog).mockImplementation(async (_path, _parent, _stack, _signal, kind) => kind === 'review' ? staff : booked);
    const correct = vi.spyOn(lightboxAiEdits, 'correct').mockResolvedValue(mode === 'review' ? staff : booked);
    render(<MediaViewer {...editedProps} />);
    await openTab();
    expect(screen.getByRole('button', { name: 'Booked edits', pressed: true })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: /Green grass,/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Edit photo' }));
    expect(await screen.findByText(/Previews use your staff allowance/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Preview edit' })).toBeDisabled();
    if (mode === 'ordered') {
      await userEvent.click(screen.getByRole('button', { name: 'Booked edits' }));
      await screen.findByRole('button', { name: 'Booked edits', pressed: true });
    }
    expect(lightboxAiEdits.catalog).toHaveBeenLastCalledWith(path, undefined, [], expect.any(AbortSignal), mode);
    await userEvent.click(screen.getByRole('button', { name: /Change scene/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Update scene' }));
    expect(correct).toHaveBeenCalledWith(path, 'exterior', {}, undefined, [], 'group', mode);
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /Green grass,/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Preview edit' }));
    expect(lightboxAiEdits.start).toHaveBeenCalledWith(path, expect.objectContaining({ source_kind: mode, tool: 'green-grass' }), []);
  });

  it('stops a prepared private edit if the photo is released while open', async () => {
    catalog.source.kind = 'review'; catalog.destination = 'edited';
    render(<MediaViewer {...editedProps} />);
    await openTab();
    await userEvent.click(screen.getByRole('button', { name: /Green grass,/ }));
    expect(screen.getByRole('button', { name: 'Preview edit' })).toBeEnabled();
    vi.mocked(lightboxAiEdits.catalog).mockRejectedValue({ response: { status: 409, data: { message: 'Reopen the photo.' } } });
    await act(async () => window.dispatchEvent(new Event('focus')));
    expect(lightboxAiEdits.catalog).toHaveBeenLastCalledWith(path, undefined, [], expect.any(AbortSignal), 'review');
    expect(await screen.findByText(/Reopen the photo/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Preview edit' })).toBeNull();
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
  });

  it('keeps staff mode for every photo in a batch when booked edits are also available', async () => {
    vi.mocked(lightboxAiEdits.catalog).mockImplementation(async (address, _parent, _stack, _signal, mode) => ({
      ...catalog, can_switch_mode: true, source: { ...catalog.source, signature: address, kind: mode ?? 'ordered' },
      destination: mode === 'review' ? 'edited' : 'review',
    }));
    const submit = vi.spyOn(lightboxAiEdits, 'startBatch').mockResolvedValue([]);
    render(<MediaViewer {...editedProps} files={[edited, { ...edited, id: '19', filename: 'second.jpg' }]} />);
    await openTab();
    await userEvent.click(screen.getByRole('button', { name: 'Edit photo' }));
    await screen.findByRole('button', { name: 'Edit photo', pressed: true });
    await userEvent.click(screen.getByRole('button', { name: 'Select' }));
    await userEvent.click(screen.getByRole('button', { name: 'Select exterior.jpg' }));
    await userEvent.click(screen.getByRole('button', { name: 'Select second.jpg' }));
    expect(screen.queryByRole('group', { name: 'Edit mode' })).toBeNull();
    const apply = screen.getByRole('button', { name: 'Apply to all 2 images' });
    await waitFor(() => expect(apply).toBeEnabled());
    await userEvent.click(apply);
    expect(submit.mock.calls[0][2].map(p => [p.file_id, p.source_kind])).toEqual([[13, 'review'], [19, 'review']]);
  });

  it('refreshes one shared balance on every preset badge and keeps unlimited previews available at zero', async () => {
    const setBalance = (value: number | null) => {
      catalog = { ...catalog, tools: catalog.tools.map(tool => ({ ...tool, unlimited: true, shared_remaining: value, remaining: value ?? 0 })) };
    };
    setBalance(999);
    show(); await openTab();
    const cards = within(screen.getByRole('group', { name: 'Photo edits' }));
    const cardCount = catalog.scene.tools.length;
    expect(cards.getAllByRole('button', { name: /Unlimited edits, 999 shared credits remaining/ })).toHaveLength(cardCount);
    for (const value of [998, 0]) {
      setBalance(value);
      await act(async () => window.dispatchEvent(new Event('focus')));
      await waitFor(() => expect(cards.getAllByRole('button', { name: new RegExp(value + ' shared credits remaining') })).toHaveLength(cardCount));
    }
    await userEvent.click(cards.getByRole('button', { name: /Golden hour, Unlimited edits/ }));
    expect(screen.getByRole('button', { name: 'Preview edit' })).toBeEnabled();
    setBalance(null);
    await act(async () => window.dispatchEvent(new Event('focus')));
    await waitFor(() => expect(cards.getAllByRole('button', { name: /, Unlimited edits$/ })).toHaveLength(cardCount));
    expect(cards.getByRole('button', { name: 'Golden hour, Unlimited edits' }).querySelector('.ai-card-balance svg')).toBeInTheDocument();
  });
  it('selects photos on the filmstrip, preserves each stack and retries the same private batch', async () => {
    const other = { ...source, id: '19', filename: 'second.CR3' };
    const video = { ...source, id: '20', filename: 'tour.mp4', fileType: 'video/mp4', media_type: 'video' };
    vi.mocked(lightboxAiEdits.catalog).mockImplementation(async address => ({
      ...structuredClone(catalog), source: { ...catalog.source, signature: address.includes('/19/') ? 'b'.repeat(64) : 'a'.repeat(64) },
    }));
    const submit = vi.spyOn(lightboxAiEdits, 'startBatch').mockRejectedValueOnce(new Error('Connection lost')).mockResolvedValue([
      { file_id: 13, job_id: 41, status: 'queued' }, { file_id: 19, job_id: 42, status: 'queued' },
    ]);
    const props = { ...base, files: [source, other, video], stacksByFile: new Map([['13', [12, 13, 14]], ['19', [18, 19, 21]]]) };
    const { rerender } = render(<MediaViewer {...props} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Select' }));
    const strip = within(screen.getByLabelText('Choose media'));
    expect(strip.queryByRole('button', { name: 'Select tour.mp4' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Apply to all 0 images' })).toBeDisabled();
    await userEvent.click(strip.getByRole('button', { name: 'Select photo.CR3' }));
    await userEvent.click(strip.getByRole('button', { name: 'Select second.CR3' }));
    expect(screen.queryByRole('region', { name: 'Selected photos' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'photo.CR3' })).toBeVisible();
    await userEvent.click(strip.getByRole('button', { name: 'View second.CR3' }));
    expect(base.onIndexChange).toHaveBeenCalledWith(1);
    rerender(<MediaViewer {...props} currentIndex={1} stackFileIds={[18, 19, 21]} />);
    expect(screen.getByRole('heading', { name: 'second.CR3' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Select photo.CR3' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Select second.CR3' })).toHaveAttribute('aria-pressed', 'true');
    await screen.findByRole('group', { name: 'Photo edits' });
    const apply = screen.getByRole('button', { name: 'Apply to all 2 images' });
    await waitFor(() => expect(apply).toBeEnabled());
    fireEvent.click(apply); fireEvent.click(apply);
    await screen.findByRole('alert');
    expect(submit).toHaveBeenCalledTimes(1);
    await userEvent.click(apply);
    await screen.findByText('Private previews requested for 2 photos.');
    expect(submit.mock.calls[1]).toEqual(submit.mock.calls[0]);
    expect(submit.mock.calls[0][2]).toEqual([
      expect.objectContaining({ file_id: 13, source_signature: 'a'.repeat(64), stack_file_ids: [12,13,14] }),
      expect.objectContaining({ file_id: 19, source_signature: 'b'.repeat(64), stack_file_ids: [18,19,21] }),
    ]);
    expect(new Set(submit.mock.calls[0][2].map(photo => photo.idempotency_key)).size).toBe(2);
  });
  it('shows only relevant tools and starts one prepared stack after explicit preview', async () => {
    show();
    const suggestions = await screen.findByLabelText('Suggested photo edits');
    expect(within(suggestions).getAllByRole('button')).toHaveLength(3);
    await userEvent.click(within(suggestions).getByText('Sky replacement'));
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).queryByRole('button', { name: /Virtual staging/ })).toBeNull();
    expect(within(panel).getByRole('button', { name: 'Green grass, 3 of 3 remaining' })).toBeVisible();
    expect(within(panel).getByRole('button', { name: 'Sky replacement, 3 of 3 remaining' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.selectOptions(within(panel).getByLabelText('Sky'), 'HIGH_CLOUD');
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
    const submit = within(panel).getByRole('button', { name: 'Preview edit' });
    fireEvent.click(submit); fireEvent.click(submit);
    await waitFor(() => expect(lightboxAiEdits.start).toHaveBeenCalledTimes(1));
    expect(lightboxAiEdits.start).toHaveBeenCalledWith(path, expect.objectContaining({ tool: 'sky-replacement', settings: { sky: 'HIGH_CLOUD' }, source_version: 2, source_signature: 'group', idempotency_key: expect.any(String) }), [12, 13, 14]);
    expect(await screen.findByText('Queued…')).toBeVisible();
    expect(screen.getByRole('tab', { name: 'AI edits' })).toHaveAttribute('aria-busy', 'true');
    catalog.jobs = [ready]; act(() => window.dispatchEvent(new Event('online')));
    expect(await screen.findByRole('button', { name: 'View edited' })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'AI edits' })).not.toHaveAttribute('aria-busy', 'true');
  });
  it('reuses a historical default draft and submits a different lighting style only on Preview edit', async () => {
    const golden = catalog.tools.find(tool => tool.id === 'golden-hour')!;
    golden.styles = [{ value: 'classic', label: 'Classic golden hour' }, { value: 'honey', label: 'Honey light' }];
    catalog.jobs = [{ ...ready, tool: 'golden-hour', lineage: ['golden-hour'], settings: {} }];
    show(); await openTab();
    const panel = within(screen.getByRole('tabpanel'));
    await userEvent.click(panel.getByRole('button', { name: 'Golden hour, 3 of 3 remaining' }));
    const style = panel.getByRole('combobox', { name: 'Style' });
    expect(panel.getByRole('button', { name: 'View edited' })).toBeEnabled();
    await userEvent.selectOptions(style, 'honey');
    expect(panel.getByRole('button', { name: 'Preview edit' })).toBeEnabled();
    await userEvent.selectOptions(style, 'classic');
    expect(panel.getByRole('button', { name: 'View edited' })).toBeEnabled();
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
    await userEvent.selectOptions(style, 'honey');
    await userEvent.click(panel.getByRole('button', { name: 'Preview edit' }));
    expect(lightboxAiEdits.start).toHaveBeenCalledWith(path, expect.objectContaining({
      tool: 'golden-hour', settings: { style: 'honey' },
    }), [12, 13, 14]);
  });
  it('shows recent edit thumbnails in batches and keeps pending entries free of preview reads', async () => {
    catalog.jobs = Array.from({ length: 7 }, (_, index) => ({ ...ready, id: index + 1 }));
    catalog.jobs[6] = { ...catalog.jobs[6], has_preview: false, status: 'queued' };
    const release: Array<() => void> = [];
    const images = vi.mocked(lightboxAiEdits.image).mockImplementation(async (_path, id, kind) => {
      if (kind === 'thumbnail' && id > 4) await new Promise<void>(resolve => release.push(resolve));
      return new Blob(['jpeg'], { type: 'image/jpeg' });
    });
    show(); await openTab();
    const recent = within(screen.getByRole('region', { name: 'Recent edits' }));
    expect(recent.getAllByRole('button', { name: /Sky replacement/ })).toHaveLength(4);
    await waitFor(() => expect(images).toHaveBeenCalledTimes(4));
    expect(images.mock.calls.every(args => args[2] === 'thumbnail')).toBe(true);
    await userEvent.click(recent.getByRole('button', { name: 'View more' }));
    expect(recent.getByRole('button', { name: 'Loading previews…' })).toBeDisabled();
    expect(recent.getAllByRole('button', { name: /Sky replacement/ })).toHaveLength(7);
    await act(async () => release.forEach(resolve => resolve()));
    await waitFor(() => expect(recent.queryByRole('button', { name: 'Loading previews…' })).toBeNull());
    expect(images.mock.calls.map(args => args[1])).toEqual([1, 2, 3, 4, 5, 6]);
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
  });
  it('orders AI edits, Comments and Info and follows that order with keyboard navigation', async () => {
    show(); await openTab();
    const tabs = within(screen.getByRole('tablist', { name: 'Image information' })).getAllByRole('tab');
    expect(tabs.map(tab => tab.textContent?.trim())).toEqual(['AI edits', 'Comments 0', 'Info']);
    await userEvent.keyboard('{ArrowRight}'); expect(tabs[1]).toHaveFocus();
    await userEvent.keyboard('{End}'); expect(tabs[2]).toHaveFocus();
    await userEvent.keyboard('{Home}'); expect(tabs[0]).toHaveFocus();
  });
  it('shows background edit activity while reviewing a finished edit or reading another tab', async () => {
    const publishing: EditJob = { ...ready, id: 9, tool: 'green-grass', status: 'publishing' };
    catalog.jobs = [ready, publishing];
    show(); await openTab();
    const ai = screen.getByRole('tab', { name: 'AI edits' });
    const recent = within(screen.getByRole('region', { name: 'Recent edits' }));
    await userEvent.click(recent.getByRole('button', { name: /Sky replacement.*Draft ready/ }));
    await screen.findByRole('region', { name: 'Review AI edit' });
    expect(ai).toHaveAttribute('aria-busy', 'true');
    const info = screen.getByRole('tab', { name: 'Info' });
    await userEvent.click(info);
    expect(info).toHaveAttribute('aria-selected', 'true');
    expect(ai.querySelector('.media-viewer-tab-spinner')).toBeInTheDocument();
    catalog.jobs = [ready, { ...publishing, status: 'failed' }];
    act(() => window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(ai).not.toHaveAttribute('aria-busy', 'true'));
    expect(ai.querySelector('.media-viewer-tab-spinner')).toBeNull();
    expect(info).toHaveAttribute('aria-selected', 'true');
  });
  it('shows scene detection on the closed mobile AI control and clears it when analysis finishes', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('(max-width: 600px)'), addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    catalog.scene.status = 'classifying';
    show();
    const trigger = await screen.findByRole('button', { name: 'Open AI edits' });
    await waitFor(() => expect(trigger).toHaveAttribute('aria-busy', 'true'));
    expect(trigger.querySelector('.media-viewer-tab-spinner')).toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    catalog.scene.status = 'ready';
    act(() => window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(trigger).not.toHaveAttribute('aria-busy', 'true'));
    expect(trigger.querySelector('.media-viewer-tab-spinner')).toBeNull();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
  it('shows the photo effect only for a generation on the displayed source revision', async () => {
    catalog.jobs = [{ ...ready, status: 'queued', has_preview: false }];
    show();
    const stage = screen.getByRole('region', { name: 'Media preview' }).querySelector('.media-viewer-stage')!;
    const rendering = () => stage.querySelector('.photo-processing-animation');
    await waitFor(() => expect(rendering()).toBeInTheDocument());
    const scenarios = [
      { status: 'processing' as const, version: 1, active: false },
      { status: 'processing' as const, version: 2, active: true },
      { status: 'reconciling' as const, version: 2, active: false },
      { status: 'publishing' as const, version: 2, active: false },
      { status: 'failed' as const, version: 2, active: false },
    ];
    // A provider job on this source keeps running even if its preset recipe changes.
    catalog.tools.find(tool => tool.id === ready.tool)!.recipe_version = 'newer-recipe';
    for (const { status, version, active } of scenarios) {
      catalog.jobs = [{ ...ready, status, source_version: version, has_preview: false }];
      await act(async () => window.dispatchEvent(new Event('online')));
      expect(Boolean(rendering())).toBe(active);
    }
  });
  it('restores the generating job status after reviewing an older draft', async () => {
    catalog.jobs = [ready];
    show();
    const review = await openReview();
    catalog.tools.find(tool => tool.id === 'twilight')!.recipe_version = 'new-recipe';
    catalog.jobs.unshift({ ...ready, id: 9, tool: 'twilight', recipe_version: 'old-recipe', status: 'processing', has_preview: false });
    await act(async () => window.dispatchEvent(new Event('online')));
    expect(document.querySelector('.photo-processing-animation')).toBeNull();
    await userEvent.click(within(review).getByRole('button', { name: 'Close edit review' }));
    const stage = screen.getByRole('region', { name: 'Media preview' });
    expect(stage.querySelector('.photo-processing-animation')).toBeInTheDocument();
    expect(stage.querySelector('.photo-processing-badge [role=status]')).toHaveTextContent('Creating twilight');
    expect(stage.querySelector('.ai-stage-progress')).toBeNull();
    expect(within(stage).queryByRole('button', { name: 'View edited' })).toBeNull();
  });
  it('keeps an edit from the previous photo visible until its own job finishes', async () => {
    let finishJob: (value: EditJob) => void;
    const pending = new Promise<EditJob>(resolve => { finishJob = resolve; });
    const queued: EditJob = { ...ready, status: 'processing', has_preview: false };
    vi.spyOn(lightboxAiEdits, 'job').mockReturnValue(pending);
    vi.mocked(lightboxAiEdits.catalog).mockImplementation(async address => ({
      ...structuredClone(catalog), jobs: address === path ? [queued] : [],
    }));
    const files = [source, { ...source, id: '19', filename: 'next.CR3' }];
    const view = render(<MediaViewer {...base} files={files} />);
    await waitFor(() => expect(screen.getByRole('tab', { name: 'AI edits' })).toHaveAttribute('aria-busy', 'true'));
    expect(document.querySelector('.media-viewer-stage[data-processing-photo=true] .photo-processing-emblem')).toHaveAttribute('aria-hidden', 'true');
    view.rerender(<MediaViewer {...base} files={files} currentIndex={1} stackFileIds={[19]} />);
    await waitFor(() => expect(lightboxAiEdits.job).toHaveBeenCalledWith(path, queued.id, expect.any(AbortSignal)));
    expect(document.querySelector('.photo-processing-animation')).toBeNull();
    expect(screen.getByRole('tab', { name: 'AI edits' })).toHaveAttribute('aria-busy', 'true');
    await act(async () => finishJob(ready));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'AI edits' })).not.toHaveAttribute('aria-busy', 'true'));
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
  });
  it('disables an exhausted tool and never charges for scene correction', async () => {
    show(); await openTab();
    await userEvent.click(screen.getByRole('button', { name: 'Twilight, 0 of 3 remaining' }));
    expect(screen.getByRole('button', { name: 'Preview edit' })).toBeDisabled();
    const correction = vi.spyOn(lightboxAiEdits, 'correct').mockResolvedValue(catalog);
    await userEvent.click(screen.getByRole('button', { name: /Change scene/ }));
    await userEvent.selectOptions(screen.getByLabelText('Scene'), 'interior');
    await userEvent.click(screen.getByLabelText('Empty room'));
    await userEvent.click(screen.getByRole('button', { name: 'Update scene' }));
    expect(correction).toHaveBeenCalledWith(path, 'interior', { emptyRoom: true }, undefined, base.stackFileIds, 'group', 'raw');
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
  });
  it('reviews recovered pixels in the viewport and confirms reduced-size publication and version-guarded undo', async () => {
    catalog.jobs = [ready]; catalog.destination = 'gallery'; catalog.source.kind = 'delivered';
    const update = vi.spyOn(lightboxAiEdits, 'update').mockImplementation(async (_path, job, action) => {
      const next = { ...job, status: 'published' as const, current_version: job.current_version + 1, can_undo: action === 'publish', undone_at: action === 'undo' ? 'today' : null };
      catalog.jobs = [next]; return next;
    });
    show(); const review = await openReview();
    expect(review.closest('.media-viewer-stage')).toBeTruthy();
    const publish = within(review).getByRole('button', { name: 'Publish to gallery' });
    expect(publish).toBeDisabled();
    await userEvent.click(within(review).getByRole('button', { name: 'Compare original' }));
    await waitFor(() => expect(lightboxAiEdits.image).toHaveBeenCalledWith(path, 6, 'original', expect.any(AbortSignal)));
    const slider = await within(review).findByRole('slider', { name: 'Compare original and edited photo' });
    expect(slider).toHaveFocus();
    expect(within(review).getByAltText('Before this edit')).toBeVisible();
    expect(within(review).getByAltText('Sky replacement preview')).toBeVisible();
    fireEvent.change(slider, { target: { value: '28' } });
    expect(slider).toHaveAttribute('aria-valuetext', '28% original, 72% edited');
    await userEvent.click(within(review).getByRole('checkbox')); await userEvent.click(publish);
    expect(update).toHaveBeenCalledWith(path, ready, 'publish', true);
    await userEvent.click(await within(review).findByRole('button', { name: 'Undo publish' }));
    expect(update).toHaveBeenLastCalledWith(path, expect.objectContaining({ current_version: 3 }), 'undo', false);
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
  });
  it('reuses a saved preview from the sidebar only while every source exposure matches', async () => {
    catalog.jobs = [ready]; show(); await openTab();
    await userEvent.click(screen.getByRole('button', { name: 'Sky replacement, 3 of 3 remaining' }));
    const panel = screen.getByRole('tabpanel');
    await userEvent.click(within(panel).getByRole('button', { name: 'View edited' }));
    const review = await screen.findByRole('region', { name: 'Review AI edit' });
    await userEvent.click(within(review).getByRole('button', { name: 'Close edit review' }));
    catalog.source.signature = 'another-exposure-changed';
    act(() => window.dispatchEvent(new Event('online')));
    expect(await within(panel).findByRole('button', { name: 'Preview edit' })).toBeEnabled();
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
  });
  it('requires a second explicit Preview edit for variations and chained edits', async () => {
    catalog.jobs = [ready]; show(); let review = await openReview();
    await userEvent.click(within(review).getByRole('button', { name: 'Try another variation' }));
    expect(screen.getByText(/Another variation uses one/)).toBeVisible();
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
    review = await openReview();
    await userEvent.click(within(review).getByRole('button', { name: 'Edit this result' }));
    await waitFor(() => expect(lightboxAiEdits.catalog).toHaveBeenCalledWith(path, ready.id, base.stackFileIds, expect.any(AbortSignal), 'raw'));
    await userEvent.click(await screen.findByRole('button', { name: 'Golden hour, 3 of 3 remaining' }));
    await userEvent.click(screen.getByRole('button', { name: 'Preview edit' }));
    expect(lightboxAiEdits.start).toHaveBeenCalledWith(path, expect.objectContaining({ tool: 'golden-hour', parent_id: ready.id }), base.stackFileIds);
  });
  it('keeps mobile review actions accessible and opens additional edits without starting a preview', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('(max-width: 600px)'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    catalog.jobs = [ready];
    show();
    const review = within(await openReview());
    const more = review.getByRole('button', { name: 'More edit actions' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(review.queryByRole('button', { name: 'Try another variation' })).toBeNull();
    expect(review.getByRole('button', { name: 'Compare original' })).toBeEnabled();
    expect(review.getByRole('button', { name: 'Download edited photo' })).toBeEnabled();
    const save = review.getByRole('button', { name: 'Save to Versions' });
    expect(save).toBeDisabled();
    await userEvent.click(review.getByRole('checkbox'));
    expect(save).toBeEnabled();
    more.focus();
    await userEvent.keyboard('{Enter}');
    expect(more).toHaveAttribute('aria-expanded', 'true');
    expect(review.getByRole('button', { name: 'Try another variation' })).toBeEnabled();
    await userEvent.click(review.getByRole('button', { name: 'Edit this result' }));
    await waitFor(() => expect(lightboxAiEdits.catalog).toHaveBeenCalledWith(path, ready.id, base.stackFileIds, expect.any(AbortSignal), 'raw'));
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
  });
  it('reuses the submission key after a lost response and filters unauthorized media', async () => {
    vi.mocked(lightboxAiEdits.start).mockRejectedValueOnce(new Error('Network error'));
    const view = show(); await openTab();
    await userEvent.click(screen.getByRole('button', { name: 'Golden hour, 3 of 3 remaining' }));
    await userEvent.click(screen.getByRole('button', { name: 'Preview edit' }));
    await screen.findByRole('alert');
    await userEvent.click(screen.getByRole('button', { name: 'Preview edit' }));
    const calls = vi.mocked(lightboxAiEdits.start).mock.calls;
    expect(calls[0][1].idempotency_key).toBe(calls[1][1].idempotency_key);
    const requests = vi.mocked(lightboxAiEdits.catalog).mock.calls.length;
    view.rerender(<MediaViewer {...base} files={[{ ...source, id: '14', uses_watermark: true }]} />);
    expect(screen.queryByRole('tab', { name: 'AI edits' })).toBeNull();
    expect(lightboxAiEdits.catalog).toHaveBeenCalledTimes(requests);
  });
  it('requires an area on the actual selection source for Declutter and sends normalized vertices', async () => {
    catalog.scene = { scene: 'interior', status: 'ready', tools: ['declutter', 'virtual-staging'], suggestions: [] };
    show(); await openTab();
    await userEvent.click(screen.getByRole('button', { name: 'Declutter, 3 of 3 remaining' }));
    const submit = screen.getByRole('button', { name: 'Preview edit' });
    expect(submit).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Mark areas' }));
    const editor = await screen.findByRole('region', { name: 'Select areas on the source photo' });
    expect(editor.closest('.media-viewer-stage')).toBeTruthy();
    expect(lightboxAiEdits.selectionSource).toHaveBeenCalledWith(path, 'group', base.stackFileIds, expect.any(AbortSignal), 'raw');
    const photo = await within(editor).findByAltText('Source photo for area selection');
    Object.defineProperties(photo, { naturalWidth: { value: 1200 }, naturalHeight: { value: 800 } }); fireEvent.load(photo);
    await userEvent.click(within(editor).getByText('Enter rectangle coordinates'));
    for (const [label, value] of Object.entries({ Left: '20', Top: '10', Width: '30', Height: '40' })) {
      await userEvent.type(within(editor).getByLabelText(label + ' %'), value);
    }
    await userEvent.click(within(editor).getByRole('button', { name: 'Add rectangle' }));
    await userEvent.click(within(editor).getByRole('button', { name: 'Undo last area' }));
    expect(within(editor).getByRole('button', { name: 'Done' })).toBeDisabled();
    await userEvent.click(within(editor).getByRole('button', { name: 'Add rectangle' }));
    await userEvent.click(within(editor).getByRole('button', { name: 'Done' }));
    expect(screen.getByText('1 area marked')).toBeVisible();
    expect(lightboxAiEdits.start).not.toHaveBeenCalled();
    await userEvent.click(submit);
    expect(lightboxAiEdits.start).toHaveBeenCalledWith(path, expect.objectContaining({ tool: 'declutter', settings: { regions: [[[0.2, 0.1], [0.5, 0.1], [0.5, 0.5], [0.2, 0.5]]] } }), base.stackFileIds);
  });
  it('supports whole-room staging and discards a cancelled area selection', async () => {
    catalog.scene = { scene: 'interior', status: 'ready', tools: ['virtual-staging', 'golden-hour'], suggestions: [] };
    show(); await openTab();
    expect(screen.getByRole('button', { name: 'Golden hour, 3 of 3 remaining' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Virtual staging, 3 of 3 remaining' }));
    await userEvent.selectOptions(screen.getByLabelText('Room'), 'dining');
    await userEvent.selectOptions(screen.getByLabelText('Furniture style'), 'coastal');
    await userEvent.click(screen.getByRole('button', { name: 'Mark areas' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel area selection' }));
    expect(screen.getByText('Entire photo')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Preview edit' }));
    expect(lightboxAiEdits.start).toHaveBeenCalledWith(path, expect.objectContaining({ tool: 'virtual-staging', settings: { room_type: 'dining', style: 'coastal' } }), base.stackFileIds);
  });
  it('starts automatic grass only when requested and offers marking if the boundary was uncertain', async () => {
    show(); await openTab();
    await userEvent.click(screen.getByRole('button', { name: 'Green grass, 3 of 3 remaining' }));
    expect(screen.getByText('Automatic')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Mark lawn' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Preview edit' }));
    expect(lightboxAiEdits.start).toHaveBeenCalledWith(path, expect.objectContaining({ tool: 'green-grass', settings: {} }), base.stackFileIds);
    catalog.jobs = [{ ...ready, tool: 'green-grass', settings: {}, status: 'failed', needs_regions: true, has_preview: false }];
    act(() => window.dispatchEvent(new Event('online')));
    await userEvent.click(await screen.findByRole('button', { name: 'Mark lawn to retry' }));
    expect(await screen.findByText('Mark the existing lawn.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel area selection' }));
    expect(screen.getByRole('button', { name: 'Preview edit' })).toBeDisabled();
    expect(lightboxAiEdits.start).toHaveBeenCalledTimes(1);
  });
  it('indicates automatic sky selection until the mask arrives, then permits manual drawing while idle', async () => {
    let finishMask: (value: Blob) => void;
    const pendingMask = new Promise<Blob>(resolve => { finishMask = resolve; });
    vi.spyOn(lightboxAiEdits, 'startMask').mockResolvedValue('m'.repeat(64));
    vi.spyOn(lightboxAiEdits, 'mask').mockReturnValue(pendingMask);
    show(); await openTab();
    await userEvent.click(screen.getByRole('button', { name: /Sky replacement, 3 of 3/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Mark sky' }));
    const photo = await screen.findByAltText('Source photo for area selection');
    Object.defineProperties(photo, { naturalWidth: { value: 1200 }, naturalHeight: { value: 800 } });
    fireEvent.load(photo);
    const ai = screen.getByRole('tab', { name: 'AI edits' });
    await waitFor(() => expect(ai).not.toHaveAttribute('aria-busy', 'true'));
    await userEvent.click(screen.getByRole('button', { name: 'Auto-select sky' }));
    await waitFor(() => expect(ai).toHaveAttribute('aria-busy', 'true'));
    await act(async () => finishMask(new Blob(['sky mask'])));
    await screen.findByText('Automatic selection');
    expect(ai).not.toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Rectangle' })).toBeEnabled();
  });
  it('retains previous recipes and other Golden hour scenes in history without reusing them as the current treatment', async () => {
    const gold = catalog.tools.find(tool => tool.id === 'golden-hour')!;
    gold.recipe_version = 'golden-v2';
    catalog.scene.status = 'manual';
    const existing: EditJob = { ...ready, tool: 'golden-hour', settings: {}, source_scene: 'exterior', recipe_version: 'golden-v1' };
    catalog.jobs = [existing, { ...existing, id: 7, recipe_version: 'golden-v2', source_scene: 'interior' }];
    show(); await openTab();
    await userEvent.click(screen.getByRole('button', { name: 'Golden hour, 3 of 3 remaining' }));
    expect(screen.getByRole('button', { name: 'Preview edit' })).toBeEnabled();
    expect(screen.getByText('Recent edits')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'View edited' })).toBeNull();
    catalog.jobs = [{ ...existing, id: 8, recipe_version: 'golden-v2' }, ...catalog.jobs];
    act(() => window.dispatchEvent(new Event('online')));
    expect(await within(screen.getByRole('tabpanel')).findByRole('button', { name: 'View edited' })).toBeVisible();
  });
  it('moves focus from the mobile inspector into review and restores a visible trigger on dismissal', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('(max-width: 600px)'), addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    catalog.jobs = [ready];
    show();
    const aiButton = await screen.findByRole('button', { name: 'Open AI edits' });
    await userEvent.click(aiButton);
    const panel = screen.getByRole('tabpanel');
    await userEvent.click(within(panel).getByRole('button', { name: 'Sky replacement, 3 of 3 remaining' }));
    await userEvent.click(within(panel).getByRole('button', { name: 'View edited' }));
    expect(screen.getByRole('region', { name: 'Review AI edit' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(aiButton).toHaveFocus();
    expect(aiButton).toHaveAttribute('aria-expanded', 'false');

    const stage = screen.getByRole('region', { name: 'Media preview' });
    await userEvent.click(within(stage).getByRole('button', { name: 'View edited' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close edit review' }));
    expect(within(stage).getByRole('button', { name: 'View edited' })).toHaveFocus();
  });
  it('keeps keyboard navigation inside area selection and restores normal gallery navigation afterward', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('(max-width: 600px)'), addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const changeIndex = vi.fn();
    render(<MediaViewer {...base} files={[{ ...source, id: '12' }, source, { ...source, id: '14' }]} currentIndex={1} onIndexChange={changeIndex} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Open AI edits' }));
    await userEvent.click(screen.getByRole('button', { name: 'Green grass, 3 of 3 remaining' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mark lawn' }));
    const editor = screen.getByRole('region', { name: 'Select areas on the source photo' });
    expect(editor).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}{ArrowRight}');
    expect(changeIndex).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('tab', { name: 'AI edits' })).toHaveFocus();
    await userEvent.keyboard('{Escape}{ArrowRight}');
    expect(changeIndex).toHaveBeenCalledExactlyOnceWith(2);
  });
});
