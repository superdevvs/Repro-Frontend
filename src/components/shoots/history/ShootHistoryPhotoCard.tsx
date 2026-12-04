import { Camera, ChevronDown, MoreHorizontal, StickyNote } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type HTMLAttributes, type MouseEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import type { ShootOverviewOrigin } from '../modal/shootOverviewOrigin'
import './ShootHistoryPhotoCard.css'

type StatusTone = 'delivered' | 'ready' | 'progress' | 'hold' | 'scheduled' | 'neutral'

const interactiveDetails = 'button, a, input, select, textarea, label, summary, [role="button"], [role="link"], [role^="menu"], [contenteditable]:not([contenteditable="false"]), [tabindex]:not([tabindex="-1"])'

interface ShootHistoryPhotoCardProps {
  shootId?: string | number
  imageUrl?: string
  cover: ReactNode
  address: string
  dateLabel?: string | null
  timeLabel?: string | null
  photographerName?: string | null
  statusLabel: string
  statusTone?: StatusTone
  photoCount?: number | null
  payment?: ReactNode
  notes?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  onImageError: () => void
  onOpenShoot?: (photoOrigin: ShootOverviewOrigin) => void
}

export function ShootHistoryPhotoCard({
  shootId,
  imageUrl,
  cover,
  address,
  dateLabel,
  timeLabel,
  photographerName,
  statusLabel,
  statusTone = 'neutral',
  photoCount,
  payment,
  notes,
  actions,
  children,
  className,
  onImageError,
  onOpenShoot,
}: ShootHistoryPhotoCardProps) {
  const id = useId()
  const cardRef = useRef<HTMLElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const disclosureRef = useRef<HTMLButtonElement>(null)
  const menuContentRef = useRef<HTMLDivElement>(null)
  const openedByDisclosure = useRef(false)
  const [hovered, setHovered] = useState(false)
  const [keyboardFocused, setKeyboardFocused] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [loadedImage, setLoadedImage] = useState<{ url: string; ratio: number } | null>(null)
  const open = menuOpen || (!dismissed && (hovered || keyboardFocused || pinned))

  const isInsideCardOrMenu = useCallback((target: EventTarget | null) => (
    target instanceof Node && (cardRef.current?.contains(target) || menuContentRef.current?.contains(target))
  ), [])

  const setDetailsRef = useCallback((element: HTMLDivElement | null) => {
    if (element) element.inert = !open
  }, [open])

  useEffect(() => {
    if (!pinned && !keyboardFocused) return
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (!isInsideCardOrMenu(event.target)) {
        openedByDisclosure.current = false
        setKeyboardFocused(false)
        setPinned(false)
      }
    }
    document.addEventListener('pointerdown', closeOnOutsidePress)
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress)
  }, [isInsideCardOrMenu, keyboardFocused, pinned])

  const handleMenuOpenChange = (nextOpen: boolean) => {
    // Keep the trigger mounted and focusable as Radix restores focus from the portaled menu.
    if (nextOpen) setPinned(true)
    setMenuOpen(nextOpen)
  }

  const toggleDetails = (fromDisclosure = false) => {
    openedByDisclosure.current = !open && fromDisclosure
    setPinned(!open)
    setDismissed(open)
  }

  const handleOpenShoot = () => {
    const trigger = triggerRef.current
    if (!trigger || !onOpenShoot) return

    const { left, top, width, height } = trigger.getBoundingClientRect()
    const image = trigger.querySelector('img')
    onOpenShoot({
      rect: { left, top, width, height },
      imageUrl: image?.complete && image.naturalWidth > 0 ? image.currentSrc || image.src : undefined,
      trigger,
    })
  }

  const handleDetailsClick = (event: MouseEvent<HTMLDivElement>) => {
    const { currentTarget, target } = event
    if (!open || !onOpenShoot || event.defaultPrevented || !(target instanceof Element) || !currentTarget.contains(target)) return

    const control = target.closest(interactiveDetails)
    if (control && currentTarget.contains(control)) return

    const selection = currentTarget.ownerDocument.getSelection()
    if (selection && !selection.isCollapsed && selection.rangeCount && selection.getRangeAt(0).intersectsNode(currentTarget)) return

    handleOpenShoot()
  }

  const handleFocus: HTMLAttributes<HTMLElement>['onFocus'] = (event) => {
    if (event.target !== disclosureRef.current && event.target.matches(':focus-visible')) {
      setKeyboardFocused(true)
      setDismissed(false)
    }
  }

  const schedule = [dateLabel, timeLabel].filter(Boolean).join(' · ')
  const detailsId = `${id}-details`
  const detailsDescription = [
    `${id}-status`,
    payment && `${id}-payment`,
    !open && schedule && `${id}-schedule`,
    !open && photographerName && `${id}-photographer`,
  ].filter(Boolean).join(' ')
  const ratio = loadedImage && loadedImage.url === imageUrl ? loadedImage.ratio : 4 / 3

  return (
    <article
      ref={cardRef}
      data-shoot-history-photo-card
      data-shoot-id={shootId}
      data-open={open}
      className={cn('shoot-history-photo-card', className)}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') setHovered(false)
      }}
      onFocus={handleFocus}
      onBlur={(event) => {
        const nextFocus = event.relatedTarget
        // A tap on plain text can move focus from the chevron to the enclosing tab panel.
        if (nextFocus && !nextFocus.contains(event.currentTarget) && !isInsideCardOrMenu(nextFocus)) {
          openedByDisclosure.current = false
          setKeyboardFocused(false)
          setPinned(false)
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open && !menuOpen && event.target instanceof Node && event.currentTarget.contains(event.target)) {
          event.preventDefault()
          event.stopPropagation()
          const returnFocus = openedByDisclosure.current ? disclosureRef.current : triggerRef.current
          returnFocus?.focus({ preventScroll: true })
          openedByDisclosure.current = false
          setPinned(false)
          setDismissed(true)
        }
      }}
    >
      <div
        className="shoot-history-photo-card__photo"
        style={{ aspectRatio: ratio }}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') {
            setHovered(true)
            setDismissed(false)
          }
        }}
      >
        {!imageUrl && <div className="shoot-history-photo-card__cover" aria-hidden="true">{cover}</div>}
        <button
          ref={triggerRef}
          type="button"
          className="shoot-history-photo-card__photo-trigger"
          aria-label={`${onOpenShoot ? 'Open shoot for' : 'Details for'} ${address}`}
          aria-describedby={detailsDescription}
          aria-expanded={onOpenShoot ? undefined : open}
          aria-controls={onOpenShoot ? undefined : detailsId}
          onClick={onOpenShoot ? handleOpenShoot : () => toggleDetails()}
        >
          {imageUrl && (
            <img
              key={imageUrl}
              src={imageUrl}
              alt=""
              loading="lazy"
              decoding="async"
              onLoad={(event) => {
                const { naturalWidth, naturalHeight } = event.currentTarget
                if (naturalWidth && naturalHeight) {
                  setLoadedImage({ url: imageUrl, ratio: Math.min(8 / 5, Math.max(6 / 5, naturalWidth / naturalHeight)) })
                }
              }}
              onError={onImageError}
            />
          )}
        </button>
        <span className="shoot-history-photo-card__overlay">
          <span className="shoot-history-photo-card__badges">
            <span id={`${id}-status`} className="shoot-history-photo-card__status-group">
              <span className="shoot-history-photo-card__status" data-tone={statusTone}>{statusLabel}</span>
              {photoCount != null && (
                <span className="shoot-history-photo-card__count">
                  <span aria-hidden="true">{photoCount}</span>
                  <span className="sr-only">{photoCount === 1 ? '1 photo' : `${photoCount} photos`}</span>
                </span>
              )}
            </span>
            {onOpenShoot && (
              <Button
                ref={disclosureRef}
                type="button"
                size="icon"
                className="shoot-history-photo-card__disclosure h-7 w-7 rounded-full"
                aria-label={`${open ? 'Hide' : 'Show'} details for ${address}`}
                aria-expanded={open}
                aria-controls={detailsId}
                onClick={() => toggleDetails(true)}
              >
                <ChevronDown aria-hidden="true" className={cn(open && 'rotate-180')} />
              </Button>
            )}
          </span>
          {!open && (
            <span className="shoot-history-photo-card__metadata">
              <span className="shoot-history-photo-card__caption-copy">
                <span className="shoot-history-photo-card__address">{address}</span>
                {schedule && (
                  <span id={`${id}-schedule`} className="shoot-history-photo-card__schedule">{schedule}</span>
                )}
              </span>
              {photographerName && (
                <span id={`${id}-photographer`} className="shoot-history-photo-card__photographer">
                  <span className="sr-only">Photographer </span>
                  <Camera aria-hidden="true" size={12} />{'\u00a0'}{photographerName}
                </span>
              )}
            </span>
          )}
        </span>
      </div>
      {payment && <div id={`${id}-payment`} className="shoot-history-photo-card__payment">{payment}</div>}
      <div id={detailsId} ref={setDetailsRef} aria-hidden={!open} className="shoot-history-photo-card__details">
        <div className={cn('shoot-history-photo-card__details-content', onOpenShoot && 'cursor-pointer')} onClick={handleDetailsClick}>
          {actions && (
            <DropdownMenu modal={false} open={menuOpen} onOpenChange={handleMenuOpenChange}>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon" className="shoot-history-photo-card__actions-trigger h-7 w-7" aria-label="Shoot actions">
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent ref={menuContentRef} align="end">
                {actions}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {children}
        </div>
      </div>
      {notes && (
        <div className="shoot-history-photo-card__notes">
          <span className="shoot-history-photo-card__notes-label"><StickyNote aria-hidden="true" />Editing notes</span>
          {notes}
        </div>
      )}
    </article>
  )
}
