import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { MediaFile } from '@/hooks/useShootFiles';
import { MediaGrid } from './MediaGrid';

const preview = (expires: number) => `/api/public/shoot-media/curation-preview/6022/12/2479?expires=${expires}&signature=${'a'.repeat(64)}`;
const hiddenFile = (url: string): MediaFile => ({ id: '12', shoot_id: 6022, filename: 'hidden.jpg', fileType: 'image/jpeg',
  workflowStage: 'verified', media_type: 'edited', is_hidden: true, media_curation_scope: 'customer',
  can_download: false, can_manage_visibility: true, web_url: url, thumb_url: url, grid_url: url });
beforeEach(() => {
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it.each(['grid', 'list'].flatMap(viewMode => [false, true].map(manual => ({ viewMode: viewMode as 'grid' | 'list', manual }))))(
  'recovers a hidden preview in $viewMode manual=$manual without changing selection', ({ viewMode, manual }) => {
    const props = { viewMode, selectedFiles: new Set(['12']), canSelect: true, onSelectionChange: vi.fn(), onFileClick: vi.fn(),
      getImageUrl: () => '/private-original.jpg', getSrcSet: () => '', isImage: () => true, isClient: true,
      sortOrder: manual ? 'manual' as const : 'time' as const, manualSortActive: manual };
    const { container, rerender } = render(<MediaGrid {...props} files={[hiddenFile(preview(1900000000))]} />);
    fireEvent.error(screen.getByAltText('hidden.jpg'));
    expect((container.querySelector('.file-fallback') as HTMLElement).style.display).toBe('flex');
    rerender(<MediaGrid {...props} files={[hiddenFile(preview(1900000900))]} />);
    const image = screen.getByAltText('hidden.jpg') as HTMLImageElement;
    fireEvent.load(image);
    expect(image.style.display).not.toBe('none');
    expect(container.querySelector('.file-fallback')).toBeNull();
    expect(container.innerHTML).not.toContain('/private-original.jpg');
    expect(container.querySelector('[role="checkbox"][aria-checked="true"]')).not.toBeNull();
    expect(props.onSelectionChange).not.toHaveBeenCalled();
  },
);
