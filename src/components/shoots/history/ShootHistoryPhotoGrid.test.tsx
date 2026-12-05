import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UserPreferencesProvider } from '@/contexts/UserPreferencesContext'
import type { ShootData, ShootHistoryRecord } from '@/types/shoots'
import { CompletedAlbumCard } from './CompletedAlbumCard'
import { HoldOnShootCard } from './HoldOnShootCard'
import { ShootHistoryReportGridCard } from './ShootHistoryReportGridCard'

vi.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light' }) }))

afterEach(cleanup)

const exterior = 'https://images.example.test/property-exterior.jpg'
const alternate = 'https://images.example.test/property-interior.jpg'
const editingNotes = 'Keep the exterior colors natural'
const shoot = {
  id: '7153',
  status: 'delivered',
  workflowStatus: 'delivered',
  scheduledDate: '2026-12-01',
  time: '11:30:00',
  location: { address: '61 Laurel Ridge Drive', city: 'Bethesda', state: 'MD', zip: '20817' },
  client: { name: 'Jamie Lee', email: 'client@example.test', phone: '202-555-0100' },
  photographer: { name: 'Riley Stone' },
  services: ['HDR Photos', 'Drone photos'],
  heroImage: exterior,
  previewImages: [alternate],
  payment: { totalQuote: 389, totalPaid: 389, paymentStatus: 'paid' },
  notes: { editingNotes },
} as ShootData

const serviceShoot: ShootData = {
  ...shoot,
  heroImage: undefined,
  previewImages: [],
  files: [],
  services: ['Premium iGuide with Floor plans'],
}
const coverCases = [['photo', shoot], ['iGUIDE cover', serviceShoot]] as const

const historyRecord: ShootHistoryRecord = {
  id: Number(shoot.id),
  status: 'delivered',
  address: { ...shoot.location, street: shoot.location.address, full: `${shoot.location.address}, Bethesda, MD 20817` },
  client: { name: 'Jamie Lee' },
  photographer: { name: 'Riley Stone' },
  services: ['Premium iGuide with Floor plans'],
  financials: { baseQuote: 389, taxPercent: 0, taxAmount: 0, totalQuote: 389, totalPaid: 389 },
  tourPurchased: true,
  notes: {},
}

const photoName = `Open shoot for ${shoot.location.address}`
const showDetails = `Show details for ${shoot.location.address}`
const hideDetails = `Hide details for ${shoot.location.address}`

const getDetails = () => document.getElementById(
  screen.getByRole('button', { name: /^(Show|Hide) details for / }).getAttribute('aria-controls')!,
)!

