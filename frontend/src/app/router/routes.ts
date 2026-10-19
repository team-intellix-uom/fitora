/**
 * Path constants — the single source of truth for URLs.
 * Features may import this file (and only this file) from src/app.
 */
export const ROUTES = {
  root: '/',
  auth: {
    login: '/login',
    forgotPassword: '/forgot-password',
    resetPassword: '/reset-password',
  },
  platform: {
    home: '/platform',
    tenants: '/platform/tenants',
  },
  app: {
    root: '/app',
    dashboard: '/app/dashboard',
    reception: '/app/reception',
    finance: '/app/finance',
    trainer: '/app/trainer',
    members: '/app/members',
    leads: '/app/leads',
    memberships: '/app/memberships',
    trainers: '/app/trainers',
    classes: '/app/classes',
    billing: '/app/billing',
    attendance: '/app/attendance',
    reports: '/app/reports',
    settings: '/app/settings',
  },
  portal: {
    home: '/portal',
    classes: '/portal/classes',
    card: '/portal/card',
    history: '/portal/history',
    profile: '/portal/profile',
  },
  dev: {
    components: '/dev/components',
  },
} as const;

/** Only same-origin, absolute app paths are accepted as returnTo (no open redirects). */
export function isSafeReturnTo(value: string | null | undefined): value is string {
  return !!value && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\');
}

export function loginPath(returnTo?: string): string {
  return isSafeReturnTo(returnTo) && returnTo !== ROUTES.root
    ? `${ROUTES.auth.login}?returnTo=${encodeURIComponent(returnTo)}`
    : ROUTES.auth.login;
}
