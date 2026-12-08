import type { AgingBuckets, DiscountType, InvoiceSource, InvoiceStatus } from './types';

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  ISSUED: 'Issued',
  PARTIALLY_PAID: 'Partially paid',
  PAID: 'Paid',
};

export const INVOICE_SOURCE_LABEL: Record<InvoiceSource, string> = {
  MEMBERSHIP: 'Membership',
  PT: 'Personal training',
  CLASS: 'Class',
  SERVICE: 'Service',
};

export const DISCOUNT_TYPE_LABEL: Record<DiscountType, string> = {
  AMOUNT: 'LKR',
  PERCENT: '%',
};

/** The aging buckets, oldest last (docs/api/billing.md#outstanding). Not yet due is shown apart. */
export const AGING_BUCKETS = ['days0to30', 'days31to60', 'days61to90', 'days90plus'] as const;

export const AGING_BUCKET_LABEL: Record<Exclude<keyof AgingBuckets, 'total'>, string> = {
  notYetDue: 'Not yet due',
  days0to30: '0–30 days',
  days31to60: '31–60 days',
  days61to90: '61–90 days',
  days90plus: '90+ days',
};
