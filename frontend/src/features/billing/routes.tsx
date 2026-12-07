import { Receipt, Wallet } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { FeatureModule } from '@/lib/router';

import {
  BILLING_ROLES,
  DAILY_COLLECTION_ROLES,
  FINANCE_HOME_ROLES,
  FINANCE_REPORT_ROLES,
} from './access';
import { BILLING_PATHS } from './paths';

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
    {
      path: BILLING_PATHS.reports,
      page: () => import('./pages/reports/ReportsIndexPage'),
      roles: BILLING_ROLES,
    },
    {
      path: BILLING_PATHS.reportOutstanding,
      page: () => import('./pages/reports/OutstandingReportPage'),
      roles: FINANCE_REPORT_ROLES,
    },
    {
      path: BILLING_PATHS.reportDailyCollection,
      page: () => import('./pages/reports/DailyCollectionPage'),
      roles: DAILY_COLLECTION_ROLES,
    },
    {
      path: BILLING_PATHS.reportRevenue,
      page: () => import('./pages/reports/RevenueReportPage'),
      roles: FINANCE_REPORT_ROLES,
    },
    {
      path: BILLING_PATHS.reportPaymentMethods,
      page: () => import('./pages/reports/PaymentMethodsReportPage'),
      roles: FINANCE_REPORT_ROLES,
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
