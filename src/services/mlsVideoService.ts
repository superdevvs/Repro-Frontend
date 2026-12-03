import { API_BASE_URL } from '@/config/env';
import { getApiHeaders } from '@/services/api';

export type MlsVideoChoice =
  | { mode: 'automatic' | 'skip' }
  | { mode: 'file'; file_id: number; content_version: number; confirmed: true };

export interface MlsVideoSelection {
  selection: { mode: MlsVideoChoice['mode']; file_id: number | null; content_version?: number | null };
  candidates: Array<{ id: number; name: string; preview_url: string | null; content_version: number }>;
  has_mls_video: boolean;
  show_on_mls: boolean;
}

export class MlsVideoRequestError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

async function mlsVideoRequest(
  shootId: string | number,
  unitId: string | number | undefined,
  choice?: MlsVideoChoice,
  signal?: AbortSignal,
): Promise<MlsVideoSelection> {
  const scope = unitId == null ? '' : '?' + new URLSearchParams({ unitId: String(unitId) });
  const response = await fetch(`${API_BASE_URL}/api/shoots/${shootId}/mls-video${scope}`, {
    method: choice ? 'PATCH' : 'GET',
    headers: getApiHeaders(),
    signal,
    ...(choice ? { body: JSON.stringify(choice) } : {}),
  });
  const payload = await response.json().catch(() => null);
  const result = payload?.data ?? payload;
  if (!response.ok || !result?.selection || !Array.isArray(result.candidates)) {
    throw new MlsVideoRequestError(response.status, payload?.message || 'Could not load the MLS video choice. Please try again.');
  }
  return result;
}

export const getMlsVideoSelection = (
  shootId: string | number, unitId?: string | number, signal?: AbortSignal,
) => mlsVideoRequest(shootId, unitId, undefined, signal);

export const saveMlsVideoSelection = (
  shootId: string | number, unitId: string | number | undefined, choice: MlsVideoChoice,
) => mlsVideoRequest(shootId, unitId, choice);
