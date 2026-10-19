import { ROUTES } from '@/app/router/routes';
import type { FeatureModule } from '@/lib/router';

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
};

export const nav: FeatureModule['nav'] = {};
