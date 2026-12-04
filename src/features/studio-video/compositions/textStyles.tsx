import type React from 'react';
import { resolveSrc } from './resolveSrc';
import { AbsoluteFill, Easing, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

/**
 * Animated text library. Every style enters with its own motion, holds, and leaves with a
 * short shared exit so overlapping items never pop. Sizes scale with the frame's short side,
 * positions keep to a safe area (wider at the bottom of portrait video for social app chrome),
 * and long strings shrink to fit instead of overflowing.
 */

export interface BrandCard {
  name?: string | null;
  agentName?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  logoUrl?: string | null;
  primary?: string | null;
  accent?: string | null;
}

export interface TextStyleProps {
  content: string;
  position: string;
  durationInFrames: number;
  brand?: BrandCard | null;
}

const SANS = '"Inter", "Helvetica Neue", Arial, sans-serif';
const SERIF = '"Cormorant Garamond", "Playfair Display", Georgia, "Times New Roman", serif';
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

/** Unit: 1% of the frame's short side, so both aspect ratios read the same. */
function useUnit() {
  const { width, height } = useVideoConfig();
  return Math.min(width, height) / 100;
}

/** Shrink a base size so `chars` characters fit in `maxWidth` pixels. */
export function fitSize(base: number, chars: number, maxWidth: number, charWidth = 0.56) {
  if (chars <= 0) return base;
  return Math.max(base * 0.45, Math.min(base, maxWidth / (chars * charWidth)));
}

function Placement({ position, children }: { position: string; children: React.ReactNode }) {
  const { width, height } = useVideoConfig();
  const portrait = height > width;
  const padX = width * (portrait ? 0.08 : 0.06);
  const padTop = height * (portrait ? 0.12 : 0.08);
  const padBottom = height * (portrait ? 0.2 : 0.1);
  const alignItems = position === 'lower-left' ? 'flex-start' : position === 'lower-right' ? 'flex-end' : 'center';
  const justifyContent = position === 'top' ? 'flex-start' : position === 'center' ? 'center' : 'flex-end';
  const textAlign = position === 'lower-left' ? 'left' : position === 'lower-right' ? 'right' : 'center';
  return (
    <AbsoluteFill style={{ padding: `${padTop}px ${padX}px ${padBottom}px`, display: 'flex', flexDirection: 'column', alignItems, justifyContent, textAlign }}>
      {children}
    </AbsoluteFill>
  );
}

/** Shared exit: last 12 frames fade and drift up slightly. */
function Exit({ durationInFrames, children }: { durationInFrames: number; children: React.ReactNode }) {
  const frame = useCurrentFrame();
  const unit = useUnit();
  const start = Math.max(0, durationInFrames - 12);
  return (
    <AbsoluteFill style={{
      opacity: interpolate(frame, [start, durationInFrames], [1, 0], { ...clamp, easing: Easing.in(Easing.quad) }),
      translate: `0 ${interpolate(frame, [start, durationInFrames], [0, -unit * 1.2], clamp)}px`,
    }}>{children}</AbsoluteFill>
  );
}

const shadow = '0 2px 24px rgba(0,0,0,0.45), 0 1px 3px rgba(0,0,0,0.5)';

/** Word-by-word rise with a spring and a small stagger. */
const KineticRise: React.FC<TextStyleProps> = ({ content }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const unit = useUnit();
  const size = fitSize(unit * 7, content.length, width * 0.85 * 2);
  return (
    <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: size, lineHeight: 1.08, color: 'white', letterSpacing: '-0.02em', textShadow: shadow, maxWidth: width * 0.85 }}>
      {content.split(/\s+/).map((word, i) => {
        const s = spring({ frame: frame - i * 3, fps, config: { damping: 18, stiffness: 140, mass: 0.7 } });
        return (
          <span key={i} style={{ display: 'inline-block', overflow: 'hidden', verticalAlign: 'bottom', marginRight: '0.25em' }}>
            <span style={{ display: 'inline-block', translate: `0 ${(1 - s) * 105}%`, opacity: Math.min(1, s * 1.5) }}>{word}</span>
          </span>
        );
      })}
    </div>
  );
};

