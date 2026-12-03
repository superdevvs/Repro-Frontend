type ImagePoint = { x: number; y: number };

function photoFrame(scroller: HTMLElement) {
  const image = scroller.querySelector<HTMLImageElement>('.media-viewer-photo img');
  if (!image?.naturalWidth || !image.naturalHeight) return null;
  const box = image.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  const fit = getComputedStyle(image).objectFit === 'cover' ? Math.max : Math.min;
  const scale = fit(box.width / image.naturalWidth, box.height / image.naturalHeight);
  const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
  const viewport = scroller.getBoundingClientRect();
  const layoutScale = scroller.offsetWidth ? viewport.width / scroller.offsetWidth || 1 : 1;
  const rail = parseFloat(getComputedStyle(scroller).getPropertyValue('--viewer-rail-clearance')) || 0;
  // Center of the unobscured viewport, measured from the full photograph's top-left.
  const x = scroller.clientLeft + scroller.clientWidth / 2 - (box.left - viewport.left + (box.width - width) / 2) / layoutScale;
  const y = scroller.clientTop + Math.max(scroller.clientHeight - rail, 0) / 2 - (box.top - viewport.top + (box.height - height) / 2) / layoutScale;
  return { width: width / layoutScale, height: height / layoutScale, x, y };
}

export function readZoomAnchor(scroller: HTMLElement | null): ImagePoint | null {
  const frame = scroller && photoFrame(scroller);
  return frame ? { x: frame.x / frame.width, y: frame.y / frame.height } : null;
}

export function restoreZoomAnchor(scroller: HTMLElement, anchor: ImagePoint | null) {
  const frame = anchor && photoFrame(scroller);
  scroller.scrollTo({
    left: frame ? scroller.scrollLeft + anchor.x * frame.width - frame.x : (scroller.scrollWidth - scroller.clientWidth) / 2,
    top: frame ? scroller.scrollTop + anchor.y * frame.height - frame.y : (scroller.scrollHeight - scroller.clientHeight) / 2,
  });
}
