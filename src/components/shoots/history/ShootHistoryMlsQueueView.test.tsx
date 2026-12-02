import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import API_ROUTES from '@/lib/api'
import { ShootHistoryMlsQueueView } from './ShootHistoryMlsQueueView'

const mocks = vi.hoisted(() => ({
  mobile: true,
  get: vi.fn(),
  post: vi.fn(),
  buildPayload: vi.fn(),
  toast: vi.fn(),
}))
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => mocks.mobile }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }))
vi.mock('@/services/api', () => ({ apiClient: { get: mocks.get, post: mocks.post } }))
vi.mock('@/utils/brightMls', () => ({ buildBrightMlsPublishPayloadWithFallback: mocks.buildPayload }))

const missingMls = {
  id: 6002,
  address: '5921 King James Drive, Unit 4, Alexandria, VA',
  mls_id: null,
  client: 'Example Client',
  photographer: 'Example Photographer',
  status: null,
  last_published: null,
  manifest_id: null,
  response: { success: false, status: 'error' },
}
const failed = {
  ...missingMls,
  id: 5933,
  address: '5545 Peppercorn Drive, Burke, VA',
  mls_id: 'VA01234',
  status: 'error',
  manifest_id: 'manifest-5933',
  response: 'Legacy provider response',
}
const published = {
  ...missingMls,
  id: 2470,
  address: '7950 Forest Path Way, , ',
  status: 'published',
  last_published: '2026-11-25T12:00:00Z',
  response: null,
}
const queue = { data: { success: true, data: [missingMls, failed, published] } }

beforeEach(() => {
  vi.resetAllMocks()
  mocks.mobile = true
  mocks.get.mockResolvedValue(queue)
})

describe('MLS Queue inside Shoot History', () => {
  it('retains the shoot number and status pill when switching to compact rows', async () => {
    const user = userEvent.setup()
    render(<ShootHistoryMlsQueueView />)
    const record = await screen.findByRole('button', { name: /5545 Peppercorn Drive/i })
    expect(record).toHaveTextContent('VA01234')
    await user.click(screen.getByRole('button', { name: 'List options' }))
    await user.click(screen.getByRole('menuitemradio', { name: 'Compact list' }))
    expect(record).toHaveTextContent('#5933')
    expect(record).toHaveTextContent('Error')
    expect(record).not.toHaveTextContent('VA01234')
    await user.click(record)
    const drawer = await screen.findByRole('dialog', { name: /5545 Peppercorn Drive/i })
    expect(within(drawer).getByText('VA01234')).toBeVisible()
    expect(within(drawer).getByText('Error')).toBeVisible()
  })

  it('opens the correct mobile shoot, preserving address commas, empty MLS IDs and publication pills', async () => {
    const user = userEvent.setup()
    render(<ShootHistoryMlsQueueView />)

    const first = await screen.findByRole('button', { name: /5921 King James Drive/i })
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(first).toHaveTextContent('5921 King James Drive, Unit 4')
    expect(first).toHaveTextContent('Alexandria, VA')
    expect(first).toHaveTextContent('#6002')
    expect(first).toHaveTextContent('—')
    expect(first).toHaveTextContent('Not Published')
    expect(screen.getByRole('button', { name: /7950 Forest Path Way/i })).toHaveTextContent('Published')

    await user.click(first)
    const drawer = await screen.findByRole('dialog', { name: /5921 King James Drive, Unit 4/i })
    for (const value of ['Client', 'Example Client', 'MLS ID', '—', 'Not Published']) {
      expect(within(drawer).getByText(value)).toBeVisible()
    }
    fireEvent.click(within(drawer).getByText(/publish details/i))
    for (const value of ['Photographer', 'Example Photographer', 'Last Published', 'Never']) {
      expect(within(drawer).getByText(value)).toBeVisible()
    }
    expect(within(drawer).queryByRole('button', { name: /retry/i })).not.toBeInTheDocument()
    expect(mocks.post).not.toHaveBeenCalled()
    // jsdom does not finish Vaul's exit animation, which gates Radix focus restoration.
    drawer.style.animationName = 'none'
    await user.keyboard('{Escape}')
    await waitFor(() => expect(first).toHaveFocus())

    await user.click(screen.getByRole('button', { name: /7950 Forest Path Way/i }))
    const second = await screen.findByRole('dialog', { name: /7950 Forest Path Way/i })
    expect(within(second).getByRole('heading', { name: '7950 Forest Path Way' })).toBeVisible()
    fireEvent.click(within(second).getByText(/publish details/i))
    expect(within(second).queryByText('Manifest ID')).not.toBeInTheDocument()
    expect(within(second).queryByText('Response')).not.toBeInTheDocument()
    second.style.animationName = 'none'
    fireEvent.click(within(second).getByRole('button', { name: /close/i }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows stored non-JSON publish details from the mobile drawer without retrying', async () => {
    const user = userEvent.setup()
    render(<ShootHistoryMlsQueueView />)
    await user.click(await screen.findByRole('button', { name: /5545 Peppercorn Drive/i }))
    const drawer = await screen.findByRole('dialog', { name: /5545 Peppercorn Drive/i })
    expect(within(drawer).getByText('VA01234')).toBeInTheDocument()
    expect(within(drawer).getByRole('button', { name: /retry/i })).toBeEnabled()
    fireEvent.click(within(drawer).getByText(/publish details/i))
    expect(await screen.findByText(failed.response, { exact: false })).toBeVisible()
    expect(screen.getByText(failed.manifest_id)).toBeVisible()
    expect(mocks.post).not.toHaveBeenCalled()
  })

  it('retries the selected shoot through the existing publish workflow', async () => {
    const user = userEvent.setup()
    const payload = { photos: [{ fileName: 'fixture.jpg' }] }
    mocks.get.mockImplementation(async (url: string) =>
      url === '/shoots/5933' ? { data: { data: { id: 5933 } } } : queue)
    mocks.buildPayload.mockResolvedValue(payload)
    mocks.post.mockResolvedValue({ data: { success: true } })
    render(<ShootHistoryMlsQueueView />)
    await user.click(await screen.findByRole('button', { name: /5545 Peppercorn Drive/i }))
    const drawer = await screen.findByRole('dialog', { name: /5545 Peppercorn Drive/i })
    fireEvent.click(within(drawer).getByRole('button', { name: /retry/i }))
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith(API_ROUTES.integrations.brightMls.publish(failed.id), payload))
    expect(mocks.post).toHaveBeenCalledTimes(1)
    expect(mocks.get).toHaveBeenLastCalledWith(API_ROUTES.integrations.brightMls.queue)
  })

  it('keeps the full table, status pills and conditional actions on desktop', async () => {
    mocks.mobile = false
    render(<ShootHistoryMlsQueueView />)
    const table = await screen.findByRole('table')
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Shoot ID', 'Address', 'MLS ID', 'Client', 'Photographer', 'Status', 'Last Published', 'Actions',
    ])
    const first = within(table).getByRole('row', { name: /#6002/ })
    expect(within(first).getByText(missingMls.address)).toBeInTheDocument()
    expect(within(first).getByText('Not Published')).toBeInTheDocument()
    expect(within(first).queryByRole('button', { name: /retry/i })).not.toBeInTheDocument()
    expect(within(table).getByRole('button', { name: /retry/i })).toBeInTheDocument()
  })
})
