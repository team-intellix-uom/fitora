/**
 * Public API of the Billing feature — the ONLY file other code may import from:
 *   import { billingFeature } from '@/features/billing';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const billingFeature = defineFeature({ meta: featureMeta, routes, nav });
export { handlers as mockHandlers } from './mocks';
export {
  RecordPaymentDialog,
  type RecordPaymentDialogProps,
} from './components/RecordPaymentDialog';
