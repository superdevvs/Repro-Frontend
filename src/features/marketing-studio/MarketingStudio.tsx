import { lazy, Suspense } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/components/auth/AuthProvider';
import { canOpenMarketing, isMarketingStaff } from '@/utils/listingStudio';
import { PrintStudio, PrintStudioPreview } from './PrintStudio';
import { useStudioPreview } from './StudioPreview';
import { projectApi } from './studioProject';
import { StudioHome, StudioHomePreview } from './StudioHome';
import styles from './StudioSwitcher.module.css';

const Insights = lazy(() => import('./StudioInsights'));
const Reel = lazy(() => import('./reels/ReelEditor'));
const Publication = lazy(() => import('./publications/PublicationEditor'));
export default function MarketingStudio() {
  const { user, isImpersonating, role } = useAuth();
  const preview = useStudioPreview();
  const { pathname } = useLocation();
  if (preview) {
    const page = pathname.replace(/\/$/, '');
    if (page === '/marketing-studio/print') return <div className={styles.page}><PrintStudioPreview /></div>;
    if (page === '/marketing-studio') return <div className={styles.page}><StudioHomePreview /></div>;
    return <Navigate to="/marketing-studio" replace />;
  }
  if (!user?.id || !canOpenMarketing(user.role ?? role, isImpersonating, user.isActive))
    return <Navigate to="/dashboard" replace />;
  if (pathname.replace(/\/$/, '') === '/marketing-studio/insights') {
    return isMarketingStaff(user.role ?? role) ? (
      <Suspense fallback={<p role="status">Loading insights…</p>}>
        <Insights key={user.id} scope={String(user.id)} />
      </Suspense>
    ) : (
      <Navigate to="/marketing-studio" replace />
    );
  }
  return <StudioRoute scope={String(user.id)} agent={user.name || ''} key={user.id + pathname} />;
}
function StudioRoute({ scope, agent }: { scope: string; agent: string }) {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const { projectId } = useParams();
  const format = pathname.split('/')[2];
  const {
    data: project,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['marketing', scope, 'project', projectId],
    queryFn: ({ signal }) => projectApi.open(projectId!, signal),
    enabled: !!projectId,
    // A focus refetch must never replace the document under an active editor.
    // Saves use the version opened here and the server checks for conflicts.
    staleTime: Infinity,
    retry: false,
    gcTime: 0,
  });
  const videos =
    '/marketing-studio/social?format=vertical-videos' +
    (params.get('listing') ? '&listing=' + encodeURIComponent(params.get('listing')!) : '');
  const printTab = format === 'book' ? 'Property books' :
    params.get('motion') === '1' || project?.document?.motion === true ? 'Motion decks' : 'Slides';
  const onExit = () => nav(format === 'reel' ? videos :
    '/marketing-studio/print?tab=' + encodeURIComponent(printTab) +
    (params.get('listing') ? '&listing=' + encodeURIComponent(params.get('listing')!) : ''));
  if (
    format === 'reel' &&
    !projectId &&
    !params.has('take') &&
    !params.has('template') &&
    !params.has('library') &&
    !params.has('robbie')
  )
    return <Navigate to={videos} replace />;
  if (!format && params.has('publications'))
    return (
      <Navigate
        to={
          '/marketing-studio/print?tab=Slides' +
          (params.get('listing') ? '&listing=' + encodeURIComponent(params.get('listing')!) : '')
        }
        replace
      />
    );
  if (projectId && (error || (project && project.format !== format)))
    return (
      <div className="p-6 space-y-4">
        <p role="alert">This project could not be opened.</p>
        <button onClick={() => refetch()}>Retry</button> ·{' '}
        <Link to="/marketing-studio">Marketing Studio</Link>
      </div>
    );
  const loading = (
    <p role="status" className="p-6">
      Opening editor…
    </p>
  );
  if (projectId && (isLoading || !project)) return loading;
  if (format === 'reel' || format === 'book' || format === 'presentation')
    return (
      <Suspense fallback={loading}>
        {format === 'reel' ? (
          <Reel {...{ project, onExit }} />
        ) : (
          <Publication {...{ format, project, onExit }} animated={params.get('motion') === '1'} />
        )}
      </Suspense>
    );
  if (format && format !== 'print') return <Navigate to="/marketing-studio" replace />;
  return (
    <div className={params.has('edit') || project ? '' : styles.page}>
      {format === 'print' ? <PrintStudio {...{ scope, agent, project }} /> : <StudioHome scope={scope} />}
    </div>
  );
}