/** The line rises out of a hard mask while an underline draws beneath it. */
const MaskReveal: React.FC<TextStyleProps> = ({ content, brand }) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = useUnit();
  const size = fitSize(unit * 6.2, content.length, width * 0.8);
  const rise = interpolate(frame, [4, 22], [110, 0], { ...clamp, easing: EASE_OUT });
  const line = interpolate(frame, [0, 18], [0, 1], { ...clamp, easing: EASE_OUT });
  return (
    <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'inherit' }}>
      <div style={{ overflow: 'hidden', paddingBottom: unit * 0.6 }}>
        <div style={{ translate: `0 ${rise}%`, fontFamily: SANS, fontWeight: 600, fontSize: size, color: 'white', letterSpacing: '-0.01em', textShadow: shadow }}>{content}</div>
      </div>
      <div style={{ height: Math.max(2, unit * 0.35), width: '100%', background: brand?.accent || 'white', scale: `${line} 1`, transformOrigin: 'left center' }} />
    </div>
  );
};

/** Wide-tracked serif that tightens as it fades in: the quiet luxury title. */
const SerifFade: React.FC<TextStyleProps> = ({ content }) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = useUnit();
  const size = fitSize(unit * 7.5, content.length, width * 0.8, 0.5);
  return (
    <div style={{
      fontFamily: SERIF, fontWeight: 500, fontSize: size, color: 'white', textShadow: shadow,
      opacity: interpolate(frame, [0, 26], [0, 1], { ...clamp, easing: Easing.out(Easing.quad) }),
      letterSpacing: `${interpolate(frame, [0, 40], [0.35, 0.06], { ...clamp, easing: EASE_OUT })}em`,
      filter: `blur(${interpolate(frame, [0, 20], [6, 0], clamp)}px)`,
    }}>{content}</div>
  );
};

/** Characters typed in at a steady rhythm with a blinking caret. */
const Typewriter: React.FC<TextStyleProps> = ({ content }) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = useUnit();
  const size = fitSize(unit * 5, content.length, width * 0.8, 0.6);
  const shown = Math.min(content.length, Math.floor(Math.max(0, frame - 3) / 1.6));
  const caret = shown < content.length || Math.floor(frame / 15) % 2 === 0;
  return (
    <div style={{ fontFamily: '"JetBrains Mono", "SFMono-Regular", Consolas, monospace', fontSize: size, color: 'white', background: 'rgba(10,10,10,0.55)', padding: `${unit * 0.8}px ${unit * 1.6}px`, borderRadius: unit * 0.6 }}>
      {content.slice(0, shown)}
      <span style={{ opacity: caret ? 1 : 0, marginLeft: 2 }}>▍</span>
    </div>
  );
};

/** Brand-coloured bar slides in, then the text slides out from behind it. */
const LowerThird: React.FC<TextStyleProps> = ({ content, brand }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const unit = useUnit();
  const [title, subtitle] = content.split('\n');
  const bar = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 16 });
  const text = spring({ frame: frame - 7, fps, config: { damping: 200 }, durationInFrames: 18 });
  const size = fitSize(unit * 5.4, title.length, width * 0.6);
  return (
    <div style={{ display: 'flex', alignItems: 'stretch', gap: unit * 1.4 }}>
      <div style={{ width: Math.max(4, unit * 0.7), background: brand?.accent || '#f3c969', scale: `1 ${bar}`, transformOrigin: 'center bottom' }} />
      <div style={{ overflow: 'hidden', textAlign: 'left' }}>
        <div style={{ translate: `${(text - 1) * 105}% 0`, background: 'rgba(12,12,14,0.62)', padding: `${unit * 1}px ${unit * 1.8}px`, backdropFilter: 'blur(8px)' }}>
          <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: size, color: 'white', letterSpacing: '-0.01em' }}>{title}</div>
          {subtitle ? <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: size * 0.55, color: 'rgba(255,255,255,0.82)', marginTop: unit * 0.3, letterSpacing: '0.04em', textTransform: 'uppercase' }}>{subtitle}</div> : null}
        </div>
      </div>
    </div>
  );
};

