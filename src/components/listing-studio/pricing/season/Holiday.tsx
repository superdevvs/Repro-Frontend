import { createContext, memo, useContext, useEffect, useId, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import './Holiday.css';

// One holiday season. All three New York midnights fall in Eastern Standard Time.
const start = Date.parse('2026-12-23T00:00:00-05:00');
const newYear = Date.parse('2026-12-27T00:00:00-05:00');
const end = Date.parse('2027-01-11T00:00:00-05:00');
type Phase = 'christmas' | 'newyear';
function phaseAt(time: number): Phase | null {
  return time < start || time >= end ? null : time < newYear ? 'christmas' : 'newyear';
}

const Season = createContext<{
  phase: Phase | null;
  still: boolean;
  reduced: boolean;
  paused: boolean;
  toggle: () => void;
}>({ phase: null, still: true, reduced: false, paused: false, toggle: () => undefined });

export function HolidayProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState(() => phaseAt(Date.now()));
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (Date.now() >= end) {
      setPhase(null);
      return;
    }
    let timer: number | undefined;
    const sync = () => {
      const now = Date.now();
      setPhase(phaseAt(now));
      setHidden(document.hidden);
      window.clearTimeout(timer);
      const next = [start, newYear, end].find(time => time > now);
      if (next) timer = window.setTimeout(sync, Math.min(next - now, 2_147_483_646));
    };
    sync();
    window.addEventListener('pageshow', sync);
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pageshow', sync);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  useEffect(() => {
    if (!phase) return;
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media) return;
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener?.('change', sync);
    return () => media.removeEventListener?.('change', sync);
  }, [phase]);

  return (
    <Season.Provider value={{ phase, paused, reduced, still: paused || reduced || hidden, toggle: () => setPaused(p => !p) }}>
      {children}
    </Season.Provider>
  );
}

// Deterministic positions keep the flakes still across React renders and server hydration.
function randomSource(seed: number) {
  return () => {
    seed = seed * 16807 % 2147483647;
    return (seed - 1) / 2147483646;
  };
}
const fixed = (n: number) => n.toFixed(2);
const artId = (id: string) => 'ls-holiday-' + id.replace(/[^a-zA-Z0-9_-]/g, '');
const delayStyle = (s: number) => ({ animationDelay: `-${s}s` });

function glint(x: number, y: number, r: number, fill: string, delay: number) {
  return <path className="ls-holiday-glint" style={delayStyle(delay)}
    transform={`translate(${x} ${y}) scale(${r})`} fill={fill}
    d="M0-1Q.06-.08 .83 0Q.06.08 0 1Q-.06.08-.83 0Q-.06-.08 0-1Z" />;
}

function Crystal() {
  return <svg viewBox="-10 -10 20 20" stroke="currentColor" fill="none" strokeWidth="1.3" strokeLinecap="round">
    {Array.from({ length: 6 }, (_, k) => <path key={k} d="M0 0V-9M-2.5-6.8 0-4.7 2.5-6.8" transform={`rotate(${60 * k})`} />)}
  </svg>;
}

const Snowfall = memo(function Snowfall({ index }: { index: number }) {
  const random = randomSource(1050 + index * 91);
  const flakes = Array.from({ length: 26 }, (_, n) => {
    const large = n % 9 === 0;
    const diameter = large ? 8 + random() * 5 : 1 + random() ** 2 * 3;
    const seconds = 5 + random() * 7;
    const x = n % 3 === 0 ? 48 + random() * 50 : random() * 100;
    const style = {
      width: fixed(diameter) + 'px', height: fixed(diameter) + 'px',
      '--ls-dx': fixed(random() * 47 - 23) + 'px',
      '--ls-peak': fixed(.41 + .55 * random()),
      '--ls-duration': fixed(seconds) + 's',
      '--ls-age': '-' + fixed(random() * seconds) + 's',
      left: fixed(x) + '%', '--ls-rest': fixed(random() * 90) + '%',
    } as CSSProperties;
    return <i key={n} className={large ? 'ls-holiday-crystal' : undefined} style={style}>{large && <Crystal />}</i>;
  });
  return <div className="ls-holiday-fall">{flakes}</div>;
});

const caps = [
  'M-1 34 Q-2 16 11 12 C21 8 23 10 31 6 Q40 2 52 5 C69 3 85 11 101 9 C114 7 126 12 143 10 C156 7 162 5 176 7 C190 8 205 3 222 8 C239 11 248 8 258 6 S281 10 292 9 Q320 7 321 34 Q319 43 315 39 C311 34 313 24 302 26 Q297 26 292 30 Q285 34 278 28 C264 22 260 27 248 26 Q242 25 240 31 C238 39 232 35 231 30 Q229 25 220 26 C198 27 190 23 174 25 Q168 26 161 30 Q156 33 148 28 C134 24 126 27 114 25 C101 23 93 28 83 26 C63 21 57 30 38 26 Q30 25 27 30 C24 34 19 32 16 29 Q10 26 6 36 Q1 44 -1 34Z',
  'M-1 32 C0 10 20 10 33 9 Q45 4 59 7 C68 9 80 5 88 6 Q99 6 107 9 C126 12 144 4 159 9 C173 12 184 8 196 9 Q213 10 225 6 C244 2 249 8 266 6 Q281 2 294 9 Q320 10 321 34 C321 41 316 42 313 34 Q312 27 303 28 C290 31 292 23 280 26 Q276 27 273 31 C270 36 262 36 260 31 Q256 24 244 27 Q229 29 221 26 C211 24 196 30 187 26 C165 22 158 30 141 26 Q121 22 112 30 Q105 36 98 31 C89 25 74 26 65 27 Q52 29 37 25 Q29 24 21 27 C18 30 16 26 12 29 C8 30 10 40 5 41 Q-1 42 -1 32Z',
  'M-1 35 Q-1 18 11 13 C22 7 28 11 43 7 Q57 3 75 9 Q89 11 103 8 C121 4 124 8 136 7 C150 3 162 7 171 9 Q196 11 209 7 C229 1 241 7 255 8 Q266 8 277 5 Q285 3 298 9 Q320 13 321 32 C321 39 316 41 314 34 C308 21 301 29 295 28 Q288 26 282 30 C279 34 274 35 270 30 C264 24 256 27 244 27 Q228 28 221 24 Q214 23 205 28 C198 31 194 26 186 30 Q176 35 171 29 C162 23 140 26 132 26 C120 25 113 30 102 27 Q86 24 76 26 C67 28 54 26 42 27 Q33 27 27 25 Q22 24 20 30 C19 33 16 32 14 30 Q8 25 6 35 C4 43 -1 41 -1 35Z'
 ];

const SnowCap = memo(function SnowCap({ index }: { index: number }) {
  const id = artId(useId());
  const random = randomSource(4312 + index * 211);
  const shape = caps[index % caps.length];
  // Batch the 230 grains by tint and opacity instead of allocating an element per grain.
  const grains = Array<string>(12).fill('');
  for (let i = 0; i < 230; i++) {
    const x = fixed(random() * 322), y = fixed(4 + random() * 25), r = fixed(.15 + random() ** 2 * .9);
    const bucket = (random() > .3 ? 0 : 6) + Math.floor(random() * 6);
    grains[bucket] += `M${x} ${y}h.01`;
    // Thickness is encoded by a tiny circular arc with matching radius.
    grains[bucket] += `a${r} ${r} 0 1 0 .01 0Z`;
  }
  return <svg className="ls-holiday-cap" preserveAspectRatio="none" viewBox="-2 0 324 44">
    <defs>
      <linearGradient id={id + 'a'} gradientUnits="userSpaceOnUse" x1="0" y1="5" x2="0" y2="35">
        <stop stopColor="#fff" /><stop offset=".34" stopColor="#f5fbff" /><stop offset=".58" stopColor="#e3f1ff" />
        <stop offset=".76" stopColor="#b4d7f8" /><stop offset="1" stopColor="#82b7ed" />
      </linearGradient>
      <clipPath id={id + 'c'}><path d={shape} /></clipPath>
      <radialGradient id={id + 'b'} cx=".3" cy=".2" r=".8">
        <stop stopColor="white" /><stop offset="1" stopColor="#e2f3ff" stopOpacity="0" />
      </radialGradient>
    </defs>
    <g transform={index === 3 ? 'translate(320 0) scale(-1 1)' : undefined}>
      <path d={shape} fill={`url(#${id}a)`} stroke="#d5e9ff" strokeWidth=".6" />
      <g clipPath={`url(#${id}c)`}>
        {Array.from({ length: 13 }, (_, n) => <ellipse key={n} cx={n * 29 - 9} cy={fixed(10 + random() * 9)}
          rx={fixed(12 + random() * 31)} ry="8" fill={`url(#${id}b)`} />)}
        <path d={shape} transform="translate(.1 3.8)" stroke="#fff" strokeWidth="9" fill="none" opacity=".48" />
        <path d={shape} transform="translate(0 -1.2)" stroke="#fff" strokeWidth="1.55" fill="none" opacity=".73" />
        {grains.map((d, n) => <path key={n} d={d} fill={n < 6 ? 'white' : '#609ae3'} opacity={.23 + (n % 6) * .1} />)}
      </g>
      {glint(38 + index * 11, 7, 5.8, 'white', index)}
      {glint(167 + index * 14, 9, 3.5, 'white', index + .8)}
      {glint(287 - index * 7, 8, 6.5, 'white', index + 1.6)}
    </g>
  </svg>;
});

