import { describe, expect, it } from 'vitest';
import type { EditJob } from '@/services/lightboxAiEdits';
import { jobLabel } from './editLabels';

describe('vertical extension progress', () => {
  it('describes the outpaint step while preserving preparation and saving states', () => {
    const label = (phase: string) => jobLabel({ tool: 'extend-vertically', status: 'processing', phase } as EditJob);
    expect(label('preparing')).toBe('Preparing photo');
    expect(label('processing') + '…').toBe('Extending vertically…');
    expect(label('rendering') + '…').toBe('Extending vertically…');
    expect(label('finalizing')).toBe('Saving result');
  });
});
