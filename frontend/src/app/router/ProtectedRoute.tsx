import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { Forbidden, FullPageLoader } from '@/components/common';
import { useAuth, type Role } from '@/lib/auth';

import { loginPath } from './routes';

interface ProtectedRouteProps {
  /** Allowed roles. Omit to allow any authenticated user. */
  roles?: readonly Role[];
}

/**
 * Route guard (layout route — renders <Outlet/>).
 *   loading           -> FullPageLoader
 *   not signed in     -> /login?returnTo=<current path>
 *   wrong role        -> Forbidden
 */
export function ProtectedRoute({ roles }: ProtectedRouteProps) {
  const { isLoading, isAuthenticated, hasRole } = useAuth();
  const location = useLocation();

  if (isLoading) return <FullPageLoader />;

  if (!isAuthenticated) {
    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={loginPath(returnTo)} replace />;
  }

  if (roles && !hasRole(...roles)) return <Forbidden />;

  return <Outlet />;
}
