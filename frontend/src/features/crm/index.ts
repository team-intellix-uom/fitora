/**
 * Public API of the CRM feature — the ONLY file other code may import from:
 *   import { crmFeature, useFollowUpQueueQuery } from '@/features/crm';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const crmFeature = defineFeature({ meta: featureMeta, routes, nav });

/** For the owner dashboard: `useFollowUpQueueQuery({ due: 'OVERDUE', size: 5 })`. */
export { useFollowUpQueueQuery } from './api';
export { leadPath } from './paths';
export type { FollowUpQueueItem, FollowUpQueueParams, QueueDue } from './types';

export { handlers as mockHandlers } from './mocks';
