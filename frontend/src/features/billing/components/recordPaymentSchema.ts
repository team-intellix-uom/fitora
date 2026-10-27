import { z } from 'zod';

import { formatLKR } from '@/lib/utils/format';

import { toCents } from '../lib/money';
import { PAYMENT_METHODS, type PaymentMethod } from '../types';

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Cash',
  CARD: 'Card',
  BANK_TRANSFER: 'Bank transfer',
  ONLINE: 'Online',
};

export const REFERENCE_MAX_LENGTH = 100;

/** Per method: what the reference is, and the message when it is missing (null = optional). */
export const REFERENCE_FIELD: Record<
  PaymentMethod,
  { label: string; hint: string; requiredMessage: string | null }
> = {
  CASH: { label: 'Reference (optional)', hint: 'Any note for the receipt.', requiredMessage: null },
  CARD: {
    label: 'Card reference',
    hint: 'Last 4 digits or approval code.',
    requiredMessage: "Enter the card's last 4 digits or approval code",
  },
  BANK_TRANSFER: {
    label: 'Transfer reference',
    hint: 'The reference on the bank slip or transfer.',
    requiredMessage: 'Enter the bank transfer reference',
  },
  ONLINE: {
    label: 'Transaction reference',
    hint: 'The payment gateway transaction id.',
    requiredMessage: 'Enter the online payment reference',
  },
};

const hasAtMost2Decimals = (v: number) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;

/**
 * Rules from docs/api/billing.md#post-payments, plus the dialog's own limit:
 * the amount may be partial but never above `balance` (the open balance shown).
 */
export function createRecordPaymentSchema(balance: number) {
  return z
    .object({
      amount: z
        .number({ invalid_type_error: 'Enter an amount' })
        .positive('Amount must be more than 0')
        .refine(hasAtMost2Decimals, 'At most 2 decimal places')
        .refine(
          (amount) => toCents(amount) <= toCents(balance),
          `Amount cannot be more than the balance of ${formatLKR(balance)}`,
        ),
      method: z.enum(PAYMENT_METHODS, { message: 'Choose a payment method' }),
      reference: z
        .string()
        .trim()
        .max(REFERENCE_MAX_LENGTH, `At most ${REFERENCE_MAX_LENGTH} characters`),
    })
    .superRefine(({ method, reference }, ctx) => {
      const { requiredMessage } = REFERENCE_FIELD[method];
      if (requiredMessage && !reference)
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['reference'],
          message: requiredMessage,
        });
    });
}

export type RecordPaymentValues = z.infer<ReturnType<typeof createRecordPaymentSchema>>;
