import { z } from 'zod';

import { addDays } from '../lib/dates';
import { toCents } from '../lib/money';
import { DISCOUNT_TYPES, type CreateServiceInvoiceRequest, type MemberRef } from '../types';

/** Limits from docs/api/billing.md#post-invoices--service-invoice. Messages match mocks.ts. */
export const MAX_LINES = 50;
export const DESCRIPTION_MAX_LENGTH = 200;
export const NOTES_MAX_LENGTH = 500;
export const DEFAULT_DUE_DAYS = 14;

const hasAtMost2Decimals = (v: number) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const isBusinessDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

const number = (message: string) => z.number({ invalid_type_error: message });

const lineSchema = z
  .object({
    description: z
      .string()
      .trim()
      .min(1, 'Description is required')
      .max(DESCRIPTION_MAX_LENGTH, `At most ${DESCRIPTION_MAX_LENGTH} characters`),
    quantity: number('Quantity must be a whole number of at least 1')
      .int('Quantity must be a whole number of at least 1')
      .min(1, 'Quantity must be a whole number of at least 1'),
    unitPrice: number('Unit price must be more than 0')
      .positive('Unit price must be more than 0')
      .refine(hasAtMost2Decimals, 'At most 2 decimal places'),
    discountType: z.enum(DISCOUNT_TYPES, { message: 'Choose amount or percent' }),
    discountValue: number('Enter a discount (0 for none)')
      .min(0, 'Discount cannot be negative')
      .refine(hasAtMost2Decimals, 'At most 2 decimal places'),
    taxRate: number('Enter a tax rate (0 for none)')
      .min(0, 'Tax must be between 0 and 100%')
      .max(100, 'Tax must be between 0 and 100%')
      .refine(hasAtMost2Decimals, 'At most 2 decimal places'),
  })
  .superRefine((line, ctx) => {
    if (line.discountType === 'PERCENT' && line.discountValue > 100)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discountValue'],
        message: 'Discount cannot be more than 100%',
      });
    if (
      line.discountType === 'AMOUNT' &&
      toCents(line.discountValue) > toCents(line.unitPrice) * line.quantity
    )
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discountValue'],
        message: 'Discount cannot be more than the line amount',
      });
  });

export const serviceInvoiceSchema = z
  .object({
    member: z
      .custom<MemberRef | null>()
      .refine((m): m is MemberRef => m !== null && typeof m === 'object', 'Member is required'),
    issueDate: z.string().refine(isBusinessDate, 'Issue date is required'),
    dueDate: z.string().refine(isBusinessDate, 'Due date is required'),
    notes: z
      .string()
      .trim()
      .max(NOTES_MAX_LENGTH, `Notes must be at most ${NOTES_MAX_LENGTH} characters`),
    lines: z
      .array(lineSchema)
      .min(1, 'Add at least one line')
      .max(MAX_LINES, `At most ${MAX_LINES} lines`),
  })
  .superRefine(({ issueDate, dueDate }, ctx) => {
    if (isBusinessDate(issueDate) && isBusinessDate(dueDate) && dueDate < issueDate)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dueDate'],
        message: 'Due date cannot be before the issue date',
      });
  });

/** What the form holds (numbers may be NaN while a field is empty). */
export interface ServiceInvoiceFormValues {
  member: MemberRef | null;
  issueDate: string;
  dueDate: string;
  notes: string;
  lines: {
    description: string;
    quantity: number;
    unitPrice: number;
    discountType: (typeof DISCOUNT_TYPES)[number];
    discountValue: number;
    taxRate: number;
  }[];
}

export type ServiceInvoiceValues = z.infer<typeof serviceInvoiceSchema>;

export const emptyLine = (): ServiceInvoiceFormValues['lines'][number] => ({
  description: '',
  quantity: 1,
  unitPrice: Number.NaN,
  discountType: 'AMOUNT',
  discountValue: 0,
  taxRate: 0,
});

export function defaultServiceInvoiceValues(today: string): ServiceInvoiceFormValues {
  return {
    member: null,
    issueDate: today,
    dueDate: addDays(today, DEFAULT_DUE_DAYS),
    notes: '',
    lines: [emptyLine()],
  };
}

export function toCreateRequest(values: ServiceInvoiceValues): CreateServiceInvoiceRequest {
  return {
    memberId: values.member.id,
    issueDate: values.issueDate,
    dueDate: values.dueDate,
    notes: values.notes || null,
    lines: values.lines,
  };
}
