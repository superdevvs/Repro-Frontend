import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/components/auth';
import { getAccountProfileShootFilter, getAccountProfileShoots } from '@/components/accounts/accountProfileShoots';
import { transformShootFromApi, type ApiShoot } from '@/context/shootNormalization';
import { apiClient } from '@/services/api';
import type { UserData } from '@/types/auth';
import { readShootListPages, type ShootPage } from '@/utils/readShootListPages';

type AccountShootPage = ShootPage<ApiShoot> & {
  meta?: { editor_id?: number; created_by_id?: number };
};

export function useAccountProfileShoots(account: UserData | null, open: boolean) {
  const { user: viewer, role, isImpersonating, originalUser } = useAuth();
  const accountId = account?.id;
  const filter = account && getAccountProfileShootFilter(account.role);

  return useQuery({
    queryKey: ['account-profile-shoots', viewer?.id, role, isImpersonating, originalUser?.id, filter, accountId],
    enabled: open && !!accountId,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!filter || !accountId) throw new Error('Account is unavailable.');
      const readPage = async (page: number) => {
        const { data } = await apiClient.get<AccountShootPage>('/shoots', {
          params: {
            [filter]: accountId,
            tab: 'all',
            view: 'card',
            include_files: false,
            include_filters: false,
            per_page: 50,
            page,
          },
          signal,
        });
        if (!Array.isArray(data?.data)) throw new Error('Invalid shoot list response.');
        if ((filter === 'editor_id' || filter === 'created_by_id') && String(data.meta?.[filter]) !== String(accountId)) {
          throw new Error('The server did not apply the account filter.');
        }
        return data;
      };
      const result = await readShootListPages(await readPage(1), readPage, { signal });
      return getAccountProfileShoots(result.data?.map(transformShootFromApi) ?? []);
    },
  });
}