import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ShootOverviewOrigin } from '@/components/shoots/modal/shootOverviewOrigin'
import { apiClient } from '@/services/api'
import type { ShootData } from '@/types/shoots'
import { useShootHistorySelection } from './useShootHistorySelection'

vi.mock('@/services/api', () => ({ apiClient: { get: vi.fn() } }))
vi.mock('@/components/shoots/history/shootHistoryTransforms', () => ({
  mapShootApiToShootData: (data: ShootData) => data,
}))

const first = { id: '1' } as ShootData
const second = { id: '2' } as ShootData
const makeOrigin = (): ShootOverviewOrigin => ({
  rect: { left: 16, top: 60, width: 240, height: 180 },
  trigger: document.createElement('button'),
})

type ShootResponse = Awaited<ReturnType<typeof apiClient.get>>
const responseFor = (shoot: ShootData) => ({ data: shoot }) as ShootResponse

function delayedShoot(shoot: ShootData) {
  let complete!: () => void
  const response = new Promise<ShootResponse>((resolve) => {
    complete = () => resolve(responseFor(shoot))
  })
  return { response, complete }
}

describe('Shoot History overview selection', () => {
  it('keeps the latest report selection and its photo when an older request finishes later', async () => {
    const older = delayedShoot(first)
    vi.mocked(apiClient.get).mockReturnValueOnce(older.response).mockResolvedValueOnce(responseFor(second))
    const toast = vi.fn()
    const { result } = renderHook(() => useShootHistorySelection(toast))
    const latestOrigin = makeOrigin()
    let oldSelection!: Promise<ShootData | null>

    act(() => {
      oldSelection = result.current.loadShootById(first.id, { openDetail: true, photoOrigin: makeOrigin() })
    })
    await act(async () => {
      await result.current.loadShootById(second.id, { openDetail: true, photoOrigin: latestOrigin })
    })
    expect(vi.mocked(apiClient.get).mock.calls[0][1]?.signal?.aborted).toBe(true)
    await act(async () => {
      older.complete()
      await oldSelection
    })

    expect(result.current.selectedShoot).toBe(second)
    expect(result.current.photoOrigin).toBe(latestOrigin)
    expect(result.current.isDetailOpen).toBe(true)
    expect(result.current.detailLoading).toBe(false)
  })

  it('retains the source during a quiet refresh and never reopens after closing', async () => {
    const fresh = { ...first, status: 'delivered' } satisfies ShootData
    const later = delayedShoot(fresh)
    vi.mocked(apiClient.get).mockResolvedValueOnce(responseFor(fresh)).mockReturnValueOnce(later.response)
    const toast = vi.fn()
    const { result } = renderHook(() => useShootHistorySelection(toast))
    const origin = makeOrigin()
    act(() => result.current.handleShootSelect(first, origin))

    await act(async () => {
      await result.current.loadShootById(first.id, { openDetail: true, quiet: true })
    })
    expect(result.current.selectedShoot).toBe(fresh)
    expect(result.current.photoOrigin).toBe(origin)

    let pendingRefresh!: Promise<ShootData | null>
    act(() => {
      pendingRefresh = result.current.loadShootById(first.id, { openDetail: true, quiet: true })
      result.current.handleDetailDialogToggle(false)
    })
    await act(async () => {
      later.complete()
      await pendingRefresh
    })

    expect(result.current.selectedShoot).toBeNull()
    expect(result.current.photoOrigin).toBeUndefined()
    expect(result.current.isDetailOpen).toBe(false)
  })
})
