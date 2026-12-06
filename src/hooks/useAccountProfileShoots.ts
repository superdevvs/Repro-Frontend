import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/components/auth';
import { getAccountProfileShootFilter, getAccountProfileShoots } from '@/components/accounts/accountProfileShoots';
import { transformShootFromApi, type ApiShoot } from '@/context/shootNormalization';
import { apiClient } from '@/services/api';
import type { UserData } from '@/types/auth';

type AccountShootProjection = {
  data: ApiShoot[];
  meta: Record<string, number>;
};

export function useAccountProfileShoots(account: UserData | null, open: boolean) {
  const { user: viewer, role, isImpersonating, originalUser } = useAuth();
  const accountId = account?.id;
  const filter = account && getAccountProfileShootFilter(account.role);

  return useQuery({
    queryKey: ['account-profile-shoots', viewer?.id, role, isImpersonating, originalUser?.id, filter, accountId],
    enabled: open && !!accountId,
    staleTime: 30_000,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!filter || !accountId) throw new Error('Account is unavailable.');
      const { data } = await apiClient.get<AccountShootProjection>('/shoots', {
        params: { [filter]: accountId, tab: 'all', view: 'account-stats' },
        signal,
      });
      if (!Array.isArray(data?.data) || String(data.meta?.[filter]) !== String(accountId)) {
        throw new Error('The server did not return the account’s shoot history.');
      }
      return getAccountProfileShoots(data.data.map(transformShootFromApi));
    },
  });
}
