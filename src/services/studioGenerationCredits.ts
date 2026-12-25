import { apiClient } from './api';

export interface GenerationAccount {
  id: number;
  name: string;
  email: string;
  role: string;
}

export interface GenerationBalance extends GenerationAccount {
  shared_remaining: number;
  unlimited: boolean;
  monthly_limit?: number;
  included_remaining?: number;
  top_up_remaining?: number;
  resets_at?: string;
}

const root = '/admin/robbie-settings/listing-studio/credit-accounts';

export const studioGenerationCredits = {
  async ownBalance(signal?: AbortSignal) {
    return (await apiClient.get<{ data: GenerationBalance }>('/marketing-studio/generation-credits', { signal })).data.data;
  },
  async search(search: string, signal?: AbortSignal) {
    return (await apiClient.get<{ data: GenerationAccount[] }>(root, { params: { search }, signal })).data.data;
  },
  async balance(id: number, signal?: AbortSignal) {
    return (await apiClient.get<{ data: GenerationBalance }>(root + '/' + id, { signal })).data.data;
  },
  async topUp(id: number, amount: number, key: string) {
    return (await apiClient.post<{ data: GenerationBalance; grant: { id: number; amount: number } }>(
      root + '/' + id + '/top-ups', { amount, idempotency_key: key },
    )).data;
  },
};