const palette = [
  ['ruby', '#ff948c', '#ed243d', '#77051e', '#ff6172'],
  ['honey', '#fff4ad', '#ffb634', '#9e4b0a', '#ffe46f'],
  ['sky', '#e4f9ff', '#3799fe', '#032f98', '#6ec9ff'],
  ['silver', '#fff', '#d3e5f9', '#617ca7', '#dff2ff'],
];

function GlassColors({ id }: { id: string }) {
  return <defs>
    {palette.map(([key, a, b, c, d]) =>
      <radialGradient key={key} id={id + key} cx=".32" cy=".24" r=".8">
        <stop stopColor={a} /><stop offset=".35" stopColor={b} /><stop offset=".86" stopColor={c} /><stop offset="1" stopColor={d} />
      </radialGradient>)}
    <linearGradient id={id + 'foil'} x2=".7" y2="1">
      <stop stopColor="#fffed7" /><stop offset=".3" stopColor="#ffcf5d" /><stop offset=".52" stopColor="#f79725" />
      <stop offset=".77" stopColor="#fff1a6" /><stop offset="1" stopColor="#bf6111" />
    </linearGradient>
  </defs>;
}

function sphere(id: string, x: number, y: number, size: number, tint: string, striped = false) {
  return <g transform={`translate(${x} ${y}) scale(${size / 10})`}>
    <rect x="-2.6" y="-12.2" width="5.2" height="4" rx="1" fill={`url(#${id}foil)`} stroke="#fff6b9" strokeWidth=".35" />
    <circle r="10" fill={`url(#${id + tint})`} stroke="#ffffff98" strokeWidth=".68" />
    {striped && <>
      <path d="M-9-4 Q0 1 9-4 M-9 2 Q0 8 9 2" stroke="#ffe7ac" fill="none" strokeWidth=".8" />
      <path d="m-4 0 1 1.5-1 1-1-1.6zm4 1 1 1.3-1 1L-1 2.3zm4-1 1 1.1-1 1.5-1-1z" fill="#ffffdb" />
    </>}
    <ellipse cx="-3.5" cy="-6.5" rx="3.7" ry="1.4" transform="rotate(-28 -3.5 -6.5)" fill="#fff" opacity=".85" />
    <path d="M9-2Q11 7 2 9" stroke="#fff" strokeWidth=".8" opacity=".45" fill="none" />
  </g>;
}

function firework(x: number, y: number, radius: number, color: string, delay: number) {
  return <g transform={`translate(${x} ${y}) scale(${radius / 22})`}>
    <g className="ls-holiday-burst" style={delayStyle(delay)}>
      {Array.from({ length: 18 }, (_, k) => <g key={k} transform={`rotate(${20 * k})`}>
        <path d={k % 2 ? 'M0 -3 Q1 -10 0 -14' : 'M0 -3 Q1 -10 0 -19'} fill="none"
          stroke={k % 3 ? color : '#fffbdd'} strokeWidth={k % 2 ? .76 : 1.15} strokeLinecap="round" />
        <circle cy={k % 2 ? -16 : -22} r={k % 2 ? .75 : 1.2} fill={color} />
      </g>)}
      {glint(0, 0, 6, '#fff9c8', delay)}
    </g>
  </g>;
}

const Ornaments = memo(function Ornaments({ index, phase }: { index: number; phase: Phase }) {
  const id = artId(useId());
  const [a, b] = [['ruby', 'honey'], ['honey', 'ruby'], ['ruby', 'silver'], ['sky', 'honey']][index];
  return <svg className="ls-holiday-ornaments" viewBox="0 0 82 51" fill="none">
    {phase === 'christmas' ? <>
      <GlassColors id={id} />
      <path d="M30 2V14 M55 0V22" fill="none" stroke="#ffeca6" strokeWidth="1.1" />
      {sphere(id, 30, 19, 6.8, b)}{sphere(id, 55, 30, 10.5, a, true)}
      {glint(15, 33, 5, '#ffdf81', index + .3)}{glint(72, 17, 3.6, 'white', index + 2)}
    </> : <>
      {firework(35, 28, 19, '#ffd371', index * .65)}{firework(63, 18, 10, '#a8ddff', index * .65 + 1)}
      {glint(65, 39, 5, '#ffdf81', index + 1)}{glint(10, 17, 4, 'white', index + .2)}
    </>}
  </svg>;
});

