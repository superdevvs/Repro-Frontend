import { useId, type ReactNode } from 'react';
import { Images } from 'lucide-react';
import { face, photoPosition, type Spread } from './layout';
import type { Section } from './publication';
import type { Sources } from './photos';

export default function Artboard({
  spread,
  sources,
  section,
  proof = false,
  animate = false,
  clip,
  onPick,
}: {
  spread: Spread;
  sources: Sources;
  section: Section;
  proof?: boolean;
  animate?: boolean;
  clip?: ReactNode;
  onPick?: (slot?: number) => void;
}) {
  const id = useId().replaceAll(':', '');
  const { width, height } = spread[0];
  const total = width * spread.length;
  return (
    <svg
      className="pub-art"
      viewBox={'0 0 ' + total + ' ' + height}
      role={onPick ? 'group' : 'img'}
      aria-label={[section.title, section.body, ...section.photos.map((p) => p.alt)]
        .filter(Boolean)
        .join('. ')}
      style={{ aspectRatio: total + '/' + height }}
    >
      {spread.map((leaf, i) => (
        <g key={i} transform={'translate(' + i * width + ',0)'}>
          {leaf.layers.map((l, n) => {
            if (l.kind === 'box')
              return <rect key={n} x={l.x} y={l.y} width={l.width} height={l.height} fill={l.color} />;
            if (l.kind === 'text')
              return (
                <text
                  key={n}
                  x={l.x}
                  y={l.y + l.size * 0.9}
                  fontSize={l.size}
                  fontFamily={face(l)}
                  fill={l.color}
                  fontStyle={l.italic ? 'italic' : 'normal'}
                  style={{
                    animation:
                      animate && section.reveal
                        ? 'pub-reveal ' + section.reveal + 's ease both'
                        : undefined,
                    cursor: onPick ? 'text' : undefined,
                  }}
                  onClick={() => onPick?.()}
                >
                  {l.value}
                </text>
              );
            const image = l.photo ? sources[l.photo.assetId] : undefined;
            const clipKey = id + '-' + i + '-' + n;
            return (
              <g
                key={n}
                style={{ cursor: onPick ? 'pointer' : undefined }}
                onClick={() => onPick?.(l.slot)}
              >
                <clipPath id={clipKey}>
                  <rect x={l.x} y={l.y} width={l.width} height={l.height} />
                </clipPath>
                {image ? (
                  <g clipPath={'url(#' + clipKey + ')'}>
                    <image
                      href={image.url}
                      {...photoPosition(l, image)}
                      preserveAspectRatio="none"
                      style={{
                        transformOrigin:
                          l.x +
                          (l.width * (l.photo?.x ?? 50)) / 100 +
                          'px ' +
                          (l.y + (l.height * (l.photo?.y ?? 50)) / 100) +
                          'px',
                        animation:
                          animate && section.push
                            ? 'pub-photo ' + section.seconds + 's linear both'
                            : undefined,
                      }}
                    />
                  </g>
                ) : (
                  <>
                    <rect x={l.x} y={l.y} width={l.width} height={l.height} fill="#e1e7ed" />
                    <text
                      x={l.x + l.width / 2}
                      y={l.y + l.height / 2}
                      fill="#395575"
                      textAnchor="middle"
                      fontSize={l.width * 0.054}
                    >
                      {image === null ? 'Photo unavailable' : 'Loading photo…'}
                    </text>
                  </>
                )}
                {l.slot === 0 && clip && (
                  <foreignObject
                    x={l.x}
                    y={l.y}
                    width={l.width}
                    height={l.height}
                    style={{ overflow: 'hidden' }}
                  >
                    {clip}
                  </foreignObject>
                )}
              </g>
            );
          })}
          {leaf.placeholder && onPick && (
            <foreignObject {...leaf.placeholder}>
              <button className="pub-add" onClick={() => onPick(0)}>
                <Images size={40} />
                Add a photo
              </button>
            </foreignObject>
          )}
          {proof && (
            <rect
              x={20}
              y={20}
              width={width - 40}
              height={height - 40}
              stroke="#066ce9"
              strokeWidth={1.6}
              fill="none"
              strokeDasharray="8 6"
              pointerEvents="none"
            />
          )}
        </g>
      ))}
    </svg>
  );
}
