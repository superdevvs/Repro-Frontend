import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import GuestShootOverview from './GuestShootOverview';

const unverified = { verified: false, recipient: 'g***@example.com', sender_name: 'Alex Morgan', data: null };
const overview = { property: { address: '1211 Ripple Court', city: 'Pasadena', state: 'MD', zip: '21122', beds: 3, baths: 2, sqft: 1748 }, services: [], files: [], tours: [], expires_at: '2026-12-14T00:00:00Z' };
const plan_3d = { url: '/api/public/guest-shares/first/3d-plan' };
function SwitchInvitation() { const navigate = useNavigate(); return <button onClick={() => navigate('/guest/shoot/second')}>Next invitation</button>; }
function show() { return render(<MemoryRouter initialEntries={['/guest/shoot/first']}><SwitchInvitation /><Routes><Route path="/guest/shoot/:token" element={<GuestShootOverview />} /></Routes></MemoryRouter>); }
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('guest Magic Link overview', () => {
  it('closes a preview when refreshed access no longer includes the file', async () => {
    const file = { id: 1, kind: 'photo', name: 'Front.jpg', preview_url: '/api/public/guest-shares/first/files/1', download_url: '/api/public/guest-shares/first/files/1?download=1' };
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ ...unverified, verified: true, data: { ...overview, files: [file] } }))
      .mockResolvedValue(Response.json({ ...unverified, verified: true, data: overview }));
    vi.stubGlobal('fetch', fetchMock); show();
    fireEvent.click(await screen.findByRole('button', { name: 'Preview Front.jpg' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent(window, new Event('focus'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('link', { name: 'Download Front.jpg' })).not.toBeInTheDocument();
  });

  it('requires email verification before rendering property content', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json(unverified))
      .mockResolvedValueOnce(Response.json({ message: 'Code sent' }))
      .mockResolvedValueOnce(Response.json({ message: 'Verified' }))
      .mockResolvedValueOnce(Response.json({ ...unverified, verified: true, data: overview }));
    vi.stubGlobal('fetch', fetchMock); show();
    fireEvent.click(await screen.findByRole('button', { name: 'Email me a verification code' }));
    expect(screen.getByText('Alex Morgan')).toBeInTheDocument();
    expect(screen.getByText(/shared this link with you/)).toBeInTheDocument();
    expect(screen.queryByText('1211 Ripple Court')).not.toBeInTheDocument();
    fireEvent.change(await screen.findByLabelText('Six-digit code'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'View property' }));
    await screen.findByRole('heading', { name: '1211 Ripple Court' });
    expect(fetchMock.mock.calls[2][1]).toMatchObject({ credentials: 'include', method: 'POST', body: JSON.stringify({ code: '123456' }) });
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Authorization');
  });

  it('keeps the 3D Plan within its verified guest session', async () => {
    vi.stubGlobal('ResizeObserver', class {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe() { this.callback([{ contentRect: new DOMRectReadOnly(0, 0, 800, 600) } as ResizeObserverEntry], this as unknown as ResizeObserver); }
      disconnect() {}
    });
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(Response.json({ ...unverified, verified: true, data: { ...overview, plan_3d } }))
      .mockResolvedValue(Response.json({ ...unverified, verified: true, data: overview })));
    show();
    const card = await screen.findByRole('button', { name: /3D Plan/ });
    const title = 'Interactive 3D floor plan for 1211 Ripple Court';
    expect(screen.queryByTitle(title)).not.toBeInTheDocument();
    fireEvent.click(card);
    const frame = await screen.findByTitle<HTMLIFrameElement>(title);
    expect(frame).toHaveAttribute('src', plan_3d.url);
    expect(frame).toHaveAttribute('sandbox', 'allow-scripts');
    expect(frame).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(frame.contentWindow).toBeTruthy();
    const escape = 'repro-3d-plan:escape';
    fireEvent(window, new MessageEvent('message', { origin: 'null', source: window, data: escape }));
    fireEvent(window, new MessageEvent('message', { origin: window.location.origin, source: frame.contentWindow, data: escape }));
    fireEvent(window, new MessageEvent('message', { origin: 'null', source: frame.contentWindow, data: 'other' }));
    expect(screen.getByRole('dialog', { name: '3D Plan' })).toBeInTheDocument();
    fireEvent(window, new MessageEvent('message', { origin: 'null', source: frame.contentWindow, data: escape }));
    expect(screen.queryByTitle(title)).not.toBeInTheDocument();

    fireEvent.click(card);
    await screen.findByTitle(title);
    fireEvent(window, new Event('focus'));
    await waitFor(() => expect(screen.queryByTitle(title)).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /3D Plan/ })).not.toBeInTheDocument();
  });

  it('refreshes a generating plan and replaces an open viewer when the revision changes', async () => {
    vi.stubGlobal('ResizeObserver', class {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe() { this.callback([{ contentRect: new DOMRectReadOnly(0, 0, 800, 600) } as ResizeObserverEntry], this as unknown as ResizeObserver); }
      disconnect() {}
    });
    const verified = { ...unverified, verified: true };
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(Response.json({ ...verified, data: { ...overview, plan_3d: { status: 'generating' } } }))
      .mockResolvedValueOnce(Response.json({ ...verified, data: { ...overview, plan_3d: { ...plan_3d, status: 'ready', revision: 'rev-a' } } }))
      .mockResolvedValueOnce(Response.json({ ...verified, data: { ...overview, plan_3d: { ...plan_3d, status: 'ready', revision: 'rev-b' } } })));
    show();
    expect(await screen.findByRole('status')).toHaveTextContent('Generating');
    expect(screen.queryByRole('button', { name: /3D Plan/ })).not.toBeInTheDocument();

    fireEvent(window, new Event('focus'));
    const trigger = await screen.findByRole('button', { name: /3D Plan/ });
    fireEvent.click(trigger);
    await screen.findByTitle('Interactive 3D floor plan for 1211 Ripple Court');

    fireEvent(window, new Event('focus'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: /3D Plan/ })).toBeInTheDocument();
  });

  it.each([
    [false, plan_3d.url],
    [true, '/api/public/guest-shares/second/3d-plan'],
    [true, 'https://example.com/api/public/guest-shares/first/3d-plan'],
  ])('omits the 3D Plan for a response outside the verified session (%s, %s)', async (verified, url) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ...unverified, verified, data: { ...overview, plan_3d: { url } } })));
    show();
    if (verified) await screen.findByRole('heading', { name: '1211 Ripple Court' });
    else await screen.findByText(/Verify g\*\*\*@example.com/);
    expect(screen.queryByRole('button', { name: /3D Plan/ })).not.toBeInTheDocument();
  });

  it('aborts an old verification and resets code entry when another Magic Link opens', async () => {
    let finishVerification!: (value: Response) => void;
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json(unverified))
      .mockResolvedValueOnce(Response.json({}))
      .mockImplementationOnce(() => new Promise<Response>(resolve => { finishVerification = resolve; }))
      .mockResolvedValue(Response.json({ ...unverified, recipient: 'n***@example.com' }));
    vi.stubGlobal('fetch', fetchMock); show();
    fireEvent.click(await screen.findByRole('button', { name: 'Email me a verification code' }));
    fireEvent.change(await screen.findByLabelText('Six-digit code'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'View property' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    const signal = fetchMock.mock.calls[2][1].signal as AbortSignal;
    fireEvent.click(screen.getByRole('button', { name: 'Next invitation' }));
    await screen.findByText(/Verify n\*\*\*@example.com/);
    expect(signal.aborted).toBe(true);
    expect(screen.queryByLabelText('Six-digit code')).not.toBeInTheDocument();
    await act(async () => { finishVerification(Response.json({})); });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(screen.queryByText('1211 Ripple Court')).not.toBeInTheDocument();
  });

  it.each(['unverified', 'revoked'])('does not restore stale media after a newer %s access refresh', async (state) => {
    const file = { id: 1, kind: 'photo', name: 'Front.jpg', preview_url: '/api/public/guest-shares/first/files/1', download_url: '/api/public/guest-shares/first/files/1?download=1' };
    const verified = { ...unverified, verified: true, data: { ...overview, files: [file] } };
    const pending: Array<(response: Response) => void> = [];
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json(verified))
      .mockImplementation(() => new Promise<Response>(resolve => pending.push(resolve)));
    vi.stubGlobal('fetch', fetchMock); show();
    fireEvent.click(await screen.findByRole('button', { name: 'Preview Front.jpg' }));
    fireEvent(window, new Event('focus'));
    fireEvent(window, new Event('focus'));
    await waitFor(() => expect(pending).toHaveLength(2));
    await act(async () => pending[1](state === 'unverified' ? Response.json(unverified) : Response.json({ message: 'This invitation has expired.' }, { status: 410 })));
    await waitFor(() => expect(screen.queryByRole('heading', { name: '1211 Ripple Court' })).not.toBeInTheDocument());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await act(async () => pending[0](Response.json(verified)));
    expect(screen.queryByRole('heading', { name: '1211 Ripple Court' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Download Front.jpg' })).not.toBeInTheDocument();
  });

  it('keeps newly released content when an older refresh fails later', async () => {
    const pending: Array<(response: Response) => void> = [];
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ ...unverified, verified: true, data: overview }))
      .mockImplementation(() => new Promise<Response>(resolve => pending.push(resolve)));
    vi.stubGlobal('fetch', fetchMock); show();
    await screen.findByRole('heading', { name: '1211 Ripple Court' });
    fireEvent(window, new Event('focus'));
    fireEvent(window, new Event('focus'));
    await waitFor(() => expect(pending).toHaveLength(2));
    const floorplan = { id: 2, kind: 'floorplan', name: 'Floorplan.pdf', preview_url: '/api/public/guest-shares/first/files/2', download_url: '/api/public/guest-shares/first/files/2?download=1' };
    await act(async () => pending[1](Response.json({ ...unverified, verified: true, data: { ...overview, files: [floorplan] } })));
    await screen.findByRole('tab', { name: 'Floorplans (1)' });
    await act(async () => pending[0](Response.json({ message: 'An older request failed.' }, { status: 503 })));
    expect(screen.getByRole('heading', { name: '1211 Ripple Court' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Floorplans (1)' })).toBeInTheDocument();
    expect(screen.queryByText('An older request failed.')).not.toBeInTheDocument();
  });
});
