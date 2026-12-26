import { useRef, useState, type PointerEvent } from 'react';
import type { Recipe } from './reelModel';
import type { useReelMap } from './useReelMap';
import { ReelDialog } from './ReelDialog';
import { normalizedPoint, type MapPoint, type ReelMap } from './reelMap';
import './reelMap.css';

export function ReelMapDialog({
  recipe,
  map,
  close,
  apply,
}: {
  recipe: Recipe;
  map: ReturnType<typeof useReelMap>;
  close: () => void;
  apply: (plan?: ReelMap) => void;
}) {
  const { diagram, error } = map;
  const [selected, select] = useState(0);
  const [points, set] = useState<(MapPoint | undefined)[]>(() =>
    recipe.shots.map((_, i) => recipe.floorplan?.points[i]),
  );
  const [checked, review] = useState(false);
  const drag = useRef<number>();
  const count = points.filter(Boolean).length;
  const all = count === points.length;
  function mark(point: MapPoint, advance = false) {
    const next = points.map((p, i) => (i === selected ? point : p));
    set(next);
    review(false);
    const unmarked = next.findIndex((p) => !p);
    if (advance && unmarked >= 0) select(unmarked);
  }
  function place(event: PointerEvent<HTMLButtonElement>, advance: boolean) {
    if (event.pointerId !== drag.current) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (bounds.width && bounds.height) mark(normalizedPoint(event.clientX, event.clientY, bounds), advance);
  }
  return (
    <ReelDialog title="Map route" close={close}>
      {error ? (
        <>
          <p role="alert">{error}</p>
          <button onClick={map.retry}>Retry map</button>
        </>
      ) : !diagram ? (
        <p role="status">Opening the simplified floor plan…</p>
      ) : (
        <div className="rs-map-editor">
          <p>
            Tap each scene’s location on the plan. Select a scene to move its marker. The dot pulses in place
            during that scene.
          </p>
          <div className="rs-map-scenes" role="group" aria-label="Select a scene to mark">
            {recipe.shots.map((shot, i) => (
              <button
                key={i}
                aria-label={'Mark scene ' + (i + 1)}
                title={shot.room || shot.line}
                aria-pressed={i === selected}
                onClick={() => select(i)}
              >
                {i + 1}
                {points[i] ? ' ✓' : ''}
              </button>
            ))}
          </div>
          <b aria-live="polite">
            Scene {selected + 1} ·{' '}
            {recipe.shots[selected].room || recipe.shots[selected].line || 'Mark the camera position'}
          </b>
          <button
            type="button"
            className="rs-route-diagram"
            aria-label="Place scene marker"
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              drag.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => place(e, false)}
            onPointerCancel={() => {
              drag.current = undefined;
            }}
            onPointerUp={(e) => {
              place(e, true);
              drag.current = undefined;
            }}
            onKeyDown={(e) => {
              if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(e.key)) return;
              e.preventDefault();
              const p = points[selected] ?? { x: 0.5, y: 0.5 };
              const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
              const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
              mark(
                normalizedPoint(p.x + dx * 0.01, p.y + dy * 0.01, { left: 0, top: 0, width: 1, height: 1 }),
                !dx && !dy,
              );
            }}
          >
            <img src={diagram.url} draggable={false} alt="Simplified wall outlines" />
            {points.map(
              (p, i) =>
                p && (
                  <span
                    key={i}
                    data-active={i === selected}
                    style={{ left: p.x * 100 + '%', top: p.y * 100 + '%' }}
                  >
                    {i + 1}
                  </span>
                ),
            )}
          </button>
          <small>
            {count} of {points.length} marked · Drag to position or use arrow keys.
          </small>
          <label className="rs-map-consent">
            <input
              type="checkbox"
              disabled={!all}
              checked={checked}
              onChange={(e) => review(e.target.checked)}
            />
            I checked the wall outline and each marker. This plan is safe to show in the video.
          </label>
          <button
            className="rs-primary"
            disabled={!all || !checked}
            onClick={() =>
              apply({
                shootId: diagram.shootId,
                fileId: diagram.fileId,
                reviewed: true,
                points,
              })
            }
          >
            Apply map
          </button>
        </div>
      )}
      {recipe.floorplan && <button onClick={() => apply()}>Remove map</button>}
      <button onClick={close}>Keep editing</button>
    </ReelDialog>
  );
}
