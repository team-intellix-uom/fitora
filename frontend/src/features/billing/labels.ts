import type { DiscountType, InvoiceSource, InvoiceStatus } from './types';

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
