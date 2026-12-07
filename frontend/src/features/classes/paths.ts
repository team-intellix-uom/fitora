import { ROUTES } from '@/app/router/routes';

const BASE = ROUTES.app.classes;

/** Classes' own URLs, built under ROUTES.app.classes. */
export const CLASSES_PATHS = {
  /** Weekly timetable. */
  root: BASE,
  settings: `${BASE}/settings`,
} as const;
