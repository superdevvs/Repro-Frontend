import { lazy, Suspense, useState, type ReactNode } from 'react';
import { GenerationLimitContext, type LimitRequest } from './useGenerationLimit';

const GenerationLimitDialog = lazy(() => import('./GenerationLimitDialog'));

export function GenerationLimitScope({ children, clientId }: { children: ReactNode; clientId?: string }) {
  const [request, setRequest] = useState<LimitRequest | null>(null);
  return <GenerationLimitContext.Provider value={clientId ? setRequest : null}>
    {children}
    {clientId && request && <Suspense fallback={null}><GenerationLimitDialog request={request} accountId={clientId} onClose={() => setRequest(null)} /></Suspense>}
  </GenerationLimitContext.Provider>;
}
