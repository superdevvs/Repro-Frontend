import type { LinkState } from './studioApi';

// Post for Me can return a hosted login or the network's own OAuth screen.
// A network-specific link must belong to the channel the user selected.
const loginHosts = new Map([
  [
    'instagram',
    ['instagram.com', 'www.instagram.com', 'api.instagram.com', 'facebook.com', 'www.facebook.com'],
  ],
  ['facebook', ['facebook.com', 'www.facebook.com']],
  ['linkedin', ['linkedin.com', 'www.linkedin.com']],
  ['pinterest', ['pinterest.com', 'www.pinterest.com']],
  ['x', ['x.com', 'www.x.com', 'api.x.com', 'twitter.com', 'www.twitter.com', 'api.twitter.com']],
  ['threads', ['threads.net', 'www.threads.net', 'threads.com', 'www.threads.com']],
  ['tiktok', ['tiktok.com', 'www.tiktok.com']],
  ['youtube', ['accounts.google.com']],
]);

export function canConnect(state: LinkState | undefined, code: string) {
  return !!state?.configured && state.channels.includes(code) && loginHosts.has(code);
}

export function verifiedAccountLink(channel: string, raw: string): boolean {
  const native = loginHosts.get(channel);
  if (!native || !/^https:\/\/[a-z0-9.-]+(?::443)?(?:[/?#]|$)/i.test(raw) || /[^\x21-\x7e]|\\/.test(raw))
    return false;
  try {
    const url = new URL(raw);
    return (
      url.hostname === 'postforme.dev' ||
      url.hostname.endsWith('.postforme.dev') ||
      native.includes(url.hostname)
    );
  } catch {
    return false;
  }
}
