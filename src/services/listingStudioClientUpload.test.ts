import { createServer } from 'node:http';
import { once } from 'node:events';
import { expect, it } from 'vitest';
import { apiClient } from './api';
import { listingStudioClient } from './listingStudioClientService';

it('uploads the original file bytes and idempotency key in a browser-generated multipart request', async () => {
  const received: { path?: string; type?: string; key?: string; body: Buffer }[] = [];
  const server = createServer(async (request, response) => {
    response.setHeader('Access-Control-Allow-Origin', window.location.origin);
    if (request.method === 'OPTIONS') {
      response.setHeader('Access-Control-Allow-Methods', 'POST');
      response.setHeader('Access-Control-Allow-Headers', request.headers['access-control-request-headers'] ?? '');
      response.writeHead(204).end();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    received.push({ path: request.url, type: request.headers['content-type'], key: String(request.headers['idempotency-key']), body: Buffer.concat(chunks) });
    response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ success: true, data: { upload: { id: 'fixture' } } }));
  });
  const baseURL = apiClient.defaults.baseURL;
  const adapter = apiClient.defaults.adapter;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a loopback port');
    apiClient.defaults.baseURL = 'http://127.0.0.1:' + address.port + '/api';
    apiClient.defaults.adapter = 'xhr';
    const bytes = new Uint8Array([255, 216, 255, 0, 13, 10, 128, 255, 217]);
    const photo = new File([bytes], 'studio-fixture.jpg', { type: 'image/jpeg' });
    await expect(listingStudioClient.upload(photo, 'repeatable-fixture-key')).resolves.toMatchObject({ id: 'fixture' });
    expect(received).toHaveLength(1);
    const [request] = received;
    expect(request.path).toBe('/api/listing-studio/client/uploads');
    expect(request.key).toBe('repeatable-fixture-key');
    const boundary = /^multipart\/form-data;\s*boundary="?([^";]+)"?$/i.exec(request.type ?? '')?.[1];
    expect(boundary).toBeTruthy();
    const message = request.body.toString('latin1');
    expect(message).toContain('--' + boundary + '\r\n');
    expect(message).toMatch(/Content-Disposition: form-data; name="photo"; filename="studio-fixture.jpg"\r\n/i);
    expect(message).toContain('image/jpeg\r\n\r\n' + Buffer.from(bytes).toString('latin1') + '\r\n--' + boundary + '--');
  } finally {
    apiClient.defaults.baseURL = baseURL;
    apiClient.defaults.adapter = adapter;
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
