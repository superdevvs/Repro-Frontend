import { describe, expect, it, vi } from 'vitest';
import { captureShootOverviewOrigin } from './shootOverviewOrigin';

describe('captureShootOverviewOrigin', () => {
  it('uses the visible thumbnail when a row renders separate mobile and desktop previews', () => {
    const trigger = document.createElement('div');
    const hiddenPreview = document.createElement('div');
    const visiblePreview = document.createElement('div');
    const image = document.createElement('img');
    image.src = 'https://images.example.test/thumbnail.jpg';
    Object.defineProperties(image, {
      complete: { value: true },
      naturalWidth: { value: 400 },
    });
    hiddenPreview.setAttribute('data-shoot-overview-preview', '');
    visiblePreview.setAttribute('data-shoot-overview-preview', '');
    visiblePreview.append(image);
    trigger.append(hiddenPreview, visiblePreview);
    vi.spyOn(visiblePreview, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 80, 120, 90));

    expect(captureShootOverviewOrigin(trigger)).toEqual({
      rect: { left: 40, top: 80, width: 120, height: 90 },
      imageUrl: image.src,
      trigger,
    });
  });

  it('uses the card bounds without borrowing the row’s decorative images', () => {
    const trigger = document.createElement('div');
    const avatar = document.createElement('img');
    avatar.src = 'https://images.example.test/avatar.jpg';
    trigger.append(avatar);
    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(new DOMRect(16, 100, 550, 84));

    expect(captureShootOverviewOrigin(trigger)).toEqual({
      rect: { left: 16, top: 100, width: 550, height: 84 },
      trigger,
    });
  });
});
