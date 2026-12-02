import { EmptyState } from '@/components/ui/empty-state';
import { InlineSpinner } from '@/components/ui/inline-spinner';
import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { isAxiosError } from 'axios'
import { useIsMobile } from '@/hooks/use-mobile'
import { Eye, List, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ShootHistoryMlsQueueList } from './ShootHistoryMlsQueueList'
import { MlsPublishResponse, MlsPublishStatus, type MlsQueueRecord } from './MlsQueueRecord'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Card, CardContent } from '@/components/ui/card'
import { HorizontalLoader } from '@/components/ui/horizontal-loader'
import { useToast } from '@/hooks/use-toast'
import { BrightMlsImportDialog } from '@/components/integrations/BrightMlsImportDialog'
import { apiClient } from '@/services/api'
import API_ROUTES from '@/lib/api'
import type { ShootData } from '@/types/shoots'
import {
  buildBrightMlsPublishPayloadWithFallback,
} from '@/utils/brightMls'

export function ShootHistoryMlsQueueView({ toolbarHost }: { toolbarHost?: HTMLElement | null }) {
  const isMobile = useIsMobile()
  const [compact, setCompact] = useState(false)
  const { toast } = useToast()
  const [queueItems, setQueueItems] = useState<MlsQueueRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedItem, setSelectedItem] = useState<MlsQueueRecord | null>(null)
  const [manifestDialogOpen, setManifestDialogOpen] = useState(false)
  const [retryingId, setRetryingId] = useState<number | null>(null)
  const [brightMlsRedirectUrl, setBrightMlsRedirectUrl] = useState<string | null>(null)

  const loadQueue = useCallback(async () => {
    setLoading(true)
    try {
      const response = await apiClient.get(API_ROUTES.integrations.brightMls.queue)
      if (response.data.success && Array.isArray(response.data.data)) {
        setQueueItems(response.data.data)
      } else {
        setQueueItems([])
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: (isAxiosError(error) && error.response?.data?.message) || 'Failed to load MLS queue.',
        variant: 'destructive',
      })
      setQueueItems([])
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void loadQueue()
  }, [loadQueue])

  const handleRetry = async (shootId: number) => {
    setRetryingId(shootId)
    try {
      const shootResponse = await apiClient.get(`/shoots/${shootId}`)
      const shoot = shootResponse.data.data

      const token = localStorage.getItem('authToken') || localStorage.getItem('token')
      const payload = await buildBrightMlsPublishPayloadWithFallback(
        shoot as unknown as Partial<ShootData> & Record<string, unknown>,
        token,
      )
      if (payload.photos.length === 0) {
        throw new Error('No images found to send. Please ensure the shoot has completed images.')
      }

      const publishResponse = await apiClient.post(
        API_ROUTES.integrations.brightMls.publish(shootId),
        payload
      )

      if (publishResponse.data.success) {
        const redirectUrl = publishResponse.data.data?.redirect_url || publishResponse.data.redirect_url
        setBrightMlsRedirectUrl(redirectUrl || null)
        toast({
          title: 'Republished',
          description: 'Bright MLS opened in the internal popup. Complete the import there.',
        })
        loadQueue()
      } else {
        throw new Error(publishResponse.data.message || 'Failed to republish.')
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: (isAxiosError(error) && error.response?.data?.message) || (error instanceof Error && error.message) || 'Failed to republish.',
        variant: 'destructive',
      })
    } finally {
      setRetryingId(null)
    }
  }

  const mobileTools = (
    <div className="flex shrink-0 items-center justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label="List options">
            <List className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>List options</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={compact ? 'compact' : 'standard'} onValueChange={value => setCompact(value === 'compact')}>
            <DropdownMenuRadioItem value="standard">Standard list</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="compact">Compact list</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button type="button" variant="ghost" size="icon" aria-label="Refresh MLS queue" onClick={loadQueue} disabled={loading}>
        {loading ? <InlineSpinner aria-hidden="true" className="size-4" /> : <RefreshCw className="size-4" />}
      </Button>
    </div>
  )

  return (
    <div className="space-y-4">
      {isMobile && (toolbarHost ? createPortal(mobileTools, toolbarHost) : mobileTools)}
      <Card className={isMobile ? 'rounded-none border-0 bg-transparent shadow-none' : undefined}>
        <CardContent className="p-0">
          {loading ? (
            <HorizontalLoader message="Loading shoots..." className="px-4" />
          ) : queueItems.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">

              <EmptyState icon="requests" title={<>No shoots with MLS IDs found.</>} size="compact" />
            </div>
          ) : isMobile ? (
            <ShootHistoryMlsQueueList items={queueItems} compact={compact} retryingId={retryingId} onRetry={handleRetry} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b">
                    <th className="p-3 text-left text-sm font-medium">Shoot ID</th>
                    <th className="p-3 text-left text-sm font-medium">Address</th>
                    <th className="p-3 text-left text-sm font-medium">MLS ID</th>
                    <th className="p-3 text-left text-sm font-medium">Client</th>
                    <th className="p-3 text-left text-sm font-medium">Photographer</th>
                    <th className="p-3 text-left text-sm font-medium">Status</th>
                    <th className="p-3 text-left text-sm font-medium">Last Published</th>
                    <th className="p-3 text-left text-sm font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {queueItems.map((item) => (
                    <tr key={item.id} className="border-b hover:bg-muted/50">
                      <td className="p-3 font-medium">#{item.id}</td>
                      <td className="p-3">{item.address}</td>
                      <td className="p-3">{item.mls_id || '—'}</td>
                      <td className="p-3">{item.client}</td>
                      <td className="p-3">{item.photographer}</td>
                      <td className="p-3"><MlsPublishStatus status={item.status} /></td>
                      <td className="p-3 text-sm text-muted-foreground">
                        {item.last_published ? new Date(item.last_published).toLocaleString() : 'Never'}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          {Boolean(item.response) && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Publish details for shoot #${item.id}`}
                                onClick={() => {
                                  setSelectedItem(item)
                                  setManifestDialogOpen(true)
                                }}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                          {item.status === 'error' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleRetry(item.id)}
                              disabled={retryingId === item.id}
                            >
                              {retryingId === item.id ? 'Retrying...' : 'Retry'}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {!isMobile && (
        <div className="flex justify-end">
          <Button variant="outline" onClick={loadQueue} disabled={loading}>
            {loading ? <InlineSpinner aria-hidden="true" className="mr-2 h-4 w-4" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Refresh
          </Button>
        </div>
      )}

      {manifestDialogOpen && selectedItem && (
        <Dialog open={manifestDialogOpen} onOpenChange={setManifestDialogOpen}>
          <DialogContent className="max-w-3xl">
            <DialogHeader>
              <DialogTitle>Publish Details</DialogTitle>
              <DialogDescription>
                View manifest response and error details
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-[500px] overflow-auto">
              <MlsPublishResponse item={selectedItem} />
            </div>
          </DialogContent>
        </Dialog>
      )}

      <BrightMlsImportDialog
        redirectUrl={brightMlsRedirectUrl}
        onRedirectUrlChange={setBrightMlsRedirectUrl}
      />
    </div>
  )
}
