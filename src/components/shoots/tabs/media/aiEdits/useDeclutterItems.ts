import { useEffect, useState } from 'react';
import { lightboxAiEdits, type DetectedItem, type RegionPoint } from '@/services/lightboxAiEdits';
import { normalizeApiError } from '@/services/apiError';

export const regionKey = (region: RegionPoint[]) => region.map(point => point.map(n => n.toFixed(4)).join(',')).join(' ');

export function useDeclutterItems(path: string, signature: string | undefined, parent: number | undefined, stack: number[],
  requested: boolean, onDetected: (items: DetectedItem[]) => void) {
  const [running, setRunning] = useState(requested);
  const [items, setItems] = useState<DetectedItem[]>();
  const [error, setError] = useState('');
  const stackKey = stack.join(',');
  useEffect(() => {
    if (!running || !signature) return;
    const controller = new AbortController();
    const ids = stackKey ? stackKey.split(',').map(Number) : [];
    let timer: ReturnType<typeof setTimeout>;
    async function read(token?: string) {
      try {
        const result = await lightboxAiEdits.declutterItems(path, signature!, parent, ids, controller.signal, token);
        if (controller.signal.aborted) return;
        if (result.status === 'preparing' && result.token) {
          timer = setTimeout(() => void read(result.token), 3000);
          return;
        }
        if (result.status !== 'ready' || !Array.isArray(result.items)) throw new Error('Unexpected item list');
        setItems(result.items); onDetected(result.items); setRunning(false);
      } catch (cause) {
        if (controller.signal.aborted) return;
        const status = normalizeApiError(cause).status;
        setError(status === 429 ? 'Item detection is currently limited. You can mark items manually.' :
          'Couldn’t detect items. Try again or mark them manually.');
        setRunning(false);
      }
    }
    void read();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [running, path, signature, parent, stackKey, onDetected]);
  return { items, error, running, detect: () => { setError(''); setRunning(true); }, cancel: () => { setRunning(false); setError(''); } };
}
