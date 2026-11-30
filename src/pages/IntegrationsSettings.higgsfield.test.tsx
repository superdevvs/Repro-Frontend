import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { IntegrationsSettingsContent } from './IntegrationsSettings';

const mock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn(), role: 'admin' }));
vi.mock('@/services/api', () => ({ apiClient: mock }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ role: mock.role }) }));
vi.mock('@/components/layout/DashboardLayout', () => ({ DashboardLayout: () => null }));
vi.mock('@/components/settings/AddressLookupTester', () => ({ AddressLookupTester: () => null }));

const path = '/integrations/higgsfield';
const url = '/settings?tab=integrations&integration=higgsfield';

function Location() {
  return <output data-testid="location">{useLocation().search}</output>;
}

function open(callback = '') {
  render(<MemoryRouter initialEntries={[url + callback]}><IntegrationsSettingsContent /><Location /></MemoryRouter>);
}

function reply(connected: boolean, enabled: boolean) {
  mock.get.mockImplementation(async (route: string) => ({
    data: route === path + '/status' ? { connected, enabled } : { success: false },
  }));
}

describe('Higgsfield workspace connection', () => {
  beforeEach(() => { vi.resetAllMocks(); mock.role = 'admin'; reply(false, false); });
  afterEach(cleanup);

  it.each(['client', 'editing_manager'])('hides the provider and skips its status request for %s', async role => {
    mock.role = role;
    open();
    expect(screen.queryByRole('tab', { name: 'Higgsfield' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Zillow' })).toHaveAttribute('aria-selected', 'true');
    expect(mock.get.mock.calls.some(([route]) => route === path + '/status')).toBe(false);
  });

  it('uses server status after a callback and removes the result from the URL', async () => {
    open('&higgsfield=connected');
    expect(await screen.findByText('Disconnected')).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Higgsfield' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('button', { name: 'Save Settings' })).not.toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('?tab=integrations&integration=higgsfield');
    expect(screen.getByTestId('location')).not.toHaveTextContent('&higgsfield=connected');
    expect(mock.post).not.toHaveBeenCalled();
  });

  it('starts consent only on a click and rejects an invalid provider destination', async () => {
    mock.post.mockResolvedValue({ data: { url: 'https://another.example/authorize' } });
    open('&higgsfield=cancelled');
    expect(await screen.findByText('Higgsfield authorization was cancelled.')).toBeVisible();
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Higgsfield' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('authorization link is invalid');
    expect(mock.post).toHaveBeenCalledWith(path + '/connect');
    expect(mock.post).toHaveBeenCalledTimes(1);
  });

  it.each([[false, 'Off during pilot'], [true, 'Enabled']] as const)('reports live client availability %s', async (enabled, label) => {
    mock.role = 'superadmin';
    reply(true, enabled);
    open();
    expect(await screen.findByText('Connected', { exact: true })).toBeVisible();
    expect(screen.getByText(label, { exact: true })).toBeVisible();
  });

  it('requires confirmation to disconnect and refreshes the server status', async () => {
    reply(true, false);
    mock.delete.mockImplementation(async () => { reply(false, false); return { data: { connected: false } }; });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect Higgsfield' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mock.delete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect Higgsfield' }));
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect workspace' }));
    expect(await screen.findByText('Disconnected')).toBeVisible();
    expect(mock.delete).toHaveBeenCalledWith(path + '/connection');
  });

  it('allows a failed status lookup to be retried without starting consent', async () => {
    mock.get.mockImplementation(async () => ({ data: {} }));
    open();
    expect(await screen.findByRole('alert')).toHaveTextContent('connection status is unavailable');
    reply(false, false);
    fireEvent.click(screen.getByRole('button', { name: 'Retry connection status' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Connect Higgsfield' })).toBeEnabled());
    expect(mock.post).not.toHaveBeenCalled();
  });
});
