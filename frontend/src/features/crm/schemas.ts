/**
 * Form schemas of the CRM screens and their mapping to API requests
 * (docs/api/crm.md). Field names equal the API's, so server fieldErrors land on
 * the right input via applyFieldErrors. As in the members forms, schemas only
 * validate (no .transform); values are normalised in the to…Request functions.
 */
import { z } from 'zod';

import {
  ADDRESS_MAX,
  EMAIL,
  ID_PATTERNS,
  INTEREST_MAX,
  LOST_REASON_MAX,
  MAX_AGE,
  MAX_SCHEDULE_DAYS,
  MIN_AGE,
  NAME_MAX,
  NOTES_MAX,
  SOURCE_DETAIL_MAX,
  ageOn,
  colomboLocalIn,
  colomboLocalToIso,
  toE164,
  todayInColombo,
} from './fieldRules';
import {
  FOLLOW_UP_CHANNELS,
  FOLLOW_UP_OUTCOMES,
  GENDERS,
  ID_TYPES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  type ChangeStatusRequest,
  type CompleteFollowUpRequest,
  type ConvertLeadRequest,
  type CreateLeadRequest,
  type FollowUpChannel,
  type FollowUpOutcome,
  type Gender,
  type IdType,
  type Lead,
  type LeadSource,
  type LeadStatus,
  type NewFollowUpRequest,
} from './types';

const PHONE_MESSAGE = 'Enter a valid phone number, e.g. 077 123 4567';
const tooLong = (max: number) => `Keep it under ${max + 1} characters`;

const oneOf =
  <T extends string>(values: readonly T[]) =>
  (value: string): value is T =>
    (values as readonly string[]).includes(value);

const requiredText = (label: string, max: number) =>
  z.string().trim().min(1, `${label} is required`).max(max, tooLong(max));
const optionalText = (max: number) => z.string().trim().max(max, tooLong(max));

const optionalPhone = z
  .string()
  .trim()
  .refine((value) => !value || toE164(value) !== null, PHONE_MESSAGE);
const requiredPhone = (label: string) => optionalPhone.refine(Boolean, `${label} is required`);

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .refine((value) => !value || EMAIL.test(value), 'Enter a valid email address');

/** A `datetime-local` value (Colombo), at most a year ahead. */
const dueAtField = z.string().superRefine((value, ctx) => {
  if (!value) ctx.addIssue({ code: 'custom', message: 'Choose a date and time' });
  else if (value > colomboLocalIn(MAX_SCHEDULE_DAYS * 24 * 60)) {
    ctx.addIssue({ code: 'custom', message: 'Schedule at most a year ahead' });
  }
});

const orNull = (value: string) => value || null;
const e164 = (value: string) => toE164(value) ?? value;

// ---------------------------------------------------------------------------
// Lead (create / edit)
// ---------------------------------------------------------------------------

export const leadSchema = z
  .object({
    firstName: requiredText('First name', NAME_MAX),
    lastName: optionalText(NAME_MAX),
    phone: requiredPhone('Phone'),
    email: optionalEmail,
    source: z.string().refine(oneOf<LeadSource>(LEAD_SOURCES), 'Choose a source'),
    sourceDetail: optionalText(SOURCE_DETAIL_MAX),
    interest: optionalText(INTEREST_MAX),
    notes: optionalText(NOTES_MAX),
    branchId: z.string().min(1, 'Choose a branch'),
    /** Create only: schedule the first follow-up. */
    scheduleFirst: z.boolean(),
    firstChannel: z.string(),
    firstDueAt: z.string(),
  })
  .superRefine((values, ctx) => {
    if (!values.scheduleFirst) return;
    if (!oneOf<FollowUpChannel>(FOLLOW_UP_CHANNELS)(values.firstChannel)) {
      ctx.addIssue({ code: 'custom', path: ['firstChannel'], message: 'Choose how' });
    }
    const due = dueAtField.safeParse(values.firstDueAt);
    if (!due.success) {
      ctx.addIssue({
        code: 'custom',
        path: ['firstDueAt'],
        message: due.error.issues[0]?.message ?? 'Choose a date and time',
      });
    }
  });

export type LeadFormInput = z.input<typeof leadSchema>;
export type LeadFormValues = z.output<typeof leadSchema>;

export function emptyLead(branchId: string): LeadFormInput {
  return {
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    source: 'WALK_IN',
    sourceDetail: '',
    interest: '',
    notes: '',
    branchId,
    scheduleFirst: true,
    firstChannel: 'CALL',
    firstDueAt: colomboLocalIn(24 * 60),
  };
}

