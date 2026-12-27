import { useCallback, useId, useRef, useState } from 'react';
import { useMediaQuery } from '@/hooks/use-media-query';

// Keep each preference independent. Expanding a portrait to see more of the
// frame should not cause a new popup to cover it or forget the sidebar.
export function useVideoRobbie(portrait: boolean) {
  const compact = useMediaQuery('(max-width: 959px)');
  const docked = portrait && !compact;
  const [collapsed, setCollapsed] = useState(false);
  const [floating, setFloating] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const visible = docked ? !collapsed : floating;
  const show = useCallback(
    (open: boolean) => {
      if (docked) setCollapsed(!open);
      else setFloating(open);
    },
    [docked],
  );
  return {
    id,
    visible,
    docked,
    trigger,
    close: useCallback(() => show(false), [show]),
    button: {
      type: 'button' as const,
      ref: trigger,
      'aria-controls': id,
      'aria-label': 'Robbie',
      'aria-expanded': visible,
      title: visible ? 'Hide Robbie' : 'Edit with Robbie',
      onClick: () => show(!visible),
    },
  };
}
