export interface ShootOverviewOrigin {
  rect: Pick<DOMRectReadOnly, 'left' | 'top' | 'width' | 'height'>;
  imageUrl?: string;
  trigger: HTMLElement;
}

export function captureShootOverviewOrigin(trigger: HTMLElement, explicitPreview?: HTMLElement | null): ShootOverviewOrigin {
  const previews = explicitPreview
    ? [explicitPreview]
    : Array.from(trigger.querySelectorAll<HTMLElement>('[data-shoot-overview-preview]'));

  for (const preview of previews) {
    const { left, top, width, height } = preview.getBoundingClientRect();
    if (!width || !height) continue;

    // Use the property image only, so service artwork logos and avatars never
    // get stretched as the overview opens.
    const image = preview instanceof HTMLImageElement ? preview : preview.querySelector<HTMLImageElement>(':scope > img');
    return {
      rect: { left, top, width, height },
      imageUrl: image?.complete && image.naturalWidth > 0 ? image.currentSrc || image.src : undefined,
      trigger,
    };
  }

  const { left, top, width, height } = trigger.getBoundingClientRect();
  return { rect: { left, top, width, height }, imageUrl: undefined, trigger };
}
