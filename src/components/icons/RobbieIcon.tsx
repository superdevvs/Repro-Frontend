import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { defaultMotion, robbieDurations, type RobbieState } from './robbieStates';
import './RobbieIcon.css';

export type { RobbieState } from './robbieStates';

export interface RobbieIconProps {
  state?: RobbieState;
  size?: number | string;
  className?: string;
  /** Omit when an adjacent caption already gives the status. */
  label?: string;
  /** Auto loops active statuses and plays short reactions once. */
  motion?: 'auto' | 'once' | 'loop' | 'off';
  paused?: boolean;
  /** Monochrome, with the windows cut out of the silhouette. */
  useSolid?: boolean;
  /** Change this value to replay the same reaction without unmounting the SVG. */
  replayKey?: number | string;
}

const house = 'M74.0137 30.8125V79.75H8.76367V30.8125L41.3887 7.25L74.0137 30.8125Z';
const star = 'M0 -10 C1.5 -3.1 2.8 -1.7 10 0 C2.8 1.7 1.5 3.1 0 10 C-1.5 3.1 -2.8 1.7 -10 0 C-2.8 -1.7 -1.5 -3.1 0 -10Z';
const stars: Record<'happy' | 'done', ReadonlyArray<readonly [number, number, number, number]>> = {
  happy: [[27.25,12.5,10,12.5], [11.5,28,14,17], [77,17,18,22], [92,36,9,11.5], [90.5,69,11,14]],
  done: [[22.5,17,16.5,21], [9,46.5,9.5,12], [69,10.75,9.5,12], [86.5,23.5,17,21], [91,64,10,13]],
} as const;

function Windows() {
  return (
    <>
      <rect x="31.05" y="51" width="14.4" height="15" rx="1.55" />
      <rect x="54.55" y="51" width="14.4" height="15" rx="1.55" />
    </>
  );
}

function Face({ state, ink, pupilId }: { state: RobbieState; ink: string; pupilId: string }) {
  switch (state) {
    case 'ready':
      return <g className="rbm rbm-gaze"><g className="rbm rbm-idle"><Windows /></g></g>;
    case 'listening':
      return (
        <g>
          {[[31.75,7], [38.25,16], [44.75,4], [55.25,4], [61.75,16], [68.25,7]].map(([x,h], i) => (
            <rect key={x} className={`rbm rbm-bar${i}`} x={x - 2.2} y={55.3 - h / 2}
              width="4.4" height={h + 4.4} rx="2.2" />
          ))}
        </g>
      );
    case 'thinking':
      return (
        <g className="rbm rbm-think">
          <rect className="rbm rbm-squint" x="33.75" y="55" width="14.5" height="6" rx="2" />
          <rect className="rbm rbm-peek" x="57.5" y="48" width="13" height="13" rx="2" />
          <path className="rbm rbm-brow" d="M56.5 42.5Q62.5 37 70 42" fill="none" stroke={ink} strokeWidth="3.95" />
        </g>
      );
    case 'working':
      return (
        <>
          <rect className="rbm rbm-focus" x="28.625" y="50.5" width="13.75" height="14" rx="2" />
          {[52.5, 61.5, 70.5].map((x,i) => (
            <circle key={x} className={`rbm rbm-dot${i}`} cx={x} cy="57.5" r="3.1" />
          ))}
        </>
      );
    case 'blink':
      return (
        <g>
          <rect className="rbm rbm-blink" x="30.5" y="56.8" width="15.5" height="5.4" rx="2.7" />
          <rect className="rbm rbm-blink" x="54" y="56.8" width="15.5" height="5.4" rx="2.7" />
        </g>
      );
    case 'wink':
      return (
        <g className="rbm rbm-wink">
          <rect className="rbm rbm-bright" x="31.05" y="51" width="14.4" height="15" rx="1.55" />
          <rect className="rbm rbm-open" opacity="0" x="54.55" y="51" width="14.4" height="15" rx="1.55" />
          <path className="rbm rbm-close" d="M68.5 53.2L55.5 59L68.5 64.8" fill="none" stroke={ink} strokeWidth="5.4" />
        </g>
      );
    case 'curious':
      return (
        <>
          <mask id={pupilId} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
            <rect width="100" height="100" fill="#fff" />
            <g className="rbm rbm-pupils" fill="#000">
              <circle cx="40.85" cy="55" r="4.2" />
              <circle cx="64.85" cy="55" r="4.2" />
            </g>
          </mask>
          <g mask={`url(#${pupilId})`}>
            <rect x="30.75" y="48.5" rx="3" width="16" height="16" />
            <rect x="54.75" y="48.5" rx="3" width="16" height="16" />
          </g>
          <path className="rbm rbm-question" d="M55.5 43q6.5 -5 13 0" fill="none" stroke={ink} strokeWidth="3.7" />
        </>
      );
    case 'surprised':
      return (
        <>
          {[37.5,62.5].map(x => (
            <rect key={x} className="rbm rbm-wide" x={x-8.7} y="47" width="17.4" height="21" rx="5.5" />
          ))}
          <path className="rbm rbm-lift" d="M31 41Q37.5 35 44 40M69 41Q62.5 35 56 40" fill="none" stroke={ink} strokeWidth="3.75" />
        </>
      );
    case 'sleepy':
      return <path className="rbm rbm-doze" d="M31 59Q38.25 66 45.5 59M54.5 59Q61.75 66 69 59" fill="none" stroke={ink} strokeWidth="4.7" />;
    case 'worried':
      return (
        <g className="rbm rbm-fret">
          <g className="rbm rbm-flutter">
            <rect x="31.75" y="53.75" width="13" height="12.5" rx="3.55" />
            <rect x="55.25" y="53.75" width="13" height="12.5" rx="3.55" />
          </g>
          <path className="rbm rbm-knit" d="M30.75 48.5Q38.25 48 44.75 42M69.25 48.5Q61.75 48 55.25 42" fill="none" stroke={ink} strokeWidth="4.35" />
        </g>
      );
    case 'happy':
      return <path className="rbm rbm-smile" d="M31 61.5C34.25 52.1 42.25 52.1 45.5 61.5M54.5 61.5C57.75 52.1 65.75 52.1 69 61.5" fill="none" stroke={ink} strokeWidth="5.6" />;
    case 'done':
      return (
        <g className="rbm rbm-nod">
          <rect className="rbm rbm-approve" x="30.3" y="51" width="14.4" height="15" rx="1.55" />
          <g className="rbm rbm-reset">
            <path className="rbm rbm-check" d="M53.75 58L60 64.25L71 51.9" fill="none" stroke={ink} strokeWidth="5.8" />
          </g>
        </g>
      );
  }
}