function greens(count: number, transform: string) {
  const random = randomSource(352 * count + 7534);
  const colors = ['#076366', '#178178', '#4cba92', '#206351', '#51a899', '#b7ddd1', '#378a78'];
  const needles = [];
  for (let j = 0; j < count; j++) {
    const x = j * 2, y = 3 * Math.cos(j / 11);
    for (const sign of [1, -1]) {
      const d = 3 + random() * 13;
      const color = colors[Math.floor(random() * colors.length)];
      const curve = `M${x} ${fixed(y)}q${fixed(d * .5)} ${fixed(sign * d * .22)} ${fixed(7 + random() * 11)} ${fixed(sign * d)}`;
      needles.push(<path key={2 * j + Number(sign === 1)} d={curve} stroke={color} strokeWidth={fixed(.7 + random() * .9)} strokeLinecap="round" />);
    }
  }
  return <g transform={transform} fill="none"><path d={`M-4 1h${count * 2}`} stroke="#645437" strokeWidth="2" />{needles}</g>;
}

const Spray = memo(function Spray({ side, phase }: { side: 0 | 1; phase: Phase }) {
  const id = artId(useId());
  const random = randomSource(9431 + side * 1000);
  return <svg viewBox="0 0 150 60" preserveAspectRatio="xMinYMid slice" className={`ls-holiday-spray ls-holiday-side-${side}`} aria-hidden="true" fill="none">
    {Array.from({ length: 28 }, (_, i) => <circle key={i} cx={fixed(random() * 145)} cy={fixed(random() * 59)}
      r={fixed(.25 + random() ** 3 * 1.4)} fill={random() > .5 ? '#c1eaff' : '#ffe9b5'} opacity={fixed(.32 + random() * .64)} />)}
    {phase === 'christmas' ? <>
      <GlassColors id={id} />
      {greens(45, 'translate(-8 16) rotate(-13)')}{greens(34, 'translate(-12 20) rotate(26)')}{greens(28, 'translate(0 9) rotate(8)')}
      <path d="M30 5V34M56 4V19" stroke="#fdd387" strokeWidth="1" />
      {sphere(id, 30, 42, 12, 'ruby', true)}{sphere(id, 56, 27, 8, 'honey')}
      {glint(70, 38, 5, '#fff2bc', 1)}{glint(87, 16, 7, '#ffefa6', .3)}
    </> : <>
      {firework(32, 33, 25, '#ffd769', side)}{firework(80, 18, 16, '#ace4ff', side + 1)}
    </>}
    {glint(106, 43, 5, '#fff3a1', .4)}{glint(127, 20, 3.8, 'white', 2.4)}
  </svg>;
});

export function HolidayBanner({ children }: { children: ReactNode }) {
  const { phase, reduced, still, paused, toggle } = useContext(Season);
  if (!phase) return <>{children}</>;
  const label = paused ? 'Resume snowfall' : 'Pause snowfall';
  return (
    <div className="ls-holiday-banner" data-holiday={phase} data-still={still || undefined}>
      <Spray side={0} phase={phase} />
      <strong className="ls-holiday-message">{phase === 'christmas' ? 'Merry Christmas & Happy New Year' : 'Happy New Year 2027'}</strong>
      <div className="ls-holiday-savings">{children}</div>
      <Spray side={1} phase={phase} />
      {!reduced && <button type="button" className="ls-holiday-control" onClick={toggle} aria-label={label} title={label}>
        <svg width="14" height="14" aria-hidden="true" viewBox="0 0 16 16">
          <path fill="currentColor" d={paused ? 'M4 2L14 8L4 14Z' : 'M4 2h3v12H4zM9 2h3v12H9z'} />
        </svg>
      </button>}
    </div>
  );
}

export function HolidayTrim({ index }: { index: number }) {
  const { phase, still } = useContext(Season);
  if (!phase) return null;
  const variant = Math.abs(Math.trunc(index)) % 4;
  return (
    <div className="ls-holiday-trim" aria-hidden="true" data-holiday={phase} data-still={still || undefined}>
      <SnowCap index={variant} />
      <Ornaments index={variant} phase={phase} />
      <Snowfall index={variant} />
    </div>
  );
}
