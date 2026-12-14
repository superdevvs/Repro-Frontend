import { useEffect, useState } from 'react';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import type { VideoCatalog } from '@/features/studio-video/types';
import { VideoEffectsShelf } from './VideoEffectsShelf';
import { VideoStylesShelf } from './VideoStylesShelf';

interface VideoLibraryShelfProps {
  search: string;
  busy: boolean;
  expanded: boolean;
  photoCount: number;
  onStyle: (slug: string) => void;
  onEffect: (slug: string) => void;
}

export function VideoLibraryShelf({ search, busy, expanded, photoCount, onStyle, onEffect }: VideoLibraryShelfProps) {
  const [catalog, setCatalog] = useState<VideoCatalog | null>(null);
  useEffect(() => {
    let live = true;
    studioVideoService.catalog().then(result => { if (live) setCatalog(result); }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  if (!catalog) return null;
  return <>
    {(catalog.libraryVersion ?? 0) >= 1 && (
      <VideoStylesShelf search={search} busy={busy} expanded={expanded} photoCount={photoCount} onPick={onStyle} />
    )}
    <VideoEffectsShelf effects={catalog.effects} search={search} busy={busy} expanded={expanded} onPick={onEffect} />
  </>;
}
