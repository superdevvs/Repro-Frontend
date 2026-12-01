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
