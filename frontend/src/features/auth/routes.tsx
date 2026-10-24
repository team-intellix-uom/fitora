import { CircleUser, ScrollText, UsersRound } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import { STAFF_ROLES, type Role } from '@/lib/auth';
import type { FeatureModule, PageLoader } from '@/lib/router';

import { AuthLayout } from './components/AuthLayout';

/**
 * Wraps an auth page in this feature's AuthLayout. Feature routes are leaves (the
 * router owns the layout routes), so the layout is applied per page instead.
 */
function inAuthLayout(load: PageLoader, layout: { photo?: boolean } = {}): PageLoader {
  return async () => {
    const { default: Page } = await load();
    return {
      default: function AuthPage() {
        return (
          <AuthLayout photo={layout.photo}>
            <Page />
          </AuthLayout>
        );
      },
    };
  };
}

const accountPage = () => import('./pages/AccountPage');

// Staff users and audit log are owner-only (docs/api/auth.md).
const OWNER_ONLY = ['OWNER'] as const satisfies readonly Role[];

export const routes: FeatureModule['routes'] = {
  auth: [
    {
      path: ROUTES.auth.login,
      page: inAuthLayout(() => import('./pages/LoginPage'), { photo: true }),
    },
    {
      path: ROUTES.auth.forgotPassword,
      page: inAuthLayout(() => import('./pages/ForgotPasswordPage')),
    },
    {
      path: ROUTES.auth.resetPassword,
      page: inAuthLayout(() => import('./pages/ResetPasswordPage')),
    },
    {
      path: ROUTES.auth.acceptInvitation,
      page: inAuthLayout(() => import('./pages/AcceptInvitationPage')),
    },
    {
      path: ROUTES.auth.verifyEmail,
      page: inAuthLayout(() => import('./pages/VerifyEmailPage')),
    },
  ],
  staff: [
    // The account page is open to every role of each shell (the shell guards it).
    { path: ROUTES.app.account, page: accountPage },
    {
      path: ROUTES.app.staffUsers,
      page: () => import('./pages/StaffUsersPage'),
      roles: OWNER_ONLY,
    },
    {
      path: ROUTES.app.auditLog,
      page: () => import('./pages/AuditLogPage'),
      roles: OWNER_ONLY,
    },
  ],
  platform: [{ path: ROUTES.platform.account, page: accountPage }],
  // Portal has no nav item: its bottom bar is a fixed 5-column grid. The portal
  // profile page should link here.
  portal: [{ path: ROUTES.portal.account, page: accountPage }],
};

export const nav: FeatureModule['nav'] = {
  staff: [
    // Next to Settings (900); the tenant feature owns /app/settings itself.
    {
      label: 'Staff users',
      path: ROUTES.app.staffUsers,
      icon: UsersRound,
      roles: OWNER_ONLY,
      order: 910,
    },
    {
      label: 'Audit log',
      path: ROUTES.app.auditLog,
      icon: ScrollText,
      roles: OWNER_ONLY,
      order: 920,
    },
    {
      label: 'My account',
      path: ROUTES.app.account,
      icon: CircleUser,
      roles: STAFF_ROLES,
      order: 950,
    },
  ],
  platform: [
    {
      label: 'My account',
      path: ROUTES.platform.account,
      icon: CircleUser,
      roles: ['SUPER_ADMIN'],
      order: 950,
    },
  ],
};