export function leadToForm(lead: Lead): LeadFormInput {
  return {
    firstName: lead.firstName,
    lastName: lead.lastName ?? '',
    phone: lead.phone,
    email: lead.email ?? '',
    source: lead.source,
    sourceDetail: lead.sourceDetail ?? '',
    interest: lead.interest ?? '',
    notes: lead.notes ?? '',
    branchId: lead.branchId,
    scheduleFirst: false,
    firstChannel: 'CALL',
    firstDueAt: '',
  };
}

export function toLeadRequest(v: LeadFormValues): CreateLeadRequest {
  return {
    firstName: v.firstName,
    lastName: orNull(v.lastName),
    phone: e164(v.phone),
    email: orNull(v.email),
    source: v.source,
    sourceDetail: orNull(v.sourceDetail),
    interest: orNull(v.interest),
    notes: orNull(v.notes),
    branchId: v.branchId,
    firstFollowUp: v.scheduleFirst
      ? { channel: v.firstChannel as FollowUpChannel, dueAt: colomboLocalToIso(v.firstDueAt) }
      : null,
  };
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

export const statusSchema = z
  .object({
    status: z.string().refine(oneOf<LeadStatus>(LEAD_STATUSES), 'Choose a status'),
    lostReason: optionalText(LOST_REASON_MAX),
  })
  .superRefine((values, ctx) => {
    if (values.status === 'LOST' && !values.lostReason) {
      ctx.addIssue({ code: 'custom', path: ['lostReason'], message: 'Say why the lead was lost' });
    }
  });

export type StatusFormInput = z.input<typeof statusSchema>;

export function toStatusRequest(v: z.output<typeof statusSchema>): ChangeStatusRequest {
  return v.status === 'LOST'
    ? { status: 'LOST', lostReason: v.lostReason }
    : { status: v.status };
}

// ---------------------------------------------------------------------------
// Follow-ups
// ---------------------------------------------------------------------------

export const followUpSchema = z
  .object({
    action: z.enum(['SCHEDULE', 'LOG']),
    channel: z.string().refine(oneOf<FollowUpChannel>(FOLLOW_UP_CHANNELS), 'Choose how'),
    dueAt: z.string(),
    outcome: z.string(),
    notes: optionalText(NOTES_MAX),
  })
  .superRefine((values, ctx) => {
    if (values.action === 'SCHEDULE') {
      const due = dueAtField.safeParse(values.dueAt);
      if (!due.success) {
        ctx.addIssue({
          code: 'custom',
          path: ['dueAt'],
          message: due.error.issues[0]?.message ?? 'Choose a date and time',
        });
      }
    } else if (!oneOf<FollowUpOutcome>(FOLLOW_UP_OUTCOMES)(values.outcome)) {
      ctx.addIssue({ code: 'custom', path: ['outcome'], message: 'What happened?' });
    }
  });

export type FollowUpFormInput = z.input<typeof followUpSchema>;

export function emptyFollowUp(action: 'SCHEDULE' | 'LOG'): FollowUpFormInput {
  return { action, channel: 'CALL', dueAt: colomboLocalIn(24 * 60), outcome: '', notes: '' };
}

export function toFollowUpRequest(v: z.output<typeof followUpSchema>): NewFollowUpRequest {
  const channel = v.channel;
  return v.action === 'SCHEDULE'
    ? { action: 'SCHEDULE', channel, dueAt: colomboLocalToIso(v.dueAt), notes: orNull(v.notes) }
    : { action: 'LOG', channel, outcome: v.outcome as FollowUpOutcome, notes: orNull(v.notes) };
}

export const completeSchema = z
  .object({
    outcome: z.string().refine(oneOf<FollowUpOutcome>(FOLLOW_UP_OUTCOMES), 'What happened?'),
    notes: optionalText(NOTES_MAX),
    scheduleNext: z.boolean(),
    nextChannel: z.string(),
    nextDueAt: z.string(),
  })
  .superRefine((values, ctx) => {
    if (!values.scheduleNext) return;
    const due = dueAtField.safeParse(values.nextDueAt);
    if (!due.success) {
      ctx.addIssue({
        code: 'custom',
        path: ['nextDueAt'],
        message: due.error.issues[0]?.message ?? 'Choose a date and time',
      });
    }
  });

export type CompleteFormInput = z.input<typeof completeSchema>;

export function emptyCompletion(): CompleteFormInput {
  return {
    outcome: '',
    notes: '',
    scheduleNext: false,
    nextChannel: 'CALL',
    nextDueAt: colomboLocalIn(24 * 60),
  };
}

export function toCompleteRequest(v: z.output<typeof completeSchema>): CompleteFollowUpRequest {
  return {
    outcome: v.outcome,
    notes: orNull(v.notes),
    next: v.scheduleNext
      ? { channel: v.nextChannel as FollowUpChannel, dueAt: colomboLocalToIso(v.nextDueAt) }
      : null,
  };
}

// ---------------------------------------------------------------------------
// Convert to member (docs/api/members.md › Field rules)
// ---------------------------------------------------------------------------

const ID_MESSAGE: Record<IdType, string> = {
  NIC: 'Enter a valid NIC: 9 digits + V/X (old) or 12 digits (new)',
  PASSPORT: 'Enter a valid passport number: 6–9 letters or digits',
  DRIVING_LICENCE: 'Enter a valid licence number: a letter and 7 digits',
};

export const convertSchema = z
  .object({
    firstName: requiredText('First name', NAME_MAX),
    lastName: requiredText('Last name', NAME_MAX),
    preferredName: optionalText(NAME_MAX),
    gender: z.string().refine(oneOf<Gender>(GENDERS), 'Choose a gender'),
    dateOfBirth: z.string().superRefine((value, ctx) => {
      const today = todayInColombo();
      if (!value) ctx.addIssue({ code: 'custom', message: 'Date of birth is required' });
      else if (value > today) ctx.addIssue({ code: 'custom', message: 'Cannot be in the future' });
      else {
        const age = ageOn(value, today);
        if (!(age >= MIN_AGE && age <= MAX_AGE)) {
          ctx.addIssue({
            code: 'custom',
            message: `Members must be ${MIN_AGE}–${MAX_AGE} years old`,
          });
        }
      }
    }),
    phone: requiredPhone('Phone'),
    email: optionalEmail,
    address: z.object({
      line1: requiredText('Address', ADDRESS_MAX),
      line2: optionalText(ADDRESS_MAX),
      city: requiredText('City', ADDRESS_MAX),
      postalCode: optionalText(20),
    }),
    idType: z.string().refine(oneOf<IdType>(ID_TYPES), 'Choose an ID type'),
    idNumber: z.string().trim().min(1, 'ID number is required'),
    homeBranchId: z.string().min(1, 'Choose a home branch'),
    joinedOn: z
      .string()
      .refine((value) => !value || value <= todayInColombo(), 'Cannot be in the future'),
    emergencyContacts: z
      .array(
        z.object({
          name: requiredText('Name', NAME_MAX),
          relationship: requiredText('Relationship', NAME_MAX),
          phone: requiredPhone('Phone'),
          alternatePhone: optionalPhone,
        }),
      )
      .min(1, 'Add an emergency contact'),
  })
  .superRefine((values, ctx) => {
    if (oneOf<IdType>(ID_TYPES)(values.idType) && values.idNumber) {
      const normalised = values.idNumber.trim().toUpperCase();
      if (!ID_PATTERNS[values.idType].test(normalised)) {
        ctx.addIssue({ code: 'custom', path: ['idNumber'], message: ID_MESSAGE[values.idType] });
      }
    }
  });

export type ConvertFormInput = z.input<typeof convertSchema>;
export type ConvertFormValues = z.output<typeof convertSchema>;

/** The member form, prefilled from what the lead already has. */
export function convertDefaults(lead: Lead): ConvertFormInput {
  return {
    firstName: lead.firstName,
    lastName: lead.lastName ?? '',
    preferredName: '',
    gender: '',
    dateOfBirth: '',
    phone: lead.phone,
    email: lead.email ?? '',
    address: { line1: '', line2: '', city: '', postalCode: '' },
    idType: 'NIC',
    idNumber: '',
    homeBranchId: lead.branchId,
    joinedOn: todayInColombo(),
    emergencyContacts: [{ name: '', relationship: '', phone: '', alternatePhone: '' }],
  };
}

export function toConvertRequest(v: ConvertFormValues): ConvertLeadRequest {
  return {
    firstName: v.firstName,
    lastName: v.lastName,
    preferredName: orNull(v.preferredName),
    gender: v.gender,
    dateOfBirth: v.dateOfBirth,
    phone: e164(v.phone),
    email: orNull(v.email),
    address: {
      line1: v.address.line1,
      line2: orNull(v.address.line2),
      city: v.address.city,
      postalCode: orNull(v.address.postalCode),
    },
    idType: v.idType,
    idNumber: v.idNumber.trim().toUpperCase(),
    homeBranchId: v.homeBranchId,
    joinedOn: orNull(v.joinedOn),
    emergencyContacts: v.emergencyContacts.map((c) => ({
      name: c.name,
      relationship: c.relationship,
      phone: e164(c.phone),
      alternatePhone: c.alternatePhone ? e164(c.alternatePhone) : null,
    })),
  };
}
