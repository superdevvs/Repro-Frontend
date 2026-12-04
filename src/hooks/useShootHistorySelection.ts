import { useCallback, useEffect, useRef, useState } from 'react'
import type { ShootOverviewOrigin } from '@/components/shoots/modal/shootOverviewOrigin'
import { mapShootApiToShootData } from '@/components/shoots/history/shootHistoryTransforms'
import { apiClient } from '@/services/api'
import type { ShootData } from '@/types/shoots'

export type ShootHistoryToast = (args: { title: string; description?: string; variant?: 'default' | 'destructive' }) => void

type LoadShootOptions = {
  openDetail?: boolean
  quiet?: boolean
  photoOrigin?: ShootOverviewOrigin
}

export function useShootHistorySelection(toast: ShootHistoryToast) {
  const [detailLoading, setDetailLoading] = useState(false)
  const [selectedShoot, setSelectedShoot] = useState<ShootData | null>(null)
  const [photoOrigin, setPhotoOrigin] = useState<ShootOverviewOrigin>()
  const [isDetailOpen, setIsDetailOpen] = useState(false)
  const [openDownloadDialog, setOpenDownloadDialog] = useState(false)
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false)
  const activeSelectionRequest = useRef<AbortController | null>(null)
  const selectionGeneration = useRef(0)
  const pendingLoads = useRef(0)

  const invalidateSelection = useCallback(() => {
    selectionGeneration.current += 1
    activeSelectionRequest.current?.abort()
    activeSelectionRequest.current = null
  }, [])

  useEffect(() => invalidateSelection, [invalidateSelection])

  const handleDetailDialogToggle = useCallback((open: boolean) => {
    setIsDetailOpen(open)
    if (open) return
    invalidateSelection()
    setPhotoOrigin(undefined)
    setOpenDownloadDialog(false)
    if (!isUploadDialogOpen) setSelectedShoot(null)
  }, [invalidateSelection, isUploadDialogOpen])

  const handleUploadDialogToggle = useCallback((open: boolean) => {
    setIsUploadDialogOpen(open)
    if (!open && !isDetailOpen) setSelectedShoot(null)
  }, [isDetailOpen])

  const openShoot = useCallback((shoot: ShootData, origin?: ShootOverviewOrigin, downloads = false) => {
    invalidateSelection()
    setSelectedShoot(shoot)
    setPhotoOrigin(origin)
    setOpenDownloadDialog(downloads)
    setIsDetailOpen(true)
  }, [invalidateSelection])

  const handleShootSelect = useCallback((shoot: ShootData, origin?: ShootOverviewOrigin) => {
    openShoot(shoot, origin)
  }, [openShoot])

  const openShootDownloads = useCallback((shoot: ShootData) => {
    openShoot(shoot, undefined, true)
  }, [openShoot])

  const handleUploadMedia = useCallback((shoot: ShootData) => {
    invalidateSelection()
    setSelectedShoot(shoot)
    setPhotoOrigin(undefined)
    setIsUploadDialogOpen(true)
  }, [invalidateSelection])

  const loadShootById = useCallback(async (shootId: string | number, options: LoadShootOptions = {}) => {
    const request = options.openDetail && !options.quiet ? new AbortController() : null
    if (request) {
      invalidateSelection()
      activeSelectionRequest.current = request
    }

    const generation = selectionGeneration.current
    pendingLoads.current += 1
    setDetailLoading(true)
    try {
      const url = `/shoots/${shootId}`
      const response = request ? await apiClient.get(url, { signal: request.signal }) : await apiClient.get(url)
      const payload = response.data?.data ?? response.data
      if (!payload) throw new Error('Shoot not found')

      const mapped = mapShootApiToShootData(payload as Record<string, unknown>)
      if (generation !== selectionGeneration.current) return mapped

      if (request) {
        activeSelectionRequest.current = null
        openShoot(mapped, options.photoOrigin)
      } else if (options.quiet) {
        // Workflow refreshes can update their own selection but must not reopen or replace another shoot.
        setSelectedShoot((current) => current && String(current.id) === String(mapped.id) ? mapped : current)
      } else {
        setSelectedShoot(mapped)
      }
      return mapped
    } catch {
      if (!options.quiet && generation === selectionGeneration.current) {
        toast({ title: 'Unable to load shoot', description: 'Please try again.', variant: 'destructive' })
      }
      return null
    } finally {
      if (activeSelectionRequest.current === request) activeSelectionRequest.current = null
      pendingLoads.current -= 1
      if (pendingLoads.current === 0) setDetailLoading(false)
    }
  }, [invalidateSelection, openShoot, toast])

  return {
    detailLoading, setDetailLoading, selectedShoot, setSelectedShoot, photoOrigin, isDetailOpen, setIsDetailOpen,
    openDownloadDialog, isUploadDialogOpen, setIsUploadDialogOpen, handleDetailDialogToggle, handleUploadDialogToggle,
    handleShootSelect, handleUploadMedia, loadShootById, openShootDownloads,
  }
}
