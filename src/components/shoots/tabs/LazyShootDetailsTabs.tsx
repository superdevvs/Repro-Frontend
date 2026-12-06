import { lazy, Suspense, type ComponentProps, type ReactNode } from 'react';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { InlineSpinner } from '@/components/ui/inline-spinner';

const ActivityLog = lazy(() => import('./ShootDetailsActivityLogTab').then(module => ({ default: module.ShootDetailsActivityLogTab })));
const Issues = lazy(() => import('./ShootDetailsIssuesTab').then(module => ({ default: module.ShootDetailsIssuesTab })));
const Notes = lazy(() => import('./ShootDetailsNotesTab').then(module => ({ default: module.ShootDetailsNotesTab })));
const Settings = lazy(() => import('./ShootDetailsSettingsTab').then(module => ({ default: module.ShootDetailsSettingsTab })));

function TabBoundary({ children }: { children: ReactNode }) {
  return <ErrorBoundary>
    <Suspense fallback={
      <div role="status" className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
        <InlineSpinner aria-hidden="true" /> Loading tab…
      </div>
    }>{children}</Suspense>
  </ErrorBoundary>;
}

export function ShootDetailsActivityLogTab(props: ComponentProps<typeof ActivityLog>) {
  return <TabBoundary><ActivityLog {...props} /></TabBoundary>;
}

export function ShootDetailsIssuesTab(props: ComponentProps<typeof Issues>) {
  return <TabBoundary><Issues {...props} /></TabBoundary>;
}

export function ShootDetailsNotesTab(props: ComponentProps<typeof Notes>) {
  return <TabBoundary><Notes {...props} /></TabBoundary>;
}

export function ShootDetailsSettingsTab(props: ComponentProps<typeof Settings>) {
  return <TabBoundary><Settings {...props} /></TabBoundary>;
}
