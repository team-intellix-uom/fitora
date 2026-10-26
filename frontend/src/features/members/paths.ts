import { generatePath } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import type { UUID } from '@/lib/api/types';

/** `/app/members/{id}`, optionally on a profile tab (`?tab=notes`). */
export function memberProfilePath(memberId: UUID, tab?: string): string {
  const path = generatePath(ROUTES.app.memberProfile, { memberId });
  return tab ? `${path}?tab=${encodeURIComponent(tab)}` : path;
}
