import { CircleUser } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import { STAFF_ROLES } from '@/lib/auth';
import type { FeatureModule } from '@/lib/router';

const accountPage = () => import('./pages/AccountPage');

export const routes: FeatureModule['routes'] = {
  auth: [
    {
      path: ROUTES.auth.login,
      page: () => import('./pages/LoginPage'),
    },
    {
      path: ROUTES.auth.forgotPassword,
      page: () => import('./pages/ForgotPasswordPage'),
    },
    {
      path: ROUTES.auth.resetPassword,
      page: () => import('./pages/ResetPasswordPage'),
    },
    {
      path: ROUTES.auth.acceptInvitation,
      page: () => import('./pages/AcceptInvitationPage'),
    },
    {
      path: ROUTES.auth.verifyEmail,
      page: () => import('./pages/VerifyEmailPage'),
    },
  ],
  // The account page is open to every role of each shell (the shell guards it).
  staff: [{ path: ROUTES.app.account, page: accountPage }],
  platform: [{ path: ROUTES.platform.account, page: accountPage }],
  // Portal has no nav item: its bottom bar is a fixed 5-column grid. The portal
  // profile page should link here.
  portal: [{ path: ROUTES.portal.account, page: accountPage }],
};

export const nav: FeatureModule['nav'] = {
  staff: [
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
