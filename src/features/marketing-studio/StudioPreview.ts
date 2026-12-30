import { useAuth } from '@/components/auth/AuthProvider';
import { studioClientScope } from '@/lib/studioBillingAccess';

// Share the existing client preview boundary. A preview never grants editor access.
export function useStudioPreview(): boolean {
  const auth = useAuth();
  return Boolean(auth.isImpersonating && studioClientScope(auth));
}
