import { validRecipe, type Recipe } from './reelModel';

export type Snapshot = { recipe: Recipe; editIds: string[]; listingId?: string };
export type Recovery = Snapshot & { projectId: string; version: number };

export function recoveryKey(userId: string, projectId?: string, listing?: string) {
  return 'studio-reel:v1:' + userId + ':' + (projectId ?? 'new:' + (listing || ''));
}

// Keep an accepted plan and its original project together. The server's saved revision wins over a stale tab.
export function readRecovery(key: string, projectId?: string, version = 0): Recovery | undefined {
  try {
    const recovered = JSON.parse(sessionStorage.getItem(key) || 'null') as Recovery;
    if (
      !recovered ||
      typeof recovered.projectId !== 'string' ||
      !/^[a-f\d-]{36}$/i.test(recovered.projectId) ||
      (projectId && projectId !== recovered.projectId) ||
      recovered.version !== version ||
      !Array.isArray(recovered.editIds) ||
      !recovered.editIds.every((id) => typeof id === 'string' && id.length <= 128) ||
      (recovered.listingId != null && typeof recovered.listingId !== 'string') ||
      !validRecipe(recovered.recipe)
    )
      return;
    return recovered;
  } catch {
    return;
  }
}

export function writeRecovery(key: string, value?: Recovery) {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
