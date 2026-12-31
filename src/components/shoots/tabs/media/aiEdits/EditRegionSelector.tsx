import { useCallback, useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { Check, CornerUpLeft, Scan, X } from 'lucide-react';
import type { DetectedItem, EditRegions, EditSourceMode, RegionPoint } from '@/services/lightboxAiEdits';
import { useSelectionSource } from './useSelectionSource';
import { useAutomaticArea } from './useAutomaticArea';
import { useEditTask } from './useEditActivity';
import { regionKey, useDeclutterItems } from './useDeclutterItems';
import './declutterItems.css';

type Props = {
  tool: 'declutter' | 'virtual-staging' | 'green-grass' | 'sky-replacement'; path: string; signature?: string; parentId?: number; stack: number[];
  regions: EditRegions; autoMask?: string; required: boolean; onDone: (regions: EditRegions, autoMask?: string) => void; onCancel: () => void; onRefresh: () => void;
  detectItemsOnOpen?: boolean; sourceKind?: EditSourceMode;
};
const round = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 100000) / 100000;
const approximateHint = 'Approximate outline. Deselect this item and trace around it manually for a closer fit.';
function location(event: PointerEvent<SVGSVGElement>): RegionPoint {
  const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
  return [round((event.clientX - left) / width), round((event.clientY - top) / height)];
}
function hasArea(polygon: RegionPoint[]) {
  let area = 0;
  polygon.forEach(([x, y], i) => {
    const [nextX, nextY] = polygon[(i + 1) % polygon.length];
    area += x * nextY - nextX * y;
  });
  return Math.abs(area) > 0.000002;
}
function rectangle(a: RegionPoint, b: RegionPoint): RegionPoint[] {
  return [a, [b[0], a[1]], b, [a[0], b[1]]];
}

