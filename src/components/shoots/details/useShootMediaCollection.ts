import { useCallback, useEffect, useState } from 'react';

type MediaCollection = 'uploaded' | 'edited';

const editedReviewStatuses = new Set(['ready', 'delivered', 'client_delivered', 'workflow_completed', 'finalized']);

interface ShootMediaCollectionOptions {
  shootId?: string | number | null;
  open?: boolean;
  requested?: MediaCollection;
  isClient: boolean;
  canReviewDelivery: boolean;
  status: string;
  editedCount: number;
}

export function useShootMediaCollection({
  shootId, open = true, requested, isClient, canReviewDelivery, status, editedCount,
}: ShootMediaCollectionOptions) {
  const scope = `${shootId ?? ''}:${isClient}:${requested ?? ''}`;
  const [selection, setSelection] = useState<{ scope: string; collection: MediaCollection }>();
  useEffect(() => {
    if (!open) setSelection(undefined);
  }, [open]);

  const chooseCollection = useCallback((collection: MediaCollection) => {
    setSelection({ scope, collection });
  }, [scope]);

  const defaultCollection = canReviewDelivery && editedCount > 0 && editedReviewStatuses.has(status)
    ? 'edited' : 'uploaded';
  const chosen = selection?.scope === scope ? selection.collection : undefined;
  return [isClient ? 'edited' : chosen ?? requested ?? defaultCollection, chooseCollection] as const;
}
