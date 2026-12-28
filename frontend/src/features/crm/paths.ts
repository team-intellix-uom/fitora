import { generatePath } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import type { UUID } from '@/lib/api/types';

/** `/app/leads/{id}` */
export const leadPath = (leadId: UUID) => generatePath(ROUTES.app.leadDetail, { leadId });

/** `/app/leads/{id}/convert` */
export const leadConvertPath = (leadId: UUID) => generatePath(ROUTES.app.leadConvert, { leadId });

/** The leads list searching for `query` (e.g. the phone of a duplicate lead). */
export const leadSearchPath = (query: string) =>
  `${ROUTES.app.leads}?search=${encodeURIComponent(query)}&status=ALL`;
