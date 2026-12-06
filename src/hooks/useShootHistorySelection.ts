import { useCallback, useEffect, useRef, useState } from 'react'
import type { ShootOverviewOrigin } from '@/components/shoots/modal/shootOverviewOrigin'
import { mapShootApiToShootData } from '@/components/shoots/history/shootHistoryTransforms'
import { apiClient } from '@/services/api'
import type { ShootData } from '@/types/shoots'

export type ShootHistoryToast = (args: { title: string; description?: string; variant?: 'default' | 'destructive' }) => void

export function useShootHistorySelection() {
  const [detailLoading, setDetailLoading] = useState(false)
  const [selectedShoot, setSelectedShoot] = useState<ShootData | null>(null)
  const [detailShootId, setDetailShootId] = useState<string | number | null>(null)
  const [photoOrigin, setPhotoOrigin] = useState<ShootOverviewOrigin>()
  const [isDetailOpen, setIsDetailOpen] = useState(false)
  const [openDownloadDialog, setOpenDownloadDialog] = useState(false)
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false)
  const selectionGeneration = useRef(0)
  const pendingLoads = useRef(0)

  const invalidateSelection = useCallback(() => {
    selectionGeneration.current += 1
  }, [])

  useEffect(() => invalidateSelection, [invalidateSelection])

  const handleDetailDialogToggle = useCallback((open: boolean) => {
    setIsDetailOpen(open)
    if (open) return
    invalidateSelection()
    setDetailShootId(null)
    setPhotoOrigin(undefined)
    setOpenDownloadDialog(false)
    if (!isUploadDialogOpen) setSelectedShoot(null)
  }, [invalidateSelection, isUploadDialogOpen])

  const handleUploadDialogToggle = useCallback((open: boolean) => {
    setIsUploadDialogOpen(open)
    if (!open && !isDetailOpen) setSelectedShoot(null)
  }, [isDetailOpen])

  const openShoot = useCallback((id: string | number, shoot: ShootData | null, origin?: ShootOverviewOrigin, downloads = false) => {
    invalidateSelection()
    setSelectedShoot(shoot)
    setDetailShootId(id)
    setPhotoOrigin(origin)
    setOpenDownloadDialog(downloads)
    setIsDetailOpen(true)
  }, [invalidateSelection])

  const handleShootSelect = useCallback((shoot: ShootData, origin?: ShootOverviewOrigin) => {
    openShoot(shoot.id, shoot, origin)
  }, [openShoot])

  const handleShootSelectById = useCallback((id: string | number, origin?: ShootOverviewOrigin) => {
    openShoot(id, null, origin)
  }, [openShoot])

  const openShootDownloads = useCallback((shoot: ShootData) => {
    openShoot(shoot.id, shoot, undefined, true)
  }, [openShoot])

  const handleUploadMedia = useCallback((shoot: ShootData) => {
    invalidateSelection()
    setSelectedShoot(shoot)
    setPhotoOrigin(undefined)
    setIsUploadDialogOpen(true)
  }, [invalidateSelection])

  const loadShootById = useCallback(async (shootId: string | number) => {
    const generation = selectionGeneration.current
    pendingLoads.current += 1
    setDetailLoading(true)
    try {
      const response = await apiClient.get(`/shoots/${shootId}`)
      const payload = response.data?.data ?? response.data
      if (!payload) return null

      const mapped = mapShootApiToShootData(payload as Record<string, unknown>)
      if (generation === selectionGeneration.current) {
        // Quiet workflow reads update their own cached record only.
        setSelectedShoot(current => current && String(current.id) === String(mapped.id) ? mapped : current)
      }
      return mapped
    } catch {
      return null
    } finally {
      pendingLoads.current -= 1
      if (pendingLoads.current === 0) setDetailLoading(false)
    }
  }, [])

  return {
    detailLoading, setDetailLoading, selectedShoot, setSelectedShoot, detailShootId, photoOrigin, isDetailOpen, setIsDetailOpen,
    openDownloadDialog, isUploadDialogOpen, setIsUploadDialogOpen, handleDetailDialogToggle, handleUploadDialogToggle,
    handleShootSelect, handleShootSelectById, handleUploadMedia, loadShootById, openShootDownloads,
  }
}
