import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditComparison } from './EditComparison';

afterEach(cleanup);

describe('comparison framing', () => {
  it.each([
    { originalWidth: 3000, originalHeight: 2000, outputWidth: 1500, outputHeight: 1000, fill: true },
    { originalWidth: 1500, originalHeight: 1000, outputWidth: 1550, outputHeight: 1040, fill: true },
    { originalWidth: 3000, originalHeight: 2000, outputWidth: 1000, outputHeight: 1500, fill: false },
    { originalWidth: 2400, originalHeight: 1200, outputWidth: 1500, outputHeight: 1000, fill: false },
  ])('compares $originalWidth × $originalHeight with $outputWidth × $outputHeight', ({
    originalWidth, originalHeight, outputWidth, outputHeight, fill,
  }) => {
    render(<EditComparison original="/source.jpg" edited="/edit.jpg" label="Edit" width={outputWidth} height={outputHeight}
      allowFill onError={vi.fn()} />);
    const source = screen.getByAltText('Before this edit');
    Object.defineProperties(source, { naturalWidth: { value: originalWidth }, naturalHeight: { value: originalHeight } });
    fireEvent.load(source);
    expect(screen.getByRole('slider').parentElement?.getAttribute('data-review-fill')).toBe(String(fill));
  });
});