/** Price pill pops with overshoot, then the figure counts up to the final value. */
const PricePop: React.FC<TextStyleProps> = ({ content, brand }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const unit = useUnit();
  const pop = spring({ frame, fps, config: { damping: 9, stiffness: 160, mass: 0.6 } });
  const match = content.match(/^(\D*)([\d,]+(?:\.\d+)?)(.*)$/);
  let label = content;
  if (match) {
    const target = Number(match[2].replace(/,/g, ''));
    const value = Math.round(target * interpolate(frame, [4, 30], [0.82, 1], { ...clamp, easing: EASE_OUT }));
    label = `${match[1]}${value.toLocaleString('en-US')}${match[3]}`;
  }
  return (
    <div style={{
      scale: String(Math.max(0, pop)), fontFamily: SANS, fontWeight: 800, fontSize: unit * 7.5, color: brand?.primary ? 'white' : '#141414',
      background: brand?.primary || '#ffffff', padding: `${unit * 0.9}px ${unit * 2.6}px`, borderRadius: unit * 10,
      boxShadow: '0 12px 40px rgba(0,0,0,0.35)', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em',
    }}>{label}</div>
  );
};

/** A map pin drops in with a bounce, then the address rises beside it. */
const AddressPin: React.FC<TextStyleProps> = ({ content, brand }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const unit = useUnit();
  const [street, city] = content.split('\n');
  const drop = spring({ frame, fps, config: { damping: 10, stiffness: 180 } });
  const text = interpolate(frame, [8, 26], [0, 1], { ...clamp, easing: EASE_OUT });
  const size = fitSize(unit * 5.6, street.length, width * 0.7);
  const pin = brand?.accent || '#e4473b';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: unit * 1.6 }}>
      <svg width={unit * 5} height={unit * 6.5} viewBox="0 0 40 52" style={{ translate: `0 ${(1 - drop) * -unit * 12}px`, opacity: Math.min(1, drop * 2), filter: 'drop-shadow(0 6px 10px rgba(0,0,0,0.4))' }}>
        <path d="M20 0C9 0 0 8.7 0 19.5 0 34 20 52 20 52s20-18 20-32.5C40 8.7 31 0 20 0z" fill={pin} />
        <circle cx="20" cy="19" r="7.5" fill="white" />
      </svg>
      <div style={{ textAlign: 'left', opacity: text, translate: `0 ${(1 - text) * unit * 2}px` }}>
        <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: size, color: 'white', textShadow: shadow, letterSpacing: '-0.01em' }}>{street}</div>
        {city ? <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: size * 0.6, color: 'rgba(255,255,255,0.88)', textShadow: shadow }}>{city}</div> : null}
      </div>
    </div>
  );
};

/** "4 Beds | 3 Baths | 2,450 Sq Ft": each stat counts up in turn, separated by hairlines. */
const StatRow: React.FC<TextStyleProps> = ({ content }) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = useUnit();
  const stats = content.split('|').map((s) => s.trim()).filter(Boolean).slice(0, 4);
  const portrait = useVideoConfig().height > width;
  return (
    <div style={{ display: 'flex', flexDirection: portrait && stats.length > 3 ? 'column' : 'row', alignItems: 'center', gap: unit * 2.4, background: 'rgba(12,12,14,0.55)', padding: `${unit * 1.4}px ${unit * 3}px`, borderRadius: unit * 1.2, backdropFilter: 'blur(10px)' }}>
      {stats.map((stat, i) => {
        const local = frame - i * 6;
        const p = interpolate(local, [0, 20], [0, 1], { ...clamp, easing: EASE_OUT });
        const m = stat.match(/^([\d,.]+)\s*(.*)$/);
        const number = m ? Number(m[1].replace(/,/g, '')) : null;
        const shown = number === null ? stat : Math.round(number * p).toLocaleString('en-US');
        return (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: unit * 2.4, opacity: p, translate: `0 ${(1 - p) * unit * 1.5}px` }}>
            {i > 0 && !(portrait && stats.length > 3) ? <div style={{ width: 1, height: unit * 8, background: 'rgba(255,255,255,0.35)' }} /> : null}
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: unit * 7.5, color: 'white', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{shown}</div>
              {m ? <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: unit * 2.4, color: 'rgba(255,255,255,0.78)', letterSpacing: '0.12em', textTransform: 'uppercase', marginTop: unit * 0.5 }}>{m[2]}</div> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/** Full-frame title card over a darkening scrim: small eyebrow, big serif title, rule. */
const ListingIntro: React.FC<TextStyleProps> = ({ content, brand }) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = useUnit();
  const [eyebrow, title, sub] = content.includes('\n') ? (content.split('\n').length === 2 ? ['', ...content.split('\n')] : content.split('\n')) : ['', content, ''];
  const scrim = interpolate(frame, [0, 18], [0, 0.42], clamp);
  const p = (from: number) => interpolate(frame, [from, from + 22], [0, 1], { ...clamp, easing: EASE_OUT });
  const size = fitSize(unit * 9, title.length, width * 0.82, 0.5);
  return (
    <AbsoluteFill style={{ background: `rgba(0,0,0,${scrim})`, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      {eyebrow ? <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: unit * 2.6, letterSpacing: '0.32em', textTransform: 'uppercase', color: brand?.accent || 'rgba(255,255,255,0.85)', opacity: p(4), marginBottom: unit * 1.6 }}>{eyebrow}</div> : null}
      <div style={{ fontFamily: SERIF, fontWeight: 500, fontSize: size, lineHeight: 1.02, color: 'white', opacity: p(8), translate: `0 ${(1 - p(8)) * unit * 3}px`, maxWidth: width * 0.84 }}>{title}</div>
      <div style={{ width: unit * 14, height: Math.max(2, unit * 0.2), background: 'rgba(255,255,255,0.8)', margin: `${unit * 2}px 0`, scale: `${p(16)} 1` }} />
      {sub ? <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: unit * 3.4, color: 'rgba(255,255,255,0.9)', opacity: p(20), letterSpacing: '0.06em' }}>{sub}</div> : null}
    </AbsoluteFill>
  );
};

