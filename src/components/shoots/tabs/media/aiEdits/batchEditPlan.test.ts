import { describe, expect, it } from 'vitest';
import { batchEditPlan, sharedSettings } from './batchEditPlan';
import type { EditCatalog, EditJob, EditTool } from '@/services/lightboxAiEdits';

function catalog(signature: string, tools: EditTool[] = ['green-grass'], remaining = 2): EditCatalog {
  return {
    source: { kind: 'delivered', version: 1, signature }, destination: 'gallery',
    scene: { scene: 'exterior', status: 'ready', tools, suggestions: tools },
    tools: [{ id: 'green-grass', label: 'Green grass', enabled: true, remaining, limit: 3, resets_at: null }],
    jobs: [],
  };
}

describe('Selected photo preview requests', () => {
  it('blocks mixed destinations even when the original photo is not selected', () => {
    const staff = catalog('a');
    staff.source.kind = 'review'; staff.destination = 'edited';
    const booked = catalog('b');
    booked.source.kind = 'ordered'; booked.destination = 'review';
    const sources = { 1: { catalog: staff }, 2: { catalog: booked }, 3: { catalog: catalog('c') } };
    for (const ids of [['1', '2'], ['1', '3'], ['2']]) {
      expect(batchEditPlan(ids, sources, 'green-grass', {}, {}, 'edited').reason).toMatch(/same edit mode/);
    }
    expect(batchEditPlan(['2'], sources, 'green-grass', {}, {}, 'review').photos[0].source_kind).toBe('ordered');
  });
  it.each([{ santa: true }, { video: true }] as const)('retains holiday settings %j on every selected exterior without sharing source-specific masks', flags => {
    const options = { style: 'champagne', snow: 'none', decorations: 'medium', ...flags } as const;
    const first = catalog('a', ['holiday']);
    const second = catalog('b', ['holiday']);
    first.tools[0].id = second.tools[0].id = 'holiday';
    const settings = sharedSettings({ ...options, auto_mask: 'source-only' });
    const plan = batchEditPlan(['1', '2'], { 1: { catalog: first }, 2: { catalog: second } }, 'holiday', settings, {});
    expect(plan.reason).toBe('');
    expect(plan.photos.map(photo => photo.settings)).toEqual([options, options]);
  });
  it('honors unlimited edits at a zero shared balance and enforces the request size separately', () => {
    const first = catalog('a', ['green-grass'], 0);
    const second = catalog('b', ['green-grass'], 0);
    for (const source of [first, second]) Object.assign(source.tools[0], { unlimited: true, shared_remaining: 0, batch_limit: 2 });
    const plan = () => batchEditPlan(['1', '2'], { 1: { catalog: first }, 2: { catalog: second } }, 'green-grass', {}, {});
    expect(plan()).toMatchObject({ newPreviews: 2, quotaShortfall: false, reason: '' });
    first.tools[0].batch_limit = 1;
    expect(plan().reason).toBe('Select up to 1 photos per batch.');
  });
  it('applies a mask only to its source and discards an obsolete selection', () => {
    const settings = sharedSettings({ style: 'coastal', auto_mask: 'first', regions: [[[0,0],[0,1],[1,1]]] });
    expect(settings).toEqual({ style: 'coastal' });
    const plan = batchEditPlan(['1','2'], { 1: { catalog: catalog('a') }, 2: { catalog: catalog('b') } }, 'green-grass', {}, {
      1: { tool: 'green-grass', signature: 'a', settings: { auto_mask: 'first' } },
      2: { tool: 'green-grass', signature: 'old', settings: { auto_mask: 'obsolete' } },
    });
    expect(plan.reason).toBe('');
    expect(plan.photos.map(item => item.settings)).toEqual([{ auto_mask: 'first' }, {}]);
  });

  it('detects incompatible scenes, duplicate brackets, and insufficient allowance before submission', () => {
    const reason = (second: EditCatalog) => batchEditPlan(['1','2'], { 1: { catalog: catalog('a') }, 2: { catalog: second } }, 'green-grass', {}, {}).reason;
    expect(reason(catalog('b', ['golden-hour']))).toMatch(/unavailable/);
    expect(reason(catalog('a'))).toMatch(/same exposure stack/);
    expect(reason(catalog('b', ['green-grass'], 1))).toMatch(/2 new previews.*1 remaining/);
  });

  it('queues Extend for unclassified and failed detections while retaining per-photo eligibility', () => {
    const sourceFor = (signature: string, status: string) => {
      const source = catalog(signature, ['extend-vertically']);
      source.tools[0].id = 'extend-vertically';
      source.scene = { scene: 'unknown', status, signals: {}, tools: ['extend-vertically'], suggestions: [] };
      return { catalog: source };
    };
    const sources = { 1: sourceFor('a', 'pending'), 2: sourceFor('b', 'failed') };
    const plan = () => batchEditPlan(['1','2'], sources, 'extend-vertically', { ratio: '9:16' }, {});
    expect(plan()).toMatchObject({ reason: '', newPreviews: 2, photos: [{ settings: { ratio: '9:16' } }, { settings: { ratio: '9:16' } }] });
    sources[2].catalog.scene.tools = [];
    expect(plan().reason).toMatch(/unavailable/);
  });

  it('keeps distinct styles separate when checking preview usage across a batch', () => {
    const first = catalog('a');
    first.jobs = [{ tool: 'green-grass', parent_id: null, status: 'ready', source_signature: 'a',
      source_version: 1, has_preview: true, settings: {} } as EditJob];
    const settings = sharedSettings({ style: 'spring', auto_mask: 'source-only' });
    const plan = batchEditPlan(['1','2'], { 1: { catalog: first }, 2: { catalog: catalog('b') } }, 'green-grass', settings, {});
    expect(plan.newPreviews).toBe(2);
    expect(plan.photos.map(photo => photo.settings)).toEqual([{ style: 'spring' }, { style: 'spring' }]);
  });

  it('reuses a matching private edit when the last remaining use is needed for another photo', () => {
    const first = catalog('a', ['green-grass'], 1);
    first.jobs = [{ tool: 'green-grass', parent_id: null, status: 'ready', source_signature: 'a',
      source_version: 1, has_preview: true, settings: {} } as EditJob];
    const plan = batchEditPlan(['1','2'], { 1: { catalog: first }, 2: { catalog: catalog('b', ['green-grass'], 1) } }, 'green-grass', {}, {});
    expect(plan).toMatchObject({ reason: '', remaining: 1, newPreviews: 1 });
  });
});
