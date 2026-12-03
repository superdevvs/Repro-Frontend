import { useEffect, useState } from 'react';
import { lightboxAiEdits } from '@/services/lightboxAiEdits';
import { normalizeApiError } from '@/services/apiError';

export function useEditPreview(path: string, id: number | null, reload: number, kind: 'preview' | 'original' | 'thumbnail' = 'preview') {
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    setImage(''); setError('');
    if (!id) return;
    const controller = new AbortController();
    let url = '';
    void lightboxAiEdits.image(path, id, kind, controller.signal).then(blob => {
      if (!controller.signal.aborted) { url = URL.createObjectURL(blob); setImage(url); }
    }).catch(cause => { if (!controller.signal.aborted) setError(normalizeApiError(cause).message); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [path, id, reload, kind]);
  return { image, error };
}
