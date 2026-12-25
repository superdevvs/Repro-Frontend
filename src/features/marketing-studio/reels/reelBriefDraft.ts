import { useState } from 'react';

export function briefKey(scope: string, listing?: string | null) {
  return 'reel-brief:v1:' + scope + ':' + (listing || 'new');
}

export function storeBrief(key: string, text: string) {
  try {
    if (text) sessionStorage.setItem(key, text);
    else sessionStorage.removeItem(key);
  } catch {
    // Keep the current input usable when site storage is disabled.
  }
}

export function useReelBrief(key: string) {
  const [draft, setDraft] = useState(() => {
    try {
      return sessionStorage.getItem(key) || '';
    } catch {
      return '';
    }
  });
  return [
    draft,
    (text: string) => {
      setDraft(text);
      storeBrief(key, text);
    },
  ] as const;
}
