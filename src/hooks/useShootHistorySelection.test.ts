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
  it('opens report rows by ID immediately without prefetching, while a quiet read is pending', async () => {
    const older = delayedShoot(first)
    vi.mocked(apiClient.get).mockClear().mockReturnValueOnce(older.response)
    const { result } = renderHook(() => useShootHistorySelection())
    const latestOrigin = makeOrigin()
    let oldSelection!: Promise<ShootData | null>

    act(() => {
      oldSelection = result.current.loadShootById(first.id)
    })
    act(() => result.current.handleShootSelectById(second.id, latestOrigin))
    expect(result.current.isDetailOpen).toBe(true)
    expect(result.current.detailShootId).toBe(second.id)
    expect(apiClient.get).toHaveBeenCalledExactlyOnceWith('/shoots/1')
    await act(async () => {
      older.complete()
      await oldSelection
    })

    expect(result.current.selectedShoot).toBeNull()
    expect(result.current.detailShootId).toBe(second.id)
    expect(result.current.photoOrigin).toBe(latestOrigin)
    expect(result.current.isDetailOpen).toBe(true)
    expect(result.current.detailLoading).toBe(false)
  })

  it('retains the source during a quiet refresh and never reopens after closing', async () => {
    const fresh = { ...first, status: 'delivered' } satisfies ShootData
    const later = delayedShoot(fresh)
    vi.mocked(apiClient.get).mockResolvedValueOnce(responseFor(fresh)).mockReturnValueOnce(later.response)
    const { result } = renderHook(() => useShootHistorySelection())
    const origin = makeOrigin()
    act(() => result.current.handleShootSelect(first, origin))

    await act(async () => {
      await result.current.loadShootById(first.id)
    })
    expect(result.current.selectedShoot).toBe(fresh)
    expect(result.current.photoOrigin).toBe(origin)

    let pendingRefresh!: Promise<ShootData | null>
    act(() => {
      pendingRefresh = result.current.loadShootById(first.id)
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
