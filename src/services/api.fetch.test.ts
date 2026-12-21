import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/config/env', () => ({ API_BASE_URL: 'https://dashboard-api.example.org' }));
vi.mock('@/features/system-overview/telemetryClient', () => ({
  createTraceId: () => 'trace',
  getCurrentTelemetryRoute: () => '/shoots',
  getTelemetrySessionId: () => 'session',
  trackTelemetryAction: vi.fn(),
  trackTelemetryBlocker: vi.fn(),
  trackTelemetryError: vi.fn(),
}));
vi.mock('@/realtime/realtimeEvents', () => ({ emitRealtimeEvent: vi.fn() }));

describe('Dashboard fetch credentials', () => {
  const transport = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
  const sentHeaders = () => new Headers(transport.mock.calls[0][1]?.headers);

  beforeAll(async () => {
    vi.stubGlobal('fetch', transport);
    localStorage.setItem('authToken', 'synthetic-token');
    localStorage.setItem('originalUser', '{"id":1}');
    localStorage.setItem('user', '{"id":7}');
    await import('./api');
  });
  beforeEach(() => { transport.mockClear(); });
  afterAll(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it.each(['/api/shoots/42', new URL('https://dashboard-api.example.org/api/shoots/42')])(
    'adds the user and trace headers for trusted API requests to %s', async (url) => {
      await window.fetch(url);
      const headers = sentHeaders();
      expect(headers.get('Authorization')).toBe('Bearer synthetic-token');
      expect(headers.get('X-Impersonate-User-Id')).toBe('7');
      expect(headers.get('X-Trace-Id')).toBe('trace');
    },
  );

  it.each([
    'https://media.example.org/api/signed',
    '//dashboard-api.example.org.external.example/api/signed',
    'https://dashboard-api.example.org:8081/api/signed',
    'http://dashboard-api.example.org/api/signed',
    '/private/api/file',
    '/api/../image.jpg',
    '/image.jpg?next=/api/shoots',
    '/image.jpg#/api/shoots',
  ])('does not inject any Dashboard headers into %s', async (url) => {
    await window.fetch(url);
    expect(transport).toHaveBeenCalledExactlyOnceWith(url, undefined);
  });

  it('keeps signed same-origin downloads credential free, including Request objects', async () => {
    const options = { credentials: 'omit', redirect: 'error', headers: { Range: 'bytes=0-99' } } as const;
    await window.fetch('/api/media/signed', options);
    expect(transport).toHaveBeenCalledExactlyOnceWith('/api/media/signed', options);
    const request = new Request('https://dashboard-api.example.org/api/media/signed', options);
    await window.fetch(request);
    expect(transport).toHaveBeenLastCalledWith(request, undefined);
  });

  it('retains existing headers and an explicit caller token on authenticated Request objects', async () => {
    const request = new Request('https://dashboard-api.example.org/api/shoots', {
      headers: { Authorization: 'Bearer caller', Accept: 'image/png' },
    });
    await window.fetch(request);
    const headers = sentHeaders();
    expect(headers.get('Authorization')).toBe('Bearer caller');
    expect(headers.get('Accept')).toBe('image/png');
    expect(headers.get('X-Impersonate-User-Id')).toBe('7');
  });
});
