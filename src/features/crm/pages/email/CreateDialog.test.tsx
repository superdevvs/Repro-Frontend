import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { CreateDialog } from './CreateDialog';
import TemplateEditorPage from './TemplateEditorPage';
import EmailPage from './EmailPage';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock('../../api', async (original) => ({ ...await original<typeof import('../../api')>(), crmApi: api }));
vi.mock('../../components/RichText', () => ({ RichText: () => null, EmailFrame: () => null }));
const list = { id: 12, name: 'Open house', group: 'clients' };

beforeEach(() => vi.resetAllMocks());

function mount({ kind = 'campaign', canEdit = true, approved = false, initialTemplateId = undefined, page = false }: {
  kind?: 'campaign' | 'template'; canEdit?: boolean; approved?: boolean; initialTemplateId?: number; page?: boolean;
} = {}) {
  let status = approved ? 'approved' : 'draft';
  const template = () => {
    const version = { id: 18, version_no: 1, status, subject: 'Invite', body_html: '<p>Welcome</p>' };
    return { id: 7, name: 'Invite', kind: 'campaign', latest: version, approved: status === 'approved' ? version : null, has_pending_changes: status === 'draft' };
  };
  api.get.mockImplementation(async (path: string) => {
    if (path === '/meta') return { me: { id: 3 }, can: { approve_templates: canEdit, create_campaigns: true, select_client_accounts: canEdit } };
    if (path === '/campaigns') return { data: [] };
    if (path === '/campaigns/client-audience') return { total: 15, reachable: 2, no_consent: 13 };
    if (path === '/templates/7') return { template: template() };
    if (path === '/templates') return { data: status === 'approved' ? [template()] : [] };
    throw new Error(path);
  });
  api.post.mockImplementation(async (path: string) => {
    if (path === '/templates') return { template: template() };
    if (path === '/templates/7/submit') status = 'pending';
    if (path === '/template-versions/18/approve') status = 'approved';
    if (path === '/campaigns') return { campaign: { id: 9 } };
    return {};
  });
  api.put.mockResolvedValue({});
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[page ? '/crm/email?tab=campaigns&audience=client' : '/']}><Routes>
    <Route path="/crm/email" element={<EmailPage />} />
    <Route path="/" element={<CreateDialog kind={kind} onClose={vi.fn()} list={kind === 'campaign' ? list : undefined} initialTemplateId={initialTemplateId} />} />
    <Route path="/crm/email/templates/:id" element={<TemplateEditorPage />} />
    <Route path="/crm/email/campaigns/:id" element={<div>Review audience</div>} />
  </Routes></MemoryRouter></QueryClientProvider>);
}

it('creates a campaign template draft and resumes the same campaign, list and group only after approval', async () => {
  mount();
  expect(await screen.findByText('No approved campaign templates yet.')).toBeVisible();
  expect(api.get).toHaveBeenCalledWith('/templates', { kind: 'campaign', approved_only: 1 });
  fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Spring' } });
  expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'New campaign template' }));
  expect(screen.queryByLabelText('Used for')).toBeNull();
  fireEvent.change(screen.getByLabelText(/^Template name/), { target: { value: 'Invite' } });
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByLabelText(/^Name/)).toHaveValue('Spring');
  fireEvent.click(screen.getByRole('button', { name: 'New campaign template' }));
  fireEvent.click(screen.getByRole('button', { name: 'Create draft' }));
  const submit = await screen.findByRole('button', { name: 'Submit for review' });
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/templates', expect.objectContaining({ kind: 'campaign', name: 'Invite' }));
  expect(screen.queryByRole('button', { name: 'Continue campaign' })).toBeNull();
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  const approve = await screen.findByRole('button', { name: 'Approve' });
  expect(screen.queryByRole('button', { name: 'Continue campaign' })).toBeNull();
  fireEvent.click(approve);
  fireEvent.click(await screen.findByRole('button', { name: 'Continue campaign' }));
  expect(await screen.findByText(/Open house · clients/)).toBeVisible();
  expect(screen.getByLabelText(/^Name/)).toHaveValue('Spring');
  expect(await screen.findByRole('combobox')).toHaveValue('7');
  fireEvent.click(screen.getByRole('button', { name: 'Create' }));
  expect(await screen.findByText('Review audience')).toBeVisible();
  expect(api.post).toHaveBeenLastCalledWith('/campaigns', { name: 'Spring', template_id: 7, audience: { list_id: 12, list_group: 'clients' } });
  expect(api.post).toHaveBeenCalledTimes(4);
});

it('opens the Clients account group from compose and keeps it through template approval', async () => {
  mount({ page: true });
  expect(await screen.findByLabelText('Audience')).toHaveValue('client');
  expect(screen.getByText(/recorded marketing consent/)).toBeVisible();
  expect(await screen.findByText('2 eligible')).toBeVisible();
  expect(screen.getByText('13 without marketing consent')).toBeVisible();
  fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Spring' } });
  fireEvent.click(screen.getByRole('button', { name: 'New campaign template' }));
  fireEvent.click(screen.getByRole('button', { name: 'Create draft' }));
  const submit = await screen.findByRole('button', { name: 'Submit for review' });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Continue campaign' }));
  expect(await screen.findByLabelText('Audience')).toHaveValue('client');
  const create = screen.getByRole('button', { name: 'Create' });
  await waitFor(() => expect(create).toBeEnabled());
  fireEvent.click(create);
  expect(await screen.findByText('Review audience')).toBeVisible();
  expect(api.post).toHaveBeenLastCalledWith('/campaigns', { name: 'Spring', template_id: 7, audience: { account_group: 'client' } });
});

it('does not open a client campaign or offer account groups to unauthorized reps', async () => {
  mount({ page: true, canEdit: false, approved: true });
  fireEvent.click(await screen.findByRole('button', { name: 'New campaign' }));
  expect(await screen.findByLabelText(/^Template/)).toBeVisible();
  expect(screen.queryByLabelText('Audience')).toBeNull();
  expect(api.post).not.toHaveBeenCalled();
});

it('leaves the general template dialog on one-off email', async () => {
  mount({ kind: 'template' });
  expect(screen.getByLabelText('Used for')).toHaveValue('one_off');
  fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Thanks' } });
  const create = screen.getByRole('button', { name: 'Create' });
  await waitFor(() => expect(create).toBeEnabled());
  fireEvent.click(create);
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/templates', expect.objectContaining({ kind: 'one_off' })));
});

it('guides non-editors to an admin when the list of approved templates is empty', async () => {
  mount({ canEdit: false });
  expect(await screen.findByText(/Ask an admin/)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'New campaign template' })).toBeNull();
  expect(api.post).not.toHaveBeenCalled();
});

it('requires a fresh selection when a previous template is no longer available', async () => {
  mount({ approved: true, initialTemplateId: 99 });
  const select = await screen.findByRole('combobox');
  expect(screen.getByRole('button', { name: 'New campaign template' })).toBeEnabled();
  fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Spring' } });
  expect(select).toHaveValue('');
  const create = screen.getByRole('button', { name: 'Create' });
  expect(create).toBeDisabled();
  fireEvent.change(select, { target: { value: '7' } });
  expect(create).toBeEnabled();
});
