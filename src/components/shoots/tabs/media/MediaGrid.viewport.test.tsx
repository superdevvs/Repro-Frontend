import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { MediaFile } from '@/hooks/useShootFiles';
import { MediaGrid } from './MediaGrid';

const observers: ThumbnailObserver[] = [];

class ThumbnailObserver {
  targets = new Set<Element>();
  constructor(private callback: IntersectionObserverCallback, readonly options: IntersectionObserverInit) {
    observers.push(this);
  }
  observe = (element: Element) => { this.targets.add(element); };
  unobserve = (element: Element) => { this.targets.delete(element); };
  disconnect = vi.fn();
  reveal(element: Element) {
    expect(this.targets.has(element)).toBe(true);
    act(() => this.callback([{ target: element, isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver));
  }
}

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', ThumbnailObserver);
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }));
});
afterEach(() => { cleanup(); observers.length = 0; vi.unstubAllGlobals(); });

const photo = (id: string, filename = id + '.jpg'): MediaFile => ({
  id, filename, thumbnail_path: '/' + id + '.jpg', workflowStage: 'verified',
});
const gridProps = {
  getImageUrl: (file: MediaFile) => file.thumbnail_path || '',
  getSrcSet: (file: MediaFile) => file.thumbnail_path + ' 300w',
  isImage: () => true,
  canSelect: false,
  onSelectionChange: vi.fn(),
  onFileClick: vi.fn(),
  selectedFiles: new Set<string>(),
};

it.each(['grid', 'list'] as const)('only assigns sources to near-viewport photos in %s', viewMode => {
  const { container, unmount } = render(<div className="overflow-y-auto">
    <MediaGrid {...gridProps} files={[photo('first'), photo('second')]} viewMode={viewMode} />
  </div>);
  const images = screen.getAllByRole('img', { hidden: true });
  expect(images.every(image => !image.hasAttribute('src') && !image.hasAttribute('srcset'))).toBe(true);
  expect(observers).toHaveLength(1);
  const observer = observers[0];
  expect(observer.options.root).toBe(container.firstElementChild);
  expect(observer.targets.size).toBe(2);
  observer.reveal([...observer.targets][0]);
  expect(screen.getByAltText('first.jpg').getAttribute('src')).toBe('/first.jpg');
  expect(screen.getByAltText('first.jpg').getAttribute('srcset')).toBe('/first.jpg 300w');
  expect(screen.getByAltText('second.jpg').hasAttribute('src')).toBe(false);
  expect(observer.targets.size).toBe(1);
  unmount();
  expect(observer.disconnect).toHaveBeenCalledOnce();
});

it('requests a RAW bracket frame only after it becomes active', () => {
  const files = [1, 2, 3].map(sequence => ({ ...photo(String(sequence), String(sequence) + '.CR3'), sequence }));
  const stack = { id: 'one', files, coverFile: files[0], expectedSize: files.length };
  const rawStacks = new Map(files.map(file => [file.id, stack]));
  render(<MediaGrid {...gridProps} viewMode="grid" files={files} rawStacks={rawStacks} />);
  expect(observers).toHaveLength(1);
  expect(observers[0].targets.size).toBe(1);
  observers[0].reveal([...observers[0].targets][0]);
  expect(screen.getByAltText('1.CR3').getAttribute('src')).toBe('/1.jpg');
  expect(screen.getByAltText('2.CR3').hasAttribute('src')).toBe(false);
  expect(screen.getByAltText('3.CR3').hasAttribute('src')).toBe(false);

  fireEvent.click(screen.getByRole('button', { name: 'Next image in stack' }));
  expect(observers).toHaveLength(2);
  expect(observers[1].targets.size).toBe(1);
  observers[1].reveal([...observers[1].targets][0]);
  expect(screen.getByAltText('1.CR3').getAttribute('src')).toBe('/1.jpg');
  expect(screen.getByAltText('2.CR3').getAttribute('src')).toBe('/2.jpg');
  expect(screen.getByAltText('3.CR3').hasAttribute('src')).toBe(false);
});
