import { useEffect, useState, type ReactNode } from 'react';
import { AbsoluteFill, Img, useDelayRender, useVideoConfig } from 'remotion';
import type { EffectPoint } from '../types';
import type { MediaSource } from './ClipLayer';
import { between, center, ease, phase, pointOrigin, sampleColors } from './renderEffects';
import { resolveSrc } from './resolveSrc';

type Motion = { progress: number };
type Anchored = Motion & { anchor?: EffectPoint };

export function CloudShadow({ progress }: Motion) {
  return <AbsoluteFill style={{
    opacity: Math.sin(Math.PI * progress) * 0.62,
    background: 'radial-gradient(ellipse 45% 32% at 50% 65%, #1d273c66 1%, #29344b40 47%, transparent 76%)',
    transform: `translateX(${between(-38, 37, progress)}%)`, mixBlendMode: 'multiply',
  }} />;
}

const droplets = Array.from({ length: 18 }, (_, i) => ({
  x: (47 * i + 11) % 100, y: (29 * i + 17) % 100, speed: 0.33 + (i % 4) * 0.13, size: 2 + (i % 5),
}));

export function RainGlass({ progress, anchor = { x: 0.5, y: 0.36 } }: Anchored) {
  return <div style={{
    position: 'absolute', left: `${anchor.x * 100}%`, top: `${anchor.y * 100}%`, width: '40%', height: '57%',
    transform: 'translate(-50%, -50%)', opacity: between(0, 0.8, phase(progress, 0, 0.22)),
    overflow: 'hidden', maskImage: 'radial-gradient(ellipse closest-side, black 62%, transparent 100%)',
  }}>
    {droplets.map((drop, i) => <i key={i} style={{
      position: 'absolute', left: `${drop.x}%`, top: `${(drop.y + progress * drop.speed * 100) % 100}%`,
      height: `${drop.size}%`, width: 2, borderRadius: '100%',
      background: 'linear-gradient(transparent, #f1f7ffb8 74%, #d8e7fd88)',
      boxShadow: '1px 0 2px #0a173b44',
    }} />)}
  </div>;
}

export function FinishLight({ progress, anchor = center }: Anchored) {
  const x = anchor.x * 100;
  return <AbsoluteFill style={{
    background: `radial-gradient(ellipse 52% 65% at ${between(x - 60, x + 60, ease(progress))}% ${anchor.y * 100}%, #fff9 0%, #fff4 28%, transparent 72%)`,
    mixBlendMode: 'soft-light', opacity: Math.sin(Math.PI * progress) * 0.9,
  }} />;
}

export function FocusLayer({ progress, anchor = center, children }: Anchored & { children: ReactNode }) {
  const t = ease(phase(progress, 0.1, 0.8));
  const startingPoint = { x: 0.5, y: 0.71 };
  const near = { x: between(startingPoint.x, anchor.x, t), y: between(startingPoint.y, anchor.y, t) };
  return <>
    <AbsoluteFill style={{ filter: 'blur(12px)', transform: 'scale(1.025)' }}>{children}</AbsoluteFill>
    <AbsoluteFill style={{ maskImage: `radial-gradient(ellipse 38% 43% at ${pointOrigin(near)}, black 38%, transparent 95%)` }}>{children}</AbsoluteFill>
  </>;
}

export function TiltShift({ progress, anchor = center, children }: Anchored & { children: ReactNode }) {
  const centerLine = anchor.y * 100;
  return <>
    {children}
    <AbsoluteFill style={{
      filter: 'blur(15px)', transform: 'scale(1.025)', opacity: ease(phase(progress, 0, 0.35)),
      maskImage: `linear-gradient(to bottom, black 0%, transparent ${Math.max(3, centerLine - 14)}%, transparent ${Math.min(97, centerLine + 14)}%, black 100%)`,
    }}>{children}</AbsoluteFill>
  </>;
}

export function FeaturePin({ progress, anchor, label }: Motion & { anchor: EffectPoint; label: string }) {
  const { width, height } = useVideoConfig();
  const unit = Math.min(width, height) / 100;
  const show = ease(phase(progress, 0.13, 0.38));
  const right = anchor.x > 0.5;
  return <div style={{ position: 'absolute', top: `${anchor.y * 100}%`, left: `${anchor.x * 100}%`, opacity: show, fontFamily: 'sans-serif' }}>
    <span style={{
      display: 'block', height: `${unit * 2.45}px`, width: `${unit * 2.45}px`, borderRadius: '50%', backgroundColor: '#eefaf4',
      border: `${unit * 0.4}px solid #256752`, boxShadow: '0 2px 7px #0008', transform: 'translate(-50%, -50%)',
    }} />
    <span style={{
      position: 'absolute', [right ? 'right' : 'left']: unit * 2.5, top: 0, maxWidth: width * 0.44,
      minWidth: `${unit * 11}px`, transform: `translateY(-50%) translateX(${(1 - show) * (right ? 12 : -12)}px)`,
      padding: `${unit * 0.85}px ${unit * 1.3}px`, borderRadius: unit * 0.7,
      fontSize: unit * 2.15, lineHeight: 1.15, fontWeight: 600, color: '#fff', backgroundColor: '#142822ed', overflowWrap: 'anywhere',
    }}>{label}</span>
  </div>;
}

