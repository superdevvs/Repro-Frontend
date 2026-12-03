import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UserPreferencesProvider } from '@/contexts/UserPreferencesContext'
import type { ShootData } from '@/types/shoots'
import { CompletedAlbumCard } from './CompletedAlbumCard'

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
    expect(screen.getByText(/Paid.*\$389\.00/)).toBeVisible()
    expect(photo).toHaveAccessibleDescription(/Paid.*\$389\.00/)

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
    await user.click(photo)
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(shoot)
  })

  it('opens the shoot from a touch on the photo or the disclosed body', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<UserPreferencesProvider>
      <div role="tabpanel" tabIndex={0}>
        <CompletedAlbumCard shoot={shoot} photoGrid onSelect={onSelect} />
      </div>
    </UserPreferencesProvider>)
    const photo = screen.getByRole('button', { name: photoName })
    const details = getDetails()

    await user.pointer({ keys: '[TouchA]', target: photo })
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(shoot)

    await user.pointer({ keys: '[TouchA]', target: screen.getByRole('button', { name: showDetails }) })
    expect(screen.getByRole('button', { name: hideDetails })).toHaveAttribute('aria-expanded', 'true')
    expect(onSelect).toHaveBeenCalledTimes(1)
    await user.pointer({ keys: '[TouchA]', target: within(details).getByText('Riley Stone') })
    expect(onSelect).toHaveBeenCalledTimes(2)
    expect(onSelect).toHaveBeenLastCalledWith(shoot)

    await user.pointer({ keys: '[TouchA]', target: document.body })
    expect(screen.getByRole('button', { name: showDetails })).toHaveAttribute('aria-expanded', 'false')
  })

  it('supports separate keyboard actions for opening, disclosure and the shoot action menu', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<UserPreferencesProvider>
      <CompletedAlbumCard shoot={shoot} photoGrid onSelect={onSelect} onDownload={vi.fn()} />
    </UserPreferencesProvider>)
    const photo = screen.getByRole('button', { name: photoName })
    await user.tab()
    expect(photo).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(shoot)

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

  it('tries the alternate photo before returning to the existing service cover', () => {
    const onSelect = vi.fn()
    const { container } = render(<UserPreferencesProvider>
      <CompletedAlbumCard shoot={shoot} photoGrid onSelect={onSelect} />
    </UserPreferencesProvider>)
    const photoImage = () => screen.getByRole('button', { name: photoName }).querySelector('img')!

    expect(photoImage()).toHaveAttribute('src', exterior)
    fireEvent.error(photoImage())
    expect(photoImage()).toHaveAttribute('src', alternate)
    fireEvent.error(photoImage())

    expect(screen.queryByRole('button', { name: photoName })).not.toBeInTheDocument()
    expect(container.querySelector('[data-delivery-spotlight]')).toBeInTheDocument()
    fireEvent.click(container.querySelector('[data-shoot-id="7153"]')!)
    expect(onSelect).toHaveBeenCalledWith(shoot)
  })
})
