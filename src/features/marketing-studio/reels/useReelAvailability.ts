import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/components/auth/AuthProvider';
import { studioVideoService } from '@/features/studio-video/studioVideoService';

/** Feed and viewer share a short-lived status, scoped to the active account. */
export function useReelAvailability(eligible: boolean) {
  const { user, isImpersonating } = useAuth();
  const enabled = eligible && user?.id != null;
  const status = useQuery({
    queryKey: ['reel-availability', user?.id, user?.role, !!isImpersonating],
    enabled,
    // The classic renderer's creation.enabled switch is independent of continuous tours.
    queryFn: async () => (await studioVideoService.catalog()).creation?.continuousReel === true,
    staleTime: 30_000,
    retry: false,
  });
  return {
    checking: enabled && status.isLoading,
    canGenerate: enabled && status.isSuccess && status.data === true,
  };
}
