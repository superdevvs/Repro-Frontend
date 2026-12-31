import { afterEach, expect, it, vi } from 'vitest';
import { lightboxAiEdits } from './lightboxAiEdits';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('./api', () => ({ apiClient: api }));
afterEach(() => { vi.clearAllMocks(); });

it.each(['review', 'ordered', 'delivered', 'raw'] as const)('sends %s on every source-dependent request', async source_kind => {
  const path = '/shoots/12/files/13/ai-edits';
  const signal = new AbortController().signal;
  const payload = { source_kind, settings: {}, source_signature: 'a'.repeat(64), source_version: 1, idempotency_key: 'test' };
  api.get.mockResolvedValue({ data: { data: {} } });
  api.post.mockResolvedValue({ data: { data: { token: 'test' } } });
  await lightboxAiEdits.catalog(path, undefined, [], signal, source_kind);
  await lightboxAiEdits.selectionSource(path, payload.source_signature, [], signal, source_kind);
  await lightboxAiEdits.startMask(path, 'green-grass', payload.source_signature, undefined, [], signal, source_kind);
  await lightboxAiEdits.mask(path, 'green-grass', payload.source_signature, undefined, [], 'test', signal, source_kind);
  await lightboxAiEdits.declutterItems(path, payload.source_signature, undefined, [], signal, undefined, source_kind);
  await lightboxAiEdits.declutterItems(path, payload.source_signature, undefined, [], signal, 'test', source_kind);
  await lightboxAiEdits.correct(path, 'exterior', {}, undefined, [], payload.source_signature, source_kind);
  await lightboxAiEdits.start(path, { ...payload, tool: 'green-grass', variation: false }, []);
  await lightboxAiEdits.startBatch(12, 'green-grass', [{ ...payload, file_id: 13 }]);
  expect(api.get).toHaveBeenCalledTimes(4);
  for (const [, { params }] of api.get.mock.calls) {
    expect(params instanceof URLSearchParams ? params.get('source_kind') : params.source_kind).toBe(source_kind);
  }
  expect(api.post).toHaveBeenCalledTimes(5);
  for (const [, body] of api.post.mock.calls) {
    expect((body.photos?.[0] ?? body).source_kind).toBe(source_kind);
  }
});
