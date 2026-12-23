import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { getImpersonatedUserId } from '@/services/api';
import { CLIENT_BOOKING_PROMPT_KEY } from '../dashboard/utils/clientBookingLogin';
import { ClientVisitContext, type ClientVisit } from './clientVisit';

export function ClientVisitProvider({ children }: { children: ReactNode }) {
  const { user, role, isAuthenticated, isLoading, isImpersonating } = useAuth();
  const accountId = !isLoading && isAuthenticated && role === 'client' && user?.id &&
    !isImpersonating && !getImpersonatedUserId() ? String(user.id) : null;
  const [revision, setRevision] = useState(0);
  const visit = useMemo<ClientVisit | null>(() => accountId
    ? { accountId, revision, presented: false, downloaded: false } : null, [accountId, revision]);

  useLayoutEffect(() => {
    if (!visit) return;
    // A restored signed-in tab does not go through AuthProvider.login.
    try { sessionStorage.setItem(CLIENT_BOOKING_PROMPT_KEY, visit.accountId); }
    catch { /* The phone stack can use the in-memory visit. */ }
  }, [visit]);

  useEffect(() => {
    if (!visit) return;
    const defer = () => { visit.downloaded = true; };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted && !document.querySelector('[role="dialog"],[role="alertdialog"]')) {
        setRevision(value => value + 1);
      }
    };
    window.addEventListener('shoot-media-download-started', defer);
    window.addEventListener('pageshow', restore);
    return () => {
      window.removeEventListener('shoot-media-download-started', defer);
      window.removeEventListener('pageshow', restore);
    };
  }, [visit]);

  return <ClientVisitContext.Provider value={visit}>{children}</ClientVisitContext.Provider>;
}