export function EditRegionSelector({ tool, path, signature, parentId, stack, regions, autoMask, required, onDone, onCancel, onRefresh, detectItemsOnOpen, sourceKind }: Props) {
  const [draft, setDraft] = useState(regions);
  const semantic = tool === 'green-grass' || tool === 'sky-replacement' ? tool : undefined;
  const automatic = useAutomaticArea(path, semantic, signature, parentId, stack, autoMask, sourceKind);
  const maskId = useId();
  const [attempt, setAttempt] = useState(0);
  const { photo, error, elapsed } = useSelectionSource(path, parentId, signature, stack, attempt, sourceKind);
  const addDetected = useCallback((items: DetectedItem[]) => {
    setDraft(previous => {
      const next = [...previous], keys = new Set(previous.map(regionKey));
      let points = previous.reduce((sum, region) => sum + region.length, 0);
      for (const item of items) {
        const key = regionKey(item.region);
        if (keys.has(key) || next.length >= 20 || points + item.region.length > 1024) continue;
        keys.add(key); points += item.region.length; next.push(item.region);
      }
      return next;
    });
  }, []);
  const clutter = tool === 'declutter';
  const [aspect, setAspect] = useState(0);
  const [imageError, setImageError] = useState(false);
  const [mode, setMode] = useState<'outline' | 'rectangle'>('outline');
  const [stroke, setStroke] = useState<RegionPoint[]>([]);
  const [message, setMessage] = useState('');
  const drawing = useRef<{ id: number; points: RegionPoint[] }>();
  const heading = useRef<HTMLElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  const remaining = 1024 - draft.reduce((sum, region) => sum + region.length, 0);
  const atLimit = draft.length >= 20 || remaining < 3;
  const ready = Boolean(photo && aspect && !imageError);
  const detected = useDeclutterItems(path, ready ? signature : undefined, parentId, stack, Boolean(clutter && detectItemsOnOpen), addDetected, sourceKind);
  useEditTask(automatic.loading || detected.running || (!photo && !error));
  const issue = error || (imageError ? 'The selection photo could not be displayed.' : '');
  const canSave = ready && !drawing.current && !automatic.loading && (!detected.running || draft.length > 0) && (!automatic.error || draft.length > 0)
    && (!required || draft.length > 0 || Boolean(automatic.result));
  function addRegion(points: RegionPoint[]) {
    if (atLimit || points.length > remaining) { setMessage('Selection limit reached. Undo an area to make space.'); return; }
    if (points.length < 3 || !hasArea(points)) { setMessage('Trace around an object or draw a wider rectangle.'); return; }
    setDraft(current => [...current, points]); setMessage('');
  }
  function pointerDown(event: PointerEvent<SVGSVGElement>) {
    if (!ready || atLimit || drawing.current || event.button !== 0) return;
    event.preventDefault();
    const points = [location(event)];
    drawing.current = { id: event.pointerId, points }; setStroke(points);
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function trace(event: PointerEvent<SVGSVGElement>) {
    const current = drawing.current;
    if (!current || current.id !== event.pointerId) return;
    const point = location(event);
    if (mode === 'rectangle') return rectangle(current.points[0], point);
    const last = current.points[current.points.length - 1];
    if (Math.hypot(point[0] - last[0], point[1] - last[1]) < 0.003) return current.points;
    // Keep long freehand marks usable by resampling older points as the vertex budget fills.
    const limit = Math.min(256, remaining);
    let points = current.points;
    if (points.length >= limit) points = points.filter((_, i) => i % 2 === 0);
    current.points = [...points, point];
    return current.points;
  }
  function cancelStroke() { drawing.current = undefined; setStroke([]); }
  const selected = new Set(draft.map(regionKey));
  const detectedKeys = new Set(detected.items?.map(item => regionKey(item.region)));
  function toggleItem(item: DetectedItem) {
    const key = regionKey(item.region);
    if (selected.has(key)) setDraft(current => current.filter(region => regionKey(region) !== key));
    else addRegion(item.region);
  }
  const detectionMessage = detected.running ? 'Finding loose objects…' : detected.error ||
    (detected.items?.length === 0 ? 'No loose objects found. Mark any items you want removed.' : '');
  return <section className="ai-region-editor" aria-label="Select areas on the source photo" tabIndex={-1} ref={heading}>
    <div className="ai-region-heading"><p>{tool === 'declutter' ? 'Mark loose objects to remove.' : tool === 'green-grass' ? 'Mark the existing lawn.' : tool === 'sky-replacement' ? 'Mark the sky to replace.' : 'Mark the area to furnish.'}</p>
      <button type="button" aria-label="Cancel area selection" onClick={onCancel}><X aria-hidden /></button></div>
    <div className="ai-region-canvas">
      {photo && <div className="ai-region-photo" style={{ width: aspect ? 'min(100cqw, ' + (aspect * 100) + 'cqh)' : '100%', aspectRatio: aspect || undefined }}>
        <img src={photo} alt="Source photo for area selection" onLoad={event => setAspect(event.currentTarget.naturalWidth / event.currentTarget.naturalHeight)} onError={() => setImageError(true)} />
        {ready && <svg role="img" aria-label="Drag on the photo to mark an area" viewBox="0 0 1 1" preserveAspectRatio="none"
          onPointerDown={pointerDown} onPointerMove={event => { const points = trace(event); if (points) setStroke(points); }}
          onPointerUp={event => { const points = trace(event); if (points) { addRegion(points); cancelStroke(); } }}
          onPointerCancel={cancelStroke} onLostPointerCapture={cancelStroke}>
          {semantic ? <>
            <defs><mask id={maskId} x="0" y="0" width="1" height="1" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse">
              {automatic.result && <image href={automatic.result.url} x="0" y="0" width="1" height="1" preserveAspectRatio="none" />}
              {[...draft, ...(stroke.length ? [stroke] : [])].map((polygon, i) => <polygon key={i}
                points={polygon.map(point => point.join(',')).join(' ')} style={{ fill: 'white', stroke: 'none' }} />)}
            </mask></defs>
            <rect width="1" height="1" fill="#c37bff" opacity=".55" mask={'url(#' + maskId + ')'} />
          </> : [...draft.filter(region => !detectedKeys.has(regionKey(region))), ...(stroke.length ? [stroke] : [])].map((polygon, i) => <polygon key={i} points={polygon.map(point => point.join(',')).join(' ')} vectorEffect="non-scaling-stroke" />)}
          {clutter && detected.items?.map((item, i) => <polygon key={i} className="ai-detected-polygon" data-selected={selected.has(regionKey(item.region))}
            data-approximate={item.approximate || undefined} points={regionKey(item.region)} vectorEffect="non-scaling-stroke"
            onPointerDown={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); toggleItem(item); }}>
            <title>{item.approximate ? item.label + '. ' + approximateHint : item.label}</title>
          </polygon>)}
        </svg>}
      </div>}
      {!ready && <div className="ai-region-status" role="status">{issue || 'Preparing source photo…'} {!issue && elapsed >= 45 && <span aria-live="off">{Math.floor(elapsed / 60)}m {elapsed % 60}s elapsed</span>}
        {issue && <button type="button" onClick={() => { setImageError(false); setAspect(0); onRefresh(); setAttempt(n => n + 1); }}>Try again</button>}</div>}
    </div>
    <div className="ai-region-controls">
      {clutter && detected.items && detected.items.length > 0 && <div className="ai-detected-items" role="group" aria-label="Detected items to remove">
        {detected.items.map((item, i) => <button key={i} type="button" aria-pressed={selected.has(regionKey(item.region))} onClick={() => toggleItem(item)}
          title={item.approximate ? approximateHint : undefined} aria-description={item.approximate ? approximateHint : undefined}>
          {selected.has(regionKey(item.region)) && <Check aria-hidden />}{item.label}{item.approximate && <small aria-hidden="true">Approx.</small>}
        </button>)}
      </div>}
      {clutter && !detected.items && <button type="button" disabled={!ready || !signature || detected.running} onClick={detected.detect}>
        <Scan aria-hidden />{detected.running ? 'Detecting…' : detected.canResume ? 'Check suggestions' : 'Auto-select items'}</button>}
      {semantic && <button type="button" disabled={!ready || !signature || automatic.loading || Boolean(automatic.result)} onClick={automatic.detect}>
        <Scan aria-hidden />{automatic.loading ? 'Detecting…' : 'Auto-select ' + (tool === 'green-grass' ? 'lawn' : 'sky')}</button>}
      <div role="group" aria-label="Drawing tool">
        <button type="button" aria-pressed={mode === 'outline'} onClick={() => setMode('outline')}>Outline</button>
        <button type="button" aria-pressed={mode === 'rectangle'} onClick={() => setMode('rectangle')}>Rectangle</button>
      </div>
      <span role="status">{message || detectionMessage || automatic.error || (automatic.result ? 'Automatic selection' + (draft.length ? ' + manual areas' : '') : draft.length + (draft.length === 1 ? ' area' : ' areas'))}</span>
      <button type="button" aria-label="Undo last area" disabled={!draft.length} onClick={() => { setDraft(current => current.slice(0, -1)); setMessage(''); }}><CornerUpLeft aria-hidden /></button>
      <button type="button" disabled={!draft.length && !automatic.result && !automatic.loading && !automatic.error && !detected.running} onClick={() => { automatic.clear(); detected.cancel(); setDraft([]); setMessage(''); }}>Clear</button>
      <button type="button" className="ai-primary" disabled={!canSave} onClick={() => onDone(draft, automatic.result?.token)}><Check aria-hidden />Done</button>
      <details><summary><Scan aria-hidden />Enter rectangle coordinates</summary>
        <form onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const [x, y, width, height] = ['Left', 'Top', 'Width', 'Height'].map(key => Number(data.get(key)) / 100);
          if (x + width > 1 || y + height > 1) { setMessage('Keep the rectangle inside the photo.'); return; }
          addRegion(rectangle([round(x), round(y)], [round(x + width), round(y + height)]));
        }}>
          {['Left', 'Top', 'Width', 'Height'].map((name, i) => <label key={name}>{name} %<input name={name} type="number" min={i < 2 ? 0 : 0.01} max={100} step="any" required /></label>)}
          <button type="submit" disabled={!ready || atLimit}>Add rectangle</button>
        </form>
      </details>
    </div>
  </section>;
}
