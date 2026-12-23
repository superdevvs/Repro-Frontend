import { useContext, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/components/auth/AuthProvider';
import { requiresFirstUseAgreement } from '@/components/auth/firstUseAgreement';
import { useShoots } from '@/context/shootsContextState';
import { useDashboardDerivedData } from '@/hooks/useDashboardDerivedData';
import { useIsMobile } from '@/hooks/use-mobile';
import { usePermission } from '@/hooks/usePermission';
import { listingStudioClient } from '@/services/listingStudioClientService';
import { ClientBookingPrompt } from '../dashboard/components/ClientBookingPrompt';
import { hasPendingVisit } from '../dashboard/hooks/useClientShootTabs';
import { ClientCheckin } from './Checkin';
import { ClientVisitContext } from './clientVisit';

async function studioDue(signal: AbortSignal) {
  return Boolean(await listingStudioClient.earlyOffer(signal));
}

type Props = { bookingEligible: boolean; paused: boolean };

// Mount inside the route's permission and verification gates. The visit lives
// above the router so changing between Shoots and Dashboard cannot replay it.
export function ClientVisitPrompts({ bookingEligible, paused }: Props) {
  const visit = useContext(ClientVisitContext);
  const { user } = useAuth();
  const phone = useIsMobile();
  const { can, isLoading } = usePermission();
  const { isInitialLoading, refreshIssue } = useShoots();
  const navigate = useNavigate();
  if (!visit || visit.accountId !== String(user?.id) || visit.downloaded ||
      requiresFirstUseAgreement(user?.metadata) || isInitialLoading || isLoading || paused) return null;

  // A shoot refresh error can only disqualify booking. Feedback and Studio
  // have independent eligibility checks on the server.
  const eligible = !refreshIssue && bookingEligible && can('book-shoot', 'create') &&
    user?.metadata?.preferences?.hideClientBookingPrompt !== true;
  const onBook = () => navigate('/book-shoot');
  const key = visit.accountId + ':' + visit.revision;
  return <>
    <ClientCheckin key={key} mobile={phone ? { bookingEligible: eligible, onBook } : undefined} />
    {!phone && <ClientBookingPrompt key={'booking-' + key} userId={user?.id} ready
      eligible={eligible} studioDue={studioDue} paused={false} onBook={onBook} />}
  </>;
}

export function HistoryVisitPrompts({ paused }: { paused: boolean }) {
  const visit = useContext(ClientVisitContext);
  if (!visit || visit.downloaded) return null;
  return <HistoryPromptData paused={paused} />;
}

function HistoryPromptData({ paused }: { paused: boolean }) {
  const { user, role } = useAuth();
  const { shoots, ensureShootsHydrated } = useShoots();
  useEffect(() => { ensureShootsHydrated(); }, [ensureShootsHydrated]);
  // History's visible tab may be filtered, paginated or empty. Use the
  // complete account-scoped card data that the client dashboard uses.
  const { clientUpcomingRecords, clientCompletedRecords } =
    useDashboardDerivedData({ shoots, user: user ?? null, role });
  const eligible = clientUpcomingRecords.length === 0 && clientCompletedRecords.length > 0 &&
    !clientCompletedRecords.some(({ data }) => hasPendingVisit(data));
  return <ClientVisitPrompts bookingEligible={eligible} paused={paused} />;
}
