import { API_BASE_URL } from '@/config/env';
import { withTourUnit } from '@/features/shoot-units/unitTourData';
import type { PublicTourVariant } from './publicIguideModel';

/** Address lookup preserves the legacy precedence over an explicit shoot ID. */
export function buildPublicTourEndpoint(search: string | URLSearchParams, variant: PublicTourVariant): string | null {
  const params = new URLSearchParams(search);
  const endpoint = variant === 'generic-mls' ? 'g-mls' : variant;
  const base = `${API_BASE_URL.replace(/\/$/, '')}/api/public/shoots`;
  const address = params.get('address')?.trim();
  const city = params.get('city')?.trim();
  const state = params.get('state')?.trim();
  if (address && city && state) {
    const query = new URLSearchParams({ address, city, state });
    const zip = params.get('zip')?.trim();
    if (zip) query.set('zip', zip);
    return withTourUnit(`${base}/${endpoint}?${query.toString()}`, params.get('unitId'));
  }
  const shootId = params.get('shootId')?.trim();
  return shootId ? withTourUnit(`${base}/${encodeURIComponent(shootId)}/${endpoint}`, params.get('unitId')) : null;
}

const requestManifest = (endpoint: string, signal?: AbortSignal) =>
  fetch(endpoint, { signal, cache: 'no-cache', headers: { Accept: 'application/json' } });

let initial: { endpoint: string; promise: Promise<Response>; controller: AbortController; timeout: number } | undefined;

/** Begin the standalone route's manifest request while its view bundle loads. */
export function preparePublicTourManifest(pathname: string, search: string) {
  const route = pathname.match(/^\/tours?\/(branded|mls|g-mls)\/?$/i)?.[1]?.toLowerCase();
  if (!route || initial) return;
  const variant = route === 'g-mls' ? 'generic-mls' : route === 'branded' ? 'branded' : 'mls';
  const endpoint = buildPublicTourEndpoint(search, variant);
  if (!endpoint) return;

  const controller = new AbortController();
  const promise = requestManifest(endpoint, controller.signal);
  // A route may never mount. Its one-shot request expires without an unhandled rejection.
  void promise.catch(() => {});
  const timeout = window.setTimeout(() => { initial = undefined; controller.abort(); }, 15_000);
  initial = { endpoint, promise, controller, timeout };
}

export function loadPublicTourResponse(endpoint: string, signal?: AbortSignal): Promise<Response> {
  if (initial?.endpoint !== endpoint) return requestManifest(endpoint, signal);
  const { promise, controller, timeout } = initial;
  initial = undefined;
  window.clearTimeout(timeout);
  if (!signal) return promise;

  const cancel = () => controller.abort();
  if (signal.aborted) cancel();
  else signal.addEventListener('abort', cancel, { once: true });
  return promise.finally(() => signal.removeEventListener('abort', cancel));
}
