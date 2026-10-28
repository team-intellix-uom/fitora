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
  payment: (id: UUID) => `${BASE}/payments/${id}`,
} as const;
