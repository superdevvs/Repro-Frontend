import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import { badgeVariants } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export interface MlsQueueRecord {
  id: number
  address: string
  mls_id: string | null
  client: string | null
  photographer: string | null
  status: string | null
  last_published: string | null
  manifest_id: string | null
  response: unknown
}

export function MlsPublishStatus({ status }: { status: MlsQueueRecord['status'] }) {
  switch (status) {
    case 'published':
      return <span className={cn(badgeVariants(), 'gap-1 bg-emerald-700 text-white')}><CheckCircle2 className="size-3" />Published</span>
    case 'pending':
      return <span className={cn(badgeVariants({ variant: 'secondary' }), 'gap-1')}><Clock className="size-3" />Pending</span>
    case 'error':
      return <span className={cn(badgeVariants({ variant: 'destructive' }), 'gap-1')}><XCircle className="size-3" />Error</span>
    default:
      return <span className={cn(badgeVariants({ variant: 'outline' }), 'max-w-full break-words')}>{status || 'Not Published'}</span>
  }
}

function formatResponse(response: unknown) {
  if (typeof response !== 'string') return JSON.stringify(response, null, 2)
  try {
    return JSON.stringify(JSON.parse(response), null, 2)
  } catch {
    return response
  }
}

export function MlsPublishResponse({ item }: { item: MlsQueueRecord }) {
  return (
    <div className="min-w-0 space-y-4">
      {item.manifest_id && (
        <div>
          <p className="text-sm font-medium">Manifest ID</p>
          <p className="break-words text-sm text-muted-foreground">{item.manifest_id}</p>
        </div>
      )}
      {item.response != null && (
        <div>
          <p className="text-sm font-medium">Response</p>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-xs">{formatResponse(item.response)}</pre>
        </div>
      )}
    </div>
  )
}
