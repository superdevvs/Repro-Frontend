import { useEffect, useRef, useState } from 'react';
import { lightboxAiEdits, type DetectedItem, type EditSourceMode, type RegionPoint } from '@/services/lightboxAiEdits';
import { normalizeApiError } from '@/services/apiError';

export const regionKey = (region: RegionPoint[]) => region.map(point => point.map(n => n.toFixed(4)).join(',')).join(' ');

const pollInterval = 3000;
const pollWindow = 120000;

export function useDeclutterItems(path: string, signature: string | undefined, parent: number | undefined, stack: number[],
  requested: boolean, onDetected: (items: DetectedItem[]) => void, sourceKind?: EditSourceMode) {
  const [active, setActive] = useState(requested);
  const [items, setItems] = useState<DetectedItem[]>();
  const [error, setError] = useState('');
  const resumeToken = useRef<string>();
  const stackKey = stack.join(',');
  useEffect(() => { resumeToken.current = undefined; }, [path, signature, parent, stackKey, sourceKind]);
  useEffect(() => {
    if (!active || !signature) return;
    const controller = new AbortController();
    const ids = stackKey ? stackKey.split(',').map(Number) : [];
    const until = Date.now() + pollWindow;
    let timer: ReturnType<typeof setTimeout>;
    let missedPolls = 0;
    function pause(message: string) {
      setError(message);
      setActive(false);
    }
    function nextPoll(token: string) {
      if (Date.now() >= until) {
        pause('Suggestions are still processing. Check again or mark items manually.');
        return;
      }
      timer = setTimeout(() => void read(token), pollInterval);
    }
    async function read(token?: string) {
      try {
        const result = await lightboxAiEdits.declutterItems(path, signature!, parent, ids, controller.signal, token, sourceKind);
        if (controller.signal.aborted) return;
        missedPolls = 0;
        if (result.status === 'preparing' && result.token) {
          resumeToken.current = result.token;
          nextPoll(result.token);
          return;
        }
        resumeToken.current = undefined;
        if (result.status !== 'ready' || !Array.isArray(result.items)) {
          pause('Couldn’t read the suggestions. Try again or mark items manually.');
          return;
        }
        setItems(result.items); onDetected(result.items); setActive(false);
      } catch (cause) {
        if (controller.signal.aborted) return;
        const failure = normalizeApiError(cause);
        const interrupted = !failure.status || [408, 502, 504].includes(failure.status);
        if (token && interrupted) {
          if (++missedPolls <= 2) nextPoll(token);
          else pause('Connection interrupted. Check suggestions again or mark items manually.');
          return;
        }
        resumeToken.current = undefined;
        pause(interrupted ? 'Couldn’t connect to item detection. Try again or mark items manually.' : failure.message);
      }
    }
    void read(resumeToken.current);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [active, path, signature, parent, stackKey, onDetected, sourceKind]);
  return { items, error, running: active && Boolean(signature), canResume: Boolean(resumeToken.current),
    detect: () => { setError(''); setActive(true); }, cancel: () => { setActive(false); setError(''); } };
}
