import { Navigate } from 'react-router-dom';

import { FullPageLoader } from '@/components/common';
import { ROLE_HOME, useAuth } from '@/lib/auth';

import { ROUTES } from './routes';

/** Mounted at "/" (and "/app"): sends each user to their role's home. */
export function RoleRedirect() {
  const { isLoading, user } = useAuth();

  if (isLoading) return <FullPageLoader />;
  return <Navigate to={user ? ROLE_HOME[user.role] : ROUTES.auth.login} replace />;
}
