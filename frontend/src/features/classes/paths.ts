import { ROUTES } from '@/app/router/routes';
import type { UUID } from '@/lib/api/types';

const BASE = ROUTES.app.classes;

/** Classes' own URLs, built under ROUTES.app.classes. */
export const CLASSES_PATHS = {
  /** Weekly timetable. */
  root: BASE,
  settings: `${BASE}/settings`,
  /** Route pattern; link with sessionPath(id). */
  session: `${BASE}/sessions/:sessionId`,
} as const;

export const sessionPath = (id: UUID) => `${BASE}/sessions/${id}`;

/** The timetable, on the week that contains `date`. */
export const timetablePath = (date: string) => `${BASE}?week=${date}`;
