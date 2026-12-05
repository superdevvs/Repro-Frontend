import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SIGNED_MEDIA_PREVIEW_REFRESH } from '@/utils/signedMediaPreview';
import { MediaThumbnailImage } from './MediaThumbnailImage';

const preview = (expires: number) => `/api/public/shoot-media/curation-preview/6022/12/2479?expires=${expires}&signature=${'a'.repeat(64)}`;
const renewal = vi.fn();
const fallback = <div data-testid="fallback">Image unavailable</div>;
beforeEach(() => { renewal.mockClear(); window.addEventListener(SIGNED_MEDIA_PREVIEW_REFRESH, renewal); });
afterEach(() => { cleanup(); window.removeEventListener(SIGNED_MEDIA_PREVIEW_REFRESH, renewal); });

it('requests one renewal for a failed signed source while showing the fallback', () => {
  render(<MediaThumbnailImage src={preview(1900000000)} alt="Hidden photo" fallback={fallback} />);
  const image = screen.getByAltText('Hidden photo') as HTMLImageElement;
  fireEvent.error(image);
  fireEvent.error(image);
  expect(renewal).toHaveBeenCalledTimes(1);
  expect(image.style.display).toBe('none');
  expect(screen.getByTestId('fallback')).toBeTruthy();
});

it('shows the renewed image instead of retaining an imperatively hidden thumbnail', () => {
  const { rerender } = render(<MediaThumbnailImage src={preview(1900000000)} alt="Hidden photo" fallback={fallback} />);
  fireEvent.error(screen.getByAltText('Hidden photo'));
  rerender(<MediaThumbnailImage src={preview(1900000900)} alt="Hidden photo" fallback={fallback} />);
  const image = screen.getByAltText('Hidden photo') as HTMLImageElement;
  expect(image.style.display).not.toBe('none');
  expect(screen.queryByTestId('fallback')).toBeNull();
  fireEvent.load(image);
  expect(screen.queryByTestId('fallback')).toBeNull();
  fireEvent.error(image);
  expect(renewal).toHaveBeenCalledTimes(2);
});

it('uses the browser-selected srcset URL and resets after the srcset changes', () => {
  const selected = new URL(preview(1900000000), window.location.origin).href;
  const common = { src: '/small.jpg', sizes: '180px', alt: 'Responsive photo', fallback, loading: 'lazy' as const, draggable: false };
  const { rerender } = render(<MediaThumbnailImage {...common} srcSet={`${selected} 600w`} />);
  const image = screen.getByAltText('Responsive photo') as HTMLImageElement;
  Object.defineProperty(image, 'currentSrc', { configurable: true, value: selected });
  fireEvent.error(image);
  expect((renewal.mock.calls[0][0] as CustomEvent).detail.url).toBe(selected);
  rerender(<MediaThumbnailImage {...common} srcSet={`${preview(1900000900)} 600w`} />);
  const renewedImage = screen.getByAltText('Responsive photo') as HTMLImageElement;
  expect(renewedImage.style.display).not.toBe('none');
  expect(renewedImage.getAttribute('sizes')).toBe('180px');
  expect(renewedImage.getAttribute('loading')).toBe('lazy');
  expect(renewedImage.draggable).toBe(false);
  expect(screen.queryByTestId('fallback')).toBeNull();
});

it('shows ordinary failures without requesting signed-preview authorization', () => {
  render(<MediaThumbnailImage src="/missing.jpg" alt="Ordinary photo" fallback={fallback} />);
  fireEvent.error(screen.getByAltText('Ordinary photo'));
  expect(screen.getByTestId('fallback')).toBeTruthy();
  expect(renewal).not.toHaveBeenCalled();
});

it('clears a transient failure on load and preserves supplied image event handlers', () => {
  const onLoad = vi.fn(), onError = vi.fn();
  render(<MediaThumbnailImage src="/photo.jpg" alt="Photo" fallback={fallback} onLoad={onLoad} onError={onError} style={{ opacity: 0.5 }} />);
  const image = screen.getByAltText('Photo') as HTMLImageElement;
  fireEvent.error(image);
  fireEvent.load(image);
  expect(image.style.display).not.toBe('none');
  expect(image.style.opacity).toBe('0.5');
  expect(screen.queryByTestId('fallback')).toBeNull();
  expect(onLoad).toHaveBeenCalledTimes(1);
  expect(onError).toHaveBeenCalledTimes(1);
});

const grid = (expires: number, signature: string, query = '') =>
  '/api/public/shoot-media/file/shoots/6032/grids/photo.jpg?expires=' + expires + '&signature=' + signature.repeat(64) + query;
const small = (url: string) => url.replace('/grids/', '/thumbnails/');

