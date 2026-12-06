import { Suspense, type ReactNode } from 'react';

export function DashboardSectionSuspense({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  return <Suspense fallback={fallback}>{children}</Suspense>;
}
