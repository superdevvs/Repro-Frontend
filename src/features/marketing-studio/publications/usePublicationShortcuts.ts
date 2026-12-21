import { useEffect } from 'react';

export function usePublicationShortcuts({
  suspended,
  busy,
  reviewing,
  save,
  undo,
  redo,
}: {
  suspended: boolean;
  busy: boolean;
  reviewing: boolean;
  save: (mode: 'save') => unknown;
  undo: () => void;
  redo: () => void;
}) {
  useEffect(() => {
    if (suspended) return;
    const shortcuts = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.isComposing || event.defaultPrevented)
        return;
      const key = event.key.toLowerCase();
      if (key === 's' && !event.shiftKey) {
        event.preventDefault();
        if (!busy && !reviewing && !event.repeat && !document.querySelector('[role="dialog"]'))
          void save('save');
        return;
      }
      if (busy || reviewing || document.querySelector('[role="dialog"]')) return;
      if (
        event.target instanceof HTMLElement &&
        event.target.closest('input,textarea,select,[contenteditable=true]')
      )
        return;
      if (key === 'z' || key === 'y') {
        event.preventDefault();
        if (key === 'y' || event.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener('keydown', shortcuts);
    return () => window.removeEventListener('keydown', shortcuts);
  }, [busy, suspended, redo, reviewing, save, undo]);
}