export function RobbieIcon({
  state = 'ready', size = 32, className, label, motion = 'auto', paused = false,
  useSolid = false, replayKey = 0,
}: RobbieIconProps) {
  const uid = useId().replace(/:/g, '_');
  const id = `robbie-${state}-${uid}`;
  const paint = useSolid ? 'currentColor' : `url(#${id}-blue)`;
  const playback = motion === 'auto' ? defaultMotion(state) : motion;
  const element = useRef<SVGSVGElement>(null);
  const [hidden, setHidden] = useState(false);
  const active = playback !== 'off' && !paused;
  useEffect(() => {
    const node = element.current;
    if (!active || !node) return;
    let inView = true;
    const update = () => setHidden(document.hidden || !inView);
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
      inView = entries[entries.length - 1]?.isIntersecting ?? true;
      update();
    });
    observer?.observe(node);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [active]);

  const face = (
    <g fill={useSolid ? '#000' : '#fff'} strokeLinecap="round" strokeLinejoin="round">
      <Face state={state} ink={useSolid ? '#000' : '#fff'} pupilId={id + '-gaze'} />
    </g>
  );
  const style = { '--rbm-duration': `${robbieDurations[state]}ms` } as CSSProperties;

  return (
    <svg ref={element} xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 100 100"
      className={className} data-robbie="" data-state={state} data-motion={playback}
      data-paused={paused || hidden} style={style} focusable="false"
      role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true}>
      <g key={`${state}-${playback}-${replayKey}`}>
        <defs>
          {useSolid ? (
            <mask id={id + '-cut'} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
              <rect width="100" height="100" fill="#fff" />
              {face}
            </mask>
          ) : (
            <linearGradient id={id + '-blue'} x1="41.3887" y1="7.25" x2="41.3887" y2="79.75" gradientUnits="userSpaceOnUse">
              <stop stopColor="#1C48E9" /><stop offset="1" stopColor="#92AAFF" />
            </linearGradient>
          )}
        </defs>
        <g mask={useSolid ? `url(#${id}-cut)` : undefined}>
          <path fill={paint} transform="translate(8.6113 6.5)" d={house} />
        </g>
        {!useSolid && face}
        {(state === 'happy' || state === 'done') && (
          <g fill={paint}>
            {stars[state].map(([x,y,w,h], i) => (
              <g key={x} transform={`translate(${x} ${y}) scale(${w/20} ${h/20})`}>
                <path className={`rbm rbm-star${i}`} d={star} />
              </g>
            ))}
          </g>
        )}
      </g>
    </svg>
  );
}
