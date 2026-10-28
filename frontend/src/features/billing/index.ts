/**
 * Public API of the Billing feature — the ONLY file other code may import from:
 *   import { billingFeature } from '@/features/billing';
 */
import { lazy } from 'react';

import { registerMemberProfileTab } from '@/features/members';
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const billingFeature = defineFeature({ meta: featureMeta, routes, nav });

// Member profile "Billing" tab; order 40 per the slots in members/builtInTabs.ts.
// TODO(billing): add RECEPTIONIST once Member 2's MemberProfilePage test no longer
// pins the receptionist's tab list (Request in docs/contracts.md, 2026-10-28).
registerMemberProfileTab({
  id: 'billing',
  label: 'Billing',
  order: 40,
  roles: ['OWNER'],
  component: lazy(() => import('./components/MemberBillingTab')),
});

export { handlers as mockHandlers } from './mocks';
export {
  RecordPaymentDialog,
  type RecordPaymentDialogProps,
} from './components/RecordPaymentDialog';
