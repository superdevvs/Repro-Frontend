import { getImpersonatedUserId } from '@/services/api';
import { listingStudioClient } from '@/services/listingStudioClientService';
import type { StudioEarlyOffer } from '@/types/listingStudioClient';

const dismissKey = (id: string) => `repro:listing-studio:early-2026:dismissed:${id}`;

// Persist before sending. The server compares the expected count, so a lost
// response or a concurrent dismissal in another tab cannot double-count.
function recordDismissal(accountId: string, expected: number) {
  const key = dismissKey(accountId) + ':pending';
  try { localStorage.setItem(key, String(expected)); } catch { /* Try the server directly. */ }
  void listingStudioClient.dismissEarlyOffer(expected).then(() => {
    if (localStorage.getItem(key) === String(expected)) localStorage.removeItem(key);
  }).catch(() => { /* Retry on the next eligible visit. */ });
}

export async function loadStudioOffer(accountId: string, signal: AbortSignal): Promise<StudioEarlyOffer | null> {
  if (signal.aborted || getImpersonatedUserId()) return null;
  try {
    const pending = localStorage.getItem(dismissKey(accountId) + ':pending');
    if (pending !== null && /^[012]$/.test(pending)) {
      recordDismissal(accountId, Number(pending));
      return null;
    }
    if (Number(localStorage.getItem(dismissKey(accountId))) > Date.now()) return null;
  } catch { /* Server-side suppression still applies. */ }
  const data = await listingStudioClient.earlyOffer(signal).catch(() => null);
  if (signal.aborted || !data || getImpersonatedUserId() || data.plan.code !== 'starter' ||
    data.dismissals >= 3 || !(Date.parse(data.expiresAt) > Date.now())) return null;
  return data;
}

export function dismissStudioOffer(accountId: string, expected: number) {
  try {
    localStorage.setItem(dismissKey(accountId), String(Date.now() + 86_400_000));
  } catch { /* Suppression is also recorded on the account. */ }
  if (!getImpersonatedUserId()) recordDismissal(accountId, expected);
}
