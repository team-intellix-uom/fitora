import { ROUTES } from '@/app/router/routes';

/** Notifications' own URLs: one full page in each shell that shows the bell. */
export const NOTIFICATIONS_PATHS = {
  staff: `${ROUTES.app.root}/notifications`,
  portal: `${ROUTES.portal.home}/notifications`,
} as const;
