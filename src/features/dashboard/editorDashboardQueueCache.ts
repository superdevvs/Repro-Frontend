import type { QueryClient } from '@tanstack/react-query';
import { registerShootListRefresh } from '@/realtime/realtimeRefreshBus';

export const EDITOR_DASHBOARD_QUEUE_QUERY_KEY = ['editor-dashboard-queue'] as const;

export function editorDashboardAccessScope(
  editorId: number | string | null | undefined,
  role: string,
  isImpersonating: boolean,
  originalUserId?: number | string,
) {
  return `${editorId ?? ''}:${role}:${isImpersonating}:${originalUserId ?? ''}`;
}

export function registerEditorDashboardQueueRefresh(client: QueryClient) {
  return registerShootListRefresh(async () => {
    const queue = { queryKey: EDITOR_DASHBOARD_QUEUE_QUERY_KEY };
    // Cancel an in-flight first load so its earlier snapshot cannot consume the refresh.
    await client.cancelQueries(queue);
    await client.invalidateQueries(queue);
  });
}
