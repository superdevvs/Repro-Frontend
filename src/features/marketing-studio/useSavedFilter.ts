import { useSearchParams } from 'react-router-dom';

// Share a single route state between the sidebar, gallery buttons and browser history.
export function useSavedFilter(readOnly = false) {
  const [params, setParams] = useSearchParams();
  const savedOnly = !readOnly && params.get('saved') === '1';
  const setSavedOnly = (show: boolean) => {
    if (readOnly || show === savedOnly) return;
    const next = new URLSearchParams(params);
    if (show) next.set('saved', '1');
    else next.delete('saved');
    setParams(next, { replace: true });
  };
  return { params, savedOnly, setSavedOnly };
}
