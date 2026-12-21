import { expect, it } from 'vitest';
import { canConnect, verifiedAccountLink } from './accountLinks';

it.each([
  ['instagram', 'api.instagram.com'],
  ['instagram', 'www.facebook.com'],
  ['facebook', 'facebook.com'],
  ['linkedin', 'www.linkedin.com'],
  ['youtube', 'accounts.google.com'],
  ['x', 'api.twitter.com'],
  ['x', 'x.com'],
  ['tiktok', 'www.tiktok.com'],
  ['pinterest', 'www.pinterest.com'],
  ['threads', 'www.threads.com'],
])('allows %s to use its native login on %s and the hosted flow', (code, host) => {
  expect(verifiedAccountLink(code, 'https://' + host + '/oauth?state=test')).toBe(true);
  expect(verifiedAccountLink(code, 'https://auth.postforme.dev/connect/test')).toBe(true);
  expect(verifiedAccountLink(code, 'https://postforme.dev:443/authorize')).toBe(true);
});

it.each([
  '//postforme.dev/authorize',
  'javascript:alert(1)',
  'https://postforme.dev:8080/',
  'https://postforme.dev.example.com/authorize',
  'https://fakepostforme.dev/',
  'http://postforme.dev/',
  'https://example.org@postforme.dev/',
  'https://@postforme.dev/',
  'https://app.postforme.dev@example.org/',
  'https://app.postforme.dev\\evil',
  'https://app.postforme.dev/\nlogin',
  'https://www.linke\tdin.com/',
  'https://www.facebook.com/',
])('rejects an unsafe or mismatched LinkedIn authorization URL %j', (url) => {
  expect(verifiedAccountLink('linkedin', url)).toBe(false);
});

it('keeps unsupported networks manual even when stale provider settings are returned', () => {
  const links = { configured: true, channels: ['bluesky', 'reddit', 'linkedin'], accounts: [] };
  expect(canConnect(links, 'linkedin')).toBe(true);
  expect(canConnect({ ...links, configured: false }, 'linkedin')).toBe(false);
  expect(canConnect(links, 'instagram')).toBe(false);
  expect(canConnect(links, 'bluesky')).toBe(false);
  expect(verifiedAccountLink('reddit', 'https://app.postforme.dev/authorize')).toBe(false);
});
