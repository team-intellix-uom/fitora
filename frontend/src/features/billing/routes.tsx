import { Receipt, Wallet } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule } from '@/lib/router';

// TODO(contracts): confirm the role matrix with the backend authorisation rules.
const FINANCE_HOME_ROLES = ['OWNER', 'FINANCE'] as const satisfies readonly Role[];
const BILLING_ROLES = ['OWNER', 'RECEPTIONIST', 'FINANCE'] as const satisfies readonly Role[];

export const routes: FeatureModule['routes'] = {
  staff: [
    {
      path: ROUTES.app.finance,
      page: () => import('./pages/FinanceHomePage'),
      roles: FINANCE_HOME_ROLES,
    },
    {
      path: ROUTES.app.billing,
      page: () => import('./pages/BillingPage'),
      roles: BILLING_ROLES,
    },
  ],
};

export const nav: FeatureModule['nav'] = {
  staff: [
    {
      label: 'Finance',
      path: ROUTES.app.finance,
      icon: Wallet,
      roles: FINANCE_HOME_ROLES,
      order: 30,
    },
    {
      label: 'Billing',
      path: ROUTES.app.billing,
      icon: Receipt,
      roles: BILLING_ROLES,
      order: 300,
    },
  ],
};
