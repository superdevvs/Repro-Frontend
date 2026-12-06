import { useEffect, useRef, useState, type ReactNode } from 'react';

import { hasEffectSample } from './effectSamples';

const samplePath = (slug: string, ext: 'jpg' | 'mp4') => `${import.meta.env.BASE_URL}studio-video/effects/${slug}.${ext}`;

/**
 * An effect's thumbnail: a still of the effect that plays its short sample while the card around it
 * (the nearest button) is hovered or focused. Effects without a sample show the fallback instead.
 */
export function EffectThumb({ slug, className, fallback }: { slug: string; className?: string; fallback?: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [playing, setPlaying] = useState(false);
  const known = hasEffectSample(slug);

  useEffect(() => {
    const card = ref.current?.closest('button');
    if (!known || !card || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const on = () => setPlaying(true);
    const off = () => setPlaying(false);
    card.addEventListener('pointerenter', on); card.addEventListener('pointerleave', off);
    card.addEventListener('focus', on); card.addEventListener('blur', off);
    return () => {
      card.removeEventListener('pointerenter', on); card.removeEventListener('pointerleave', off);
      card.removeEventListener('focus', on); card.removeEventListener('blur', off);
    };
  }, [known]);

  if (!known) return <>{fallback ?? null}</>;
  return (
    <span ref={ref} className={className} data-effect-thumb aria-hidden="true" style={{ position: 'relative', display: 'block', overflow: 'hidden' }}>
      <img src={samplePath(slug, 'jpg')} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      {playing ? (
        <video src={samplePath(slug, 'mp4')} poster={samplePath(slug, 'jpg')} autoPlay muted loop playsInline preload="auto"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : null}
    </span>
  );
}
