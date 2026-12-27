import { useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ClassicLikeButton } from './ClassicLikeButton';
import { studio, type TemplateLike } from './studioApi';
import { useStudioSession } from './useStudioSession';

export type LikeControl = (id: string, title: string, className: string) => ReactNode;
type Counts = Record<string, TemplateLike>;
const empty = { count: 0, liked: false };

// One read for the whole catalog. The hero, viewer and virtualized cards can all
// show the same template, so a pending change belongs to the template, not a card.
export function useTemplateLikes(scope: string) {
  const { expired, current, run } = useStudioSession(scope);
  const client = useQueryClient();
  const queryKey = ['social', scope, 'likes'];
  const query = useQuery({
    queryKey,
    queryFn: () => run(studio.likes),
    enabled: !expired,
    staleTime: 30_000,
    refetchInterval: 90_000,
    gcTime: 0,
    retry: 1,
  });
  const busy = useRef(new Set<string>());
  const [pending, update] = useState<Counts>({});

  async function toggle(id: string, before: TemplateLike) {
    if (busy.current.has(id) || !current()) return;
    busy.current.add(id);
    const liked = !before.liked;
    update((old) => ({ ...old, [id]: { liked, count: before.count + (liked ? 1 : -1) } }));
    try {
      const result = await run((signal) => studio.setLike(id, liked, signal));
      // A focus refresh may have started before this write finished.
      await client.cancelQueries({ queryKey, exact: true });
      if (current()) client.setQueryData<Counts>(queryKey, (old) => ({ ...old, [id]: result }));
    } catch {
      if (current()) {
        toast.error('Couldn’t confirm your like. Refreshing likes…');
        void query.refetch();
      }
    } finally {
      busy.current.delete(id);
      if (current()) update((old) => {
        const next = { ...old };
        delete next[id];
        return next;
      });
    }
  }

  const like: LikeControl = (id, title, className) => {
    if (expired || !query.data) return null;
    const item = pending[id] ?? query.data[id] ?? empty;
    return <ClassicLikeButton key={id} {...item} title={title} className={className}
      pending={!!pending[id]} onToggle={() => void toggle(id, item)} />;
  };
  return { like, unavailable: !expired && !query.data && query.isError, retry: query.refetch };
}
