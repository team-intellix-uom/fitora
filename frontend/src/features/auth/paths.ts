import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';

/** The account page lives in each shell; this picks the one for the user's role. */
export function accountPathFor(role: Role): string {
  if (role === 'SUPER_ADMIN') return ROUTES.platform.account;
  if (role === 'MEMBER') return ROUTES.portal.account;
  return ROUTES.app.account;
}
