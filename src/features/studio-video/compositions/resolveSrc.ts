import { staticFile } from 'remotion';

/** `static:name.jpg` points into the render bundle's public folder; anything else is a URL. */
export const resolveSrc = (src: string) => (src.startsWith('static:') ? staticFile(src.slice(7)) : src);
