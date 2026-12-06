function shareRouteLoad<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined;
  return () => pending ??= load().catch(error => {
    pending = undefined;
    throw error;
  });
}

export const routeLoaders = {
  '/dashboard': shareRouteLoad(() => import('@/pages/Dashboard')),
  '/shoot-history': shareRouteLoad(() => import('@/pages/ShootHistory')),
  '/accounting': shareRouteLoad(() => import('@/pages/Accounting')),
  '/accounts': shareRouteLoad(() => import('@/pages/Accounts')),
  '/availability': shareRouteLoad(() => import('@/pages/Availability')),
  '/book-shoot': shareRouteLoad(() => import('@/pages/BookShoot')),
};

export type PrefetchableRoute = keyof typeof routeLoaders;

export function prefetchRoute(path: string) {
  if (!Object.hasOwn(routeLoaders, path)) return;
  void routeLoaders[path as PrefetchableRoute]().catch(() => {});
}