describe('Shoot History photo grid', () => {
  it('keeps the photo details compact with notes and actions available', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    const onDownload = vi.fn()
    const onViewInvoice = vi.fn()
    render(<UserPreferencesProvider>
      <CompletedAlbumCard
        shoot={shoot} photoGrid viewerRole="admin" isAdmin showPaymentStatus
        onSelect={onSelect} onDownload={onDownload} onViewInvoice={onViewInvoice}
      />
    </UserPreferencesProvider>)
    const photo = screen.getByRole('button', { name: photoName })
    const details = getDetails()

    expect(photo.querySelector('img')).toHaveAttribute('src', exterior)
    expect(screen.getByRole('button', { name: showDetails })).toHaveAttribute('aria-expanded', 'false')
    expect(details).toHaveAttribute('aria-hidden', 'true')
    expect(photo.closest('[data-shoot-history-photo-card]')).toContainElement(details)
    expect(photo.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const notes = screen.getByText(editingNotes)
    expect(notes).toBeVisible()
    expect(details).not.toContainElement(notes)
    const paymentBadge = screen.getByText(/Paid.*\$389\.00/)
    expect(paymentBadge).toBeVisible()
    expect(paymentBadge).toHaveAttribute('data-payment-status', 'paid')
    expect(photo).toHaveAccessibleDescription(/Paid.*\$389\.00.*11:30 AM.*Photographer\s+Riley Stone/)

    await user.hover(photo)
    expect(screen.getByRole('button', { name: hideDetails })).toHaveAttribute('aria-expanded', 'true')
    expect(details).toHaveAttribute('aria-hidden', 'false')
    const location = within(details).getByText((_text, element) =>
      /Bethesda, Maryland 20817.*#7153/.test(element?.textContent ?? ''), { selector: 'p' })
    expect(location).toBeVisible()
    expect(notes).toBeVisible()
    expect(within(details).queryByText('client@example.test')).not.toBeInTheDocument()
    expect(within(details).queryByText('202-555-0100')).not.toBeInTheDocument()
    expect(within(details).getByText('Riley Stone').closest('dd')?.parentElement).toHaveClass('text-right')
    expect(within(details).queryByRole('button', { name: /^(Invoice|Downloads|Open shoot)$/i })).not.toBeInTheDocument()
    await user.unhover(photo)
    expect(screen.getByRole('button', { name: showDetails })).toHaveAttribute('aria-expanded', 'false')

    await user.hover(photo)
    await user.click(within(details).getByRole('button', { name: 'Shoot actions' }))
    const menu = screen.getByRole('menu')
    expect(details).not.toContainElement(menu)
    await user.hover(menu)
    expect(screen.getByRole('button', { name: hideDetails })).toHaveAttribute('aria-expanded', 'true')
    expect(within(menu).queryByRole('menuitem', { name: 'Open shoot' })).not.toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: 'Invoice' })).toBeVisible()
    expect(within(menu).getByRole('menuitem', { name: 'Copy client email' })).toBeVisible()
    expect(within(menu).getByRole('menuitem', { name: 'Copy client phone' })).toBeVisible()
    await user.click(within(menu).getByRole('menuitem', { name: 'Downloads' }))
    expect(onDownload).toHaveBeenCalledWith(shoot, 'full')
    expect(onViewInvoice).not.toHaveBeenCalled()
    expect(onSelect).not.toHaveBeenCalled()

    await user.click(within(details).getByRole('button', { name: 'Copy address' }))
    expect(onSelect).not.toHaveBeenCalled()
    vi.spyOn(photo, 'getBoundingClientRect').mockReturnValue(new DOMRect(24, 68, 284, 213))
    Object.defineProperties(photo.querySelector('img')!, {
      complete: { value: true },
      naturalWidth: { value: 1280 },
    })
    await user.click(photo)
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(shoot, {
      rect: { left: 24, top: 68, width: 284, height: 213 },
      imageUrl: exterior,
      trigger: photo,
    })
  })

  it('expands and collapses an iGUIDE cover on hover', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    const { container } = render(<UserPreferencesProvider>
      <CompletedAlbumCard shoot={serviceShoot} photoGrid onSelect={onSelect} />
    </UserPreferencesProvider>)
    const cover = screen.getByRole('button', { name: photoName })
    const details = getDetails()

    expect(container.querySelector('[data-delivery-spotlight]')).toHaveAttribute('aria-label', 'iGUIDE + Floor plan')
    expect(details).toHaveAttribute('aria-hidden', 'true')
    await user.hover(cover)
    expect(details).toHaveAttribute('aria-hidden', 'false')
    expect(within(details).getByText('Premium iGuide with Floor plans')).toBeVisible()
    expect(onSelect).not.toHaveBeenCalled()
    await user.unhover(cover)
    expect(details).toHaveAttribute('aria-hidden', 'true')
  })

  it.each(coverCases)('opens the shoot from a touch on the %s or the disclosed body', async (_cover, data) => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<UserPreferencesProvider>
      <div role="tabpanel" tabIndex={0}>
        <CompletedAlbumCard shoot={data} photoGrid onSelect={onSelect} />
      </div>
    </UserPreferencesProvider>)
    const photo = screen.getByRole('button', { name: photoName })
    const details = getDetails()

    await user.pointer({ keys: '[TouchA]', target: photo })
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(data, expect.objectContaining({ trigger: photo }))

    await user.pointer({ keys: '[TouchA]', target: screen.getByRole('button', { name: showDetails }) })
    expect(screen.getByRole('button', { name: hideDetails })).toHaveAttribute('aria-expanded', 'true')
    expect(onSelect).toHaveBeenCalledTimes(1)
    await user.pointer({ keys: '[TouchA]', target: within(details).getByText('Riley Stone') })
    expect(onSelect).toHaveBeenCalledTimes(2)
    expect(onSelect).toHaveBeenLastCalledWith(data, expect.objectContaining({ trigger: photo }))

    await user.pointer({ keys: '[TouchA]', target: document.body })
    expect(screen.getByRole('button', { name: showDetails })).toHaveAttribute('aria-expanded', 'false')
  })

  it.each(coverCases)('supports separate keyboard actions for opening, disclosure and the shoot action menu on a %s', async (_cover, data) => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<UserPreferencesProvider>
      <CompletedAlbumCard shoot={data} photoGrid onSelect={onSelect} onDownload={vi.fn()} />
    </UserPreferencesProvider>)
    const photo = screen.getByRole('button', { name: photoName })
    await user.tab()
    expect(photo).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(data, expect.objectContaining({ trigger: photo }))

    await user.tab()
    expect(screen.getByRole('button', { name: hideDetails })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: showDetails })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: hideDetails })).toHaveAttribute('aria-expanded', 'true')
    expect(onSelect).toHaveBeenCalledTimes(1)

    const actions = screen.getByRole('button', { name: 'Shoot actions' })
    act(() => actions.focus())
    await user.keyboard('{Enter}')
    expect(screen.getByRole('menuitem', { name: 'Downloads' })).toBeVisible()
    expect(screen.queryByRole('menuitem', { name: 'Open shoot' })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(actions).toHaveFocus()
    expect(screen.getByRole('button', { name: hideDetails })).toHaveAttribute('aria-expanded', 'true')

    await user.keyboard('{Escape}')
    const disclosure = screen.getByRole('button', { name: showDetails })
    expect(disclosure).toHaveAttribute('aria-expanded', 'false')
    expect(disclosure).toHaveFocus()
  })

  it('does not expose editing notes or payment when their existing role gates disallow them', async () => {
    const user = userEvent.setup()
    render(<UserPreferencesProvider>
      <CompletedAlbumCard shoot={shoot} photoGrid viewerRole="photographer" onSelect={vi.fn()} onDownload={vi.fn()} onDelete={vi.fn()} />
    </UserPreferencesProvider>)
    const photo = screen.getByRole('button', { name: photoName })
    await user.hover(photo)

    expect(screen.getByRole('button', { name: hideDetails })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.queryByText(editingNotes)).not.toBeInTheDocument()
    expect(screen.queryByText(/Paid.*\$389\.00/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Shoot actions' })).not.toBeInTheDocument()
  })

  it('tries the alternate photo before showing an expandable service cover', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    const { container } = render(<UserPreferencesProvider>
      <CompletedAlbumCard shoot={shoot} photoGrid onSelect={onSelect} />
    </UserPreferencesProvider>)
    const photoImage = () => screen.getByRole('button', { name: photoName }).querySelector('img')!

    expect(photoImage()).toHaveAttribute('src', exterior)
    fireEvent.error(photoImage())
    expect(photoImage()).toHaveAttribute('src', alternate)
    fireEvent.error(photoImage())

    const cover = screen.getByRole('button', { name: photoName })
    expect(container.querySelector('[data-delivery-spotlight]')).toBeInTheDocument()
    await user.hover(cover)
    expect(getDetails()).toHaveAttribute('aria-hidden', 'false')
    await user.click(cover)
    expect(onSelect).toHaveBeenCalledWith(shoot, expect.objectContaining({ trigger: cover, imageUrl: undefined }))
  })

  it('expands an on-hold card without a photo', async () => {
    const user = userEvent.setup()
    render(<UserPreferencesProvider>
      <HoldOnShootCard shoot={{ ...serviceShoot, status: 'on_hold', workflowStatus: 'on_hold' }} photoGrid onSelect={vi.fn()} />
    </UserPreferencesProvider>)
    const cover = screen.getByRole('button', { name: photoName })
    const details = getDetails()
    expect(details).toHaveAttribute('aria-hidden', 'true')
    await user.hover(cover)
    expect(details).toHaveAttribute('aria-hidden', 'false')
  })

  it('expands a delivered All Shoots card without a photo', async () => {
    const user = userEvent.setup()
    render(<ShootHistoryReportGridCard record={historyRecord} photoGrid showClientDetails showQuote={false} showEditingNotes={false} onSelect={vi.fn()} formatDate={() => 'Dec 1'} />)
    const cover = screen.getByRole('button', { name: photoName })
    const details = getDetails()
    expect(details).toHaveAttribute('aria-hidden', 'true')
    await user.hover(cover)
    expect(details).toHaveAttribute('aria-hidden', 'false')
  })

  it('keeps scheduled All Shoots cards in their standard layout in Photos view', () => {
    render(<ShootHistoryReportGridCard record={{ ...historyRecord, status: 'scheduled' }} photoGrid showClientDetails showQuote={false} showEditingNotes={false} onSelect={vi.fn()} formatDate={() => 'Dec 1'} />)
    expect(screen.getByText(historyRecord.address.full)).toBeVisible()
    expect(screen.queryByRole('button', { name: photoName })).not.toBeInTheDocument()
  })
})
