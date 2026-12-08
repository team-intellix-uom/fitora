import { ROUTES } from '@/app/router/routes';
import type { UUID } from '@/lib/api/types';

const BASE = ROUTES.app.billing;

/** Billing's own URLs, built under ROUTES.app.billing. */
export const BILLING_PATHS = {
  root: BASE,
  invoices: `${BASE}/invoices`,
  invoiceNew: `${BASE}/invoices/new`,
  invoicePattern: `${BASE}/invoices/:id`,
  invoice: (id: UUID) => `${BASE}/invoices/${id}`,
  payments: `${BASE}/payments`,
  paymentPattern: `${BASE}/payments/:id`,
  payment: (id: UUID) => `${BASE}/payments/${id}`,
  reports: `${BASE}/reports`,
  reportOutstanding: `${BASE}/reports/outstanding`,
  reportDailyCollection: `${BASE}/reports/daily-collection`,
  reportRevenue: `${BASE}/reports/revenue`,
  reportPaymentMethods: `${BASE}/reports/payment-methods`,
} as const;