/** Closing card in brand colours: logo, agent, contact lines in sequence. */
const BrandOutro: React.FC<TextStyleProps> = ({ content, brand }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const unit = useUnit();
  const bg = brand?.primary || '#111214';
  const wipe = interpolate(frame, [0, 16], [0, 100], { ...clamp, easing: Easing.bezier(0.7, 0, 0.2, 1) });
  const logo = spring({ frame: frame - 10, fps, config: { damping: 14, stiffness: 120 } });
  const line = (i: number) => interpolate(frame, [18 + i * 5, 34 + i * 5], [0, 1], { ...clamp, easing: EASE_OUT });
  const lines = [brand?.agentName || content, brand?.phone, brand?.email, brand?.website].filter(Boolean) as string[];
  return (
    <AbsoluteFill style={{ clipPath: `circle(${wipe * 1.5}% at 50% 50%)`, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      {brand?.logoUrl ? <Img src={resolveSrc(brand.logoUrl)} style={{ maxWidth: unit * 34, maxHeight: unit * 14, objectFit: 'contain', scale: String(Math.max(0, logo)), marginBottom: unit * 3 }} /> : null}
      {brand?.name && !brand.logoUrl ? <div style={{ fontFamily: SERIF, fontSize: unit * 8, color: 'white', scale: String(Math.max(0, logo)), marginBottom: unit * 2 }}>{brand.name}</div> : null}
      {lines.map((text, i) => (
        <div key={i} style={{ fontFamily: SANS, fontWeight: i === 0 ? 700 : 500, fontSize: unit * (i === 0 ? 6 : 3.6), color: i === 0 ? 'white' : 'rgba(255,255,255,0.82)', opacity: line(i), translate: `0 ${(1 - line(i)) * unit * 1.5}px`, marginTop: unit * (i === 0 ? 0 : 0.8) }}>{text}</div>
      ))}
      {brand?.accent ? <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: unit * 0.8, background: brand.accent, scale: `${line(lines.length)} 1` }} /> : null}
    </AbsoluteFill>
  );
};

const STYLES: Record<string, React.FC<TextStyleProps>> = {
  'kinetic-rise': KineticRise,
  'mask-reveal': MaskReveal,
  'serif-fade': SerifFade,
  typewriter: Typewriter,
  'lower-third': LowerThird,
  'price-pop': PricePop,
  'address-pin': AddressPin,
  'stat-row': StatRow,
  'listing-intro': ListingIntro,
  'brand-outro': BrandOutro,
};

/** Styles that own the whole frame and ignore the position setting. */
const FULL_FRAME = new Set(['listing-intro', 'brand-outro']);

export const TEXT_STYLES = Object.keys(STYLES);

export const TextItem: React.FC<TextStyleProps & { style: string }> = ({ style, ...props }) => {
  const Style = STYLES[style] ?? KineticRise;
  return (
    <Exit durationInFrames={props.durationInFrames}>
      {FULL_FRAME.has(style) ? <Style {...props} /> : <Placement position={props.position}><Style {...props} /></Placement>}
    </Exit>
  );
};
