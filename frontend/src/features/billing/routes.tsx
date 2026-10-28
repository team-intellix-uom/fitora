import { Receipt, Wallet } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule } from '@/lib/router';

import { BILLING_PATHS } from './paths';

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
    {
      path: BILLING_PATHS.invoices,
      page: () => import('./pages/InvoicesPage'),
      roles: BILLING_ROLES,
    },
    {
      path: BILLING_PATHS.invoiceNew,
      page: () => import('./pages/NewServiceInvoicePage'),
      roles: BILLING_ROLES,
    },
    {
      path: BILLING_PATHS.invoicePattern,
      page: () => import('./pages/InvoiceDetailPage'),
      roles: BILLING_ROLES,
    },
    {
      path: BILLING_PATHS.payments,
      page: () => import('./pages/PaymentsPage'),
      roles: BILLING_ROLES,
    },
    {
      path: BILLING_PATHS.paymentPattern,
      page: () => import('./pages/PaymentDetailPage'),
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