export function FloorPlanInset({ progress, source, anchor }: Motion & { source: MediaSource; anchor: EffectPoint }) {
  const { width, height } = useVideoConfig();
  const unit = Math.min(width, height) / 100;
  const show = ease(phase(progress, 0.04, 0.27));
  const pulse = between(0.9, 1.25, (1 + Math.sin(progress * Math.PI * 4)) / 2);
  return <div style={{
    position: 'absolute', right: unit * 4, bottom: unit * 6, padding: unit,
    borderRadius: unit * 0.9, backgroundColor: '#f8fbfa', color: '#203b36', boxShadow: '0 4px 20px #0008',
    opacity: show, transform: `translateY(${(1 - show) * 22}px)`, fontFamily: 'sans-serif',
  }}>
    <div style={{ position: 'relative' }}>
      <Img src={resolveSrc(source.src)} style={{ display: 'block', maxWidth: width * 0.41, maxHeight: height * 0.45, objectFit: 'contain' }} />
      <span style={{
        position: 'absolute', left: `${anchor.x * 100}%`, top: `${anchor.y * 100}%`, width: unit * 2.45, height: unit * 2.45,
        transform: `translate(-50%, -50%) scale(${pulse})`, backgroundColor: '#287b64', border: `${unit * 0.4}px solid white`,
        borderRadius: '50%', boxShadow: '0 0 0 3px #287b6477',
      }} />
    </div>
    <div style={{ paddingTop: unit * 0.65, fontSize: unit * 1.45, fontWeight: 700 }}>Floor plan</div>
  </div>;
}

export function TraceOverlay({ progress, points, closed }: Motion & { points: readonly EffectPoint[]; closed: boolean }) {
  const { width, height } = useVideoConfig();
  const coordinates = points.map(({ x, y }) => `${x * width},${y * height}`).join(' ');
  const lineWidth = Math.max(3, Math.round(Math.min(width, height) / 210));
  const draw = ease(phase(progress, 0.08, 0.7));
  const line = { stroke: closed ? '#f9e58a' : '#d8fff3', strokeWidth: lineWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, strokeDasharray: 1, strokeDashoffset: 1 - draw, pathLength: 1 };
  return <svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, filter: 'drop-shadow(0 2px 5px #000a)' }}>
    {closed ? <polygon points={coordinates} {...line} fill={`rgb(255 225 104 / ${ease(phase(progress, 0.6, 0.84)) * 0.23})`} />
      : <polyline points={coordinates} {...line} fill="none" />}
  </svg>;
}

export function PaletteOverlay({ progress, source }: Motion & { source: MediaSource }) {
  const { width, height } = useVideoConfig();
  const unit = Math.min(width, height) / 100;
  const { delayRender, continueRender } = useDelayRender();
  const [colors, setColors] = useState<string[]>([]);
  const src = resolveSrc(source.src);
  useEffect(() => {
    const handle = delayRender('Read property photo colors');
    const image = new window.Image();
    let settled = false;
    const complete = () => {
      if (settled) return;
      settled = true;
      continueRender(handle);
    };
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
          setColors(sampleColors(ctx.getImageData(0, 0, canvas.width, canvas.height).data));
        }
      } catch { /* A preview with a cross-origin photo can still show the original image. */ }
      complete();
    };
    image.onerror = complete;
    image.src = src;
    return () => { image.onload = null; image.onerror = null; complete(); };
  }, [src, delayRender, continueRender]);
  if (!colors.length) return null;
  return <div style={{
    position: 'absolute', left: unit * 5, bottom: unit * 5, display: 'flex', alignItems: 'center', gap: unit * 0.7,
    opacity: ease(phase(progress, 0.17, 0.42)),
  }}>
    {colors.map((color, i) => <span key={color} style={{
      backgroundColor: color, width: unit * 5, height: unit * 5, border: `${unit * 0.28}px solid white`,
      boxShadow: '0 3px 8px #0006', transform: `translateY(${(1 - ease(phase(progress, 0.18 + i * 0.07, 0.43 + i * 0.07))) * 20}px)`,
    }} />)}
  </div>;
}

export function MagazineCover({ progress, label }: Motion & { label?: string }) {
  const { width, height } = useVideoConfig();
  const unit = Math.min(width, height) / 100;
  const reveal = ease(phase(progress, 0.08, 0.45));
  return <AbsoluteFill style={{
    padding: unit * 5, background: 'linear-gradient(180deg,#111a,transparent 60%,#1117)', color: '#fffdf6',
    fontFamily: 'Georgia, serif', opacity: reveal,
  }}>
    <div style={{
      height: '100%', border: `${unit * 0.18}px solid #fff9`, padding: unit * 3,
      fontSize: unit * 8.3, letterSpacing: '-0.04em', lineHeight: 0.98, maxWidth: '100%',
      overflowWrap: 'anywhere', transform: `translateY(${(1 - reveal) * 16}px)`,
    }}>{label || 'Property Feature'}</div>
  </AbsoluteFill>;
}

export function KeyHandover({ progress, label }: Motion & { label?: string }) {
  const { width, height } = useVideoConfig();
  const unit = Math.min(width, height) / 100;
  const reveal = ease(phase(progress, 0.03, 0.39));
  return <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', backgroundColor: `rgb(10 17 16 / ${reveal * 0.43})`, color: '#fff9dd' }}>
    <svg viewBox="0 0 80 80" width={unit * 18} height={unit * 18} style={{ transform: `translateY(${(1 - reveal) * -60}px) rotate(${between(-45, 0, reveal)}deg)`, opacity: reveal }}>
      <path d="M34 34a15 15 0 1 0-9 7L57 73l7-7-6-6 6-6-5-5-6 6-18-18" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="22" cy="25" r="4" fill="currentColor" />
    </svg>
    {label ? <span style={{ maxWidth: '80%', textAlign: 'center', overflowWrap: 'anywhere', font: `600 ${unit * 4.1}px Georgia, serif`, opacity: reveal }}>{label}</span> : null}
  </AbsoluteFill>;
}
