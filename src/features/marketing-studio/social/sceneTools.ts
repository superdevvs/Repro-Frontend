import type { SocialDesign, SocialMedia, SocialScene } from './editorModel';
export const accept = 'image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime';
export const clock = (sec: number) =>
  [Math.floor(sec / 60), Math.floor(sec) % 60].map((n) => String(n).padStart(2, '0')).join(':');
export const seconds = (n: number) => Math.round(n * 10) / 10;

export function clipDuration(file: File): Promise<number> {
  const source = document.createElement('video');
  const url = URL.createObjectURL(file);
  return new Promise<number>((resolve, reject) => {
    const timer = setTimeout(fail, 12000);
    function fail() {
      reject(Error('This clip cannot be read. Try an H.264 MP4 video.'));
    }
    source.preload = 'metadata';
    source.onloadedmetadata = () => {
      clearTimeout(timer);
      if (source.videoWidth && Number.isFinite(source.duration) && source.duration > 0)
        resolve(source.duration);
      else fail();
    };
    source.onerror = () => {
      clearTimeout(timer);
      fail();
    };
    source.src = url;
  }).finally(() => URL.revokeObjectURL(url));
}

export function withPages(d: SocialDesign, scenes: SocialScene[]): SocialDesign {
  const cover = scenes.findIndex((s) => s.id === d.scenes[d.cover]?.id);
  const format = d.format === 'image' && scenes.length > 1 ? 'carousel' : d.format;
  return { ...d, format, scenes, cover: Math.max(0, cover) };
}
export function replaceMedia(s: SocialScene, media: SocialMedia): SocialScene {
  return {
    ...s,
    media,
    trim: 0,
    x: 0.5,
    y: 0.5,
    zoom: 1,
    alt: '',
    duration: media.kind === 'video' && media.duration ? Math.min(15, media.duration) : s.duration,
  };
}

export function observeCanvas(node: HTMLElement | null, widthPx: number, heightPx: number) {
  if (!node || typeof ResizeObserver === 'undefined') return;
  // Use the available canvas area after the panels and mobile drawer have reflowed.
  const measure = () => {
    const width = Math.min(node.clientWidth, (node.clientHeight * widthPx) / heightPx);
    if (width > 0) node.style.setProperty('--art-width', width + 'px');
  };
  const observer = new ResizeObserver(measure);
  observer.observe(node);
  measure();
  return () => observer.disconnect();
}
