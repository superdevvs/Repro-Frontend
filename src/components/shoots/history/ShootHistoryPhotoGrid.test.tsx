import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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
  client: { name: 'Jamie Lee' },
  photographer: { name: 'Riley Stone' },
  services: ['HDR Photos', 'Drone photos'],
  heroImage: exterior,
  previewImages: [alternate],
  payment: { totalQuote: 389, totalPaid: 389, paymentStatus: 'paid' },
  notes: { editingNotes },
} as ShootData

const photoName = `Details for ${shoot.location.address}`

describe('Shoot History photo grid', () => {
  it('reveals real shoot details below the photo without losing the notes or actions', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    const onDownload = vi.fn()
    render(<UserPreferencesProvider>
      <CompletedAlbumCard
        shoot={shoot} photoGrid viewerRole="admin" isAdmin showPaymentStatus
        onSelect={onSelect} onDownload={onDownload} onViewInvoice={vi.fn()}
      />
    </UserPreferencesProvider>)
    const photo = screen.getByRole('button', { name: photoName })
    const details = document.getElementById(photo.getAttribute('aria-controls')!)!

    expect(photo.querySelector('img')).toHaveAttribute('src', exterior)
    expect(photo).toHaveAttribute('aria-expanded', 'false')
    expect(details).toHaveAttribute('aria-hidden', 'true')
    expect(photo.parentElement).toBe(details.parentElement)
    expect(photo.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const notes = screen.getByText(editingNotes)
    expect(notes).toBeVisible()
    expect(details).not.toContainElement(notes)
    expect(screen.getByText(/Paid.*\$389\.00/)).toBeVisible()
    expect(photo).toHaveAccessibleDescription(/Paid.*\$389\.00/)

    await user.hover(photo)
    expect(photo).toHaveAttribute('aria-expanded', 'true')
    expect(details).toHaveAttribute('aria-hidden', 'false')
    const location = within(details).getByText((_text, element) =>
      /Bethesda, Maryland 20817.*#7153/.test(element?.textContent ?? ''), { selector: 'p' })
    expect(location).toBeVisible()
    expect(notes).toBeVisible()
    await user.unhover(photo)
    expect(photo).toHaveAttribute('aria-expanded', 'false')

    await user.tab()
    expect(photo).toHaveFocus()
    expect(photo).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Escape}')
    expect(photo).toHaveAttribute('aria-expanded', 'false')

    await user.click(photo)
    expect(onSelect).toHaveBeenCalledWith(shoot)
    await user.click(within(details).getByRole('button', { name: 'Downloads' }))
    expect(onDownload).toHaveBeenCalledWith(shoot, 'full')
    expect(onSelect).toHaveBeenCalledTimes(1)
  })

  it('does not expose editing notes or payment when their existing role gates disallow them', async () => {
    const user = userEvent.setup()
    render(<UserPreferencesProvider>
      <CompletedAlbumCard shoot={shoot} photoGrid viewerRole="photographer" onSelect={vi.fn()} />
    </UserPreferencesProvider>)
    const photo = screen.getByRole('button', { name: photoName })
    await user.hover(photo)

    expect(photo).toHaveAttribute('aria-expanded', 'true')
    expect(screen.queryByText(editingNotes)).not.toBeInTheDocument()
    expect(screen.queryByText(/Paid.*\$389\.00/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Invoice' })).not.toBeInTheDocument()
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
