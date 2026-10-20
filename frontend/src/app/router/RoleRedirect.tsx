import { Navigate, useLocation } from 'react-router-dom';

import { FullPageLoader } from '@/components/common';
import { ROLE_HOME, useAuth } from '@/lib/auth';

import { loginPath } from './routes';

/**
 * Mounted at "/" (and "/app"): sends each user to their role's home, or to the
 * login page (keeping the current path as returnTo) when signed out.
 */
export function RoleRedirect() {
  const { isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) return <FullPageLoader />;
  if (!user) return <Navigate to={loginPath(`${location.pathname}${location.search}`)} replace />;
  return <Navigate to={ROLE_HOME[user.role]} replace />;
}