it('keeps the loaded DOM node and both image sources when only signatures change', () => {
  const initial = grid(1900000000, 'a');
  const newer = grid(1900000900, 'b');
  const common = { alt: 'Edited photo', fallback, sizes: '180px', assetRevision: '3' };
  const { rerender } = render(<MediaThumbnailImage {...common} src={initial} srcSet={small(initial) + ' 300w, ' + initial + ' 600w'} />);
  const image = screen.getByAltText('Edited photo');
  fireEvent.load(image);

  rerender(<MediaThumbnailImage {...common} src={newer} srcSet={small(newer) + ' 300w, ' + newer + ' 600w'} />);

  expect(screen.getByAltText('Edited photo')).toBe(image);
  expect(image.getAttribute('src')).toBe(initial);
  expect(image.getAttribute('srcset')).toBe(small(initial) + ' 300w, ' + initial + ' 600w');
});

it('switches an in-flight source to the newest URL immediately upon error', () => {
  const initial = grid(1900000000, 'a');
  const newer = grid(1900000900, 'b');
  const common = { alt: 'Edited photo', fallback };
  const { rerender } = render(<MediaThumbnailImage {...common} src={initial} />);
  const inFlight = screen.getByAltText('Edited photo');
  rerender(<MediaThumbnailImage {...common} src={newer} />);
  expect(screen.getByAltText('Edited photo')).toBe(inFlight);

  fireEvent.error(inFlight);
  const image = screen.getByAltText('Edited photo');
  expect(image.getAttribute('src')).toBe(newer);
  expect(screen.queryByTestId('fallback')).toBeNull();
  fireEvent.error(image);
  expect(screen.getByTestId('fallback')).toBeTruthy();

  const latest = grid(1900001800, 'c');
  rerender(<MediaThumbnailImage {...common} src={latest} />);
  expect(screen.getByAltText('Edited photo').getAttribute('src')).toBe(latest);
  expect(screen.queryByTestId('fallback')).toBeNull();
});

it('adopts the latest URL when the retained URL expires', () => {
  const now = vi.spyOn(Date, 'now').mockReturnValue(1900000000 * 1000);
  try {
    const initial = grid(1900000010, 'a');
    const newer = grid(1900000900, 'b');
    const common = { alt: 'Edited photo', fallback };
    const { rerender } = render(<MediaThumbnailImage {...common} src={initial} />);
    rerender(<MediaThumbnailImage {...common} src={newer} />);
    expect(screen.getByAltText('Edited photo').getAttribute('src')).toBe(initial);

    now.mockReturnValue(1900000010 * 1000);
    rerender(<MediaThumbnailImage {...common} src={newer} />);
    expect(screen.getByAltText('Edited photo').getAttribute('src')).toBe(newer);
  } finally {
    now.mockRestore();
  }
});

it.each([
  ['a shorter-lived URL', grid(1899999900, 'b'), '1', '600w'],
  ['another staff viewer', grid(1900000900, 'b', '&staff_viewer=9'), '1', '600w'],
  ['another URL version', grid(1900000900, 'b', '&v=2'), '1', '600w'],
  ['another asset revision', grid(1900000900, 'b'), '2', '600w'],
  ['another responsive rendition', grid(1900000900, 'b'), '1', '640w'],
  ['another file', grid(1900000900, 'b').replace('/photo.jpg', '/other.jpg'), '1', '600w'],
])('swaps immediately for %s', (_label, newer, assetRevision, width) => {
  const initial = grid(1900000000, 'a');
  const common = { alt: 'Edited photo', fallback, sizes: '180px' };
  const { rerender } = render(<MediaThumbnailImage {...common} src={initial} srcSet={initial + ' 600w'} assetRevision="1" />);
  rerender(<MediaThumbnailImage {...common} src={newer} srcSet={newer + ' ' + width} assetRevision={assetRevision} />);
  expect(screen.getByAltText('Edited photo').getAttribute('src')).toBe(newer);
});

it.each([
  '/api/public/shoot-media/curation-preview/6022/12/2479',
  '/api/public/shoot-media/file/shoots/6032/completed/photos/photo.jpg',
  'https://unrelated.test/api/public/shoot-media/file/shoots/6032/grids/photo.jpg',
])('does not retain an old signature for %s', path => {
  const initial = grid(1900000000, 'a').replace(/^[^?]+/, path);
  const newer = grid(1900000900, 'b').replace(/^[^?]+/, path);
  const common = { alt: 'Photo', fallback };
  const { rerender } = render(<MediaThumbnailImage {...common} src={initial} />);
  rerender(<MediaThumbnailImage {...common} src={newer} />);
  expect(screen.getByAltText('Photo').getAttribute('src')).toBe(newer);
});

it('leaves an inactive viewport placeholder without any image request', () => {
  const current = grid(1900000000, 'a');
  const common = { alt: 'Photo', fallback };
  const { rerender } = render(<MediaThumbnailImage {...common} />);
  expect(screen.getByAltText('Photo').getAttribute('src')).toBeNull();
  rerender(<MediaThumbnailImage {...common} src={current} />);
  expect(screen.getByAltText('Photo').getAttribute('src')).toBe(current);
});
