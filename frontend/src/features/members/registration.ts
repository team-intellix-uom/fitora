/**
 * Member form schemas (registration wizard and edit drawers), defaults and the
 * mapping to API requests. Field names equal the API's (docs/api/members.md) so
 * server fieldErrors such as `emergencyContacts[0].phone` land on the right
 * input via applyFieldErrors.
 *
 * The schemas only validate (no .transform): in Zod 3 a failed transform makes the
 * whole object invalid and skips the cross-field checks (superRefine), so on a
 * half-filled form "email needed for portal access" would never show. Values are
 * normalised for the API in the to…Request functions instead.
 */
import { z } from 'zod';

import {
  ADDRESS_MAX,
  CONDITION_MAX,
  HEALTH_NOTES_MAX,
  MAX_AGE,
  MAX_EMERGENCY_CONTACTS,
  MIN_AGE,
  NAME_MAX,
  ageOn,
  isValidIdNumber,
  normalizeIdNumber,
  toE164,
  todayInColombo,
} from './fieldRules';
import {
  GENDERS,
  ID_TYPES,
  SEVERITIES,
  type EmergencyContactInput,
  type Gender,
  type HealthWarningInput,
  type IdType,
  type RegisterMemberRequest,
  type Severity,
} from './types';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_MESSAGE = 'Enter a valid phone number, e.g. 077 123 4567';

const tooLong = (max: number) => `Keep it under ${max + 1} characters`;

// Enums are checked with refine (not z.enum) for the same reason: an empty select
// stays an ordinary field error.
const oneOf =
  <T extends string>(values: readonly T[]) =>
  (value: string): value is T =>
    (values as readonly string[]).includes(value);

const requiredText = (label: string, max: number) =>
  z.string().trim().min(1, `${label} is required`).max(max, tooLong(max));

const optionalText = (max: number) => z.string().trim().max(max, tooLong(max));

/** Local ("077 123 4567") or E.164; sent as E.164. */
const optionalPhone = z
  .string()
  .trim()
  .refine((value) => !value || toE164(value) !== null, PHONE_MESSAGE);

const requiredPhone = (label: string) => optionalPhone.refine(Boolean, `${label} is required`);

// `existingId` (not `id`): useFieldArray reserves `id` for its own row keys.
const emergencyContactSchema = z.object({
  /** Id of the contact being edited; absent for a new one. */
  existingId: z.string().optional(),
  name: requiredText('Name', NAME_MAX),
  relationship: requiredText('Relationship', NAME_MAX),
  phone: requiredPhone('Phone'),
  alternatePhone: optionalPhone,
});

const healthWarningSchema = z.object({
  /** Id of the warning being edited; absent for a new one. */
  existingId: z.string().optional(),
  condition: requiredText('Condition', CONDITION_MAX),
  severity: z.string().refine(oneOf<Severity>(SEVERITIES), 'Choose a severity'),
  notes: optionalText(HEALTH_NOTES_MAX),
  active: z.boolean(),
});

export const emergencyContactsField = z
  .array(emergencyContactSchema)
  .min(1, 'Add at least one emergency contact')
  .max(MAX_EMERGENCY_CONTACTS, `At most ${MAX_EMERGENCY_CONTACTS} emergency contacts`);

export const healthWarningsField = z.array(healthWarningSchema);

/** Personal, contact and ID fields: shared by registration and "Edit details". */
export const detailsShape = {
  // Personal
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
  homeBranchId: z.string().min(1, 'Choose a home branch'),
  joinedOn: z
    .string()
    .refine((value) => !value || value <= todayInColombo(), 'Cannot be in the future'),

  // Contact
  phone: requiredPhone('Phone'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .refine((value) => !value || EMAIL.test(value), 'Enter a valid email address'),
  address: z.object({
    line1: requiredText('Address', ADDRESS_MAX),
    line2: optionalText(ADDRESS_MAX),
    city: requiredText('City', ADDRESS_MAX),
    postalCode: optionalText(20),
  }),

  // ID
  idType: z.string().refine(oneOf<IdType>(ID_TYPES), 'Choose an ID type'),
  idNumber: z.string().trim().min(1, 'ID number is required'),
};

const detailsObject = z.object(detailsShape);
/** What the shared Personal/Contact/ID field components bind to. */
export type MemberDetailsFields = z.input<typeof detailsObject>;
type DetailsValues = z.output<typeof detailsObject>;

const ID_LABEL: Record<IdType, string> = {
  NIC: 'Enter a valid NIC: 9 digits + V/X (old) or 12 digits (new)',
  PASSPORT: 'Enter a valid passport number: 6–9 letters or digits',
  DRIVING_LICENCE: 'Enter a valid licence number: a letter and 7 digits',
};

/** ID number against the chosen ID type (a cross-field check). */
export function checkIdNumber(
  values: { idType: string; idNumber: string },
  ctx: z.RefinementCtx,
): void {
  // idType may still be invalid here (its own error is already reported).
  const idTypeValid = values.idType in ID_LABEL;
  if (
    idTypeValid &&
    values.idNumber &&
    !isValidIdNumber(values.idType as IdType, values.idNumber)
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['idNumber'],
      message: ID_LABEL[values.idType as IdType],
    });
  }
}

export const registrationSchema = detailsObject
  .extend({
    createPortalAccess: z.boolean(),
    emergencyContacts: emergencyContactsField,
    healthWarnings: healthWarningsField,
  })
  .superRefine((values, ctx) => {
    if (values.createPortalAccess && !values.email) {
      ctx.addIssue({
        code: 'custom',
        path: ['email'],
        message: 'An email is needed to create portal access',
      });
    }
    checkIdNumber(values, ctx);
  });

export type RegistrationInput = z.input<typeof registrationSchema>;
export type RegistrationValues = z.output<typeof registrationSchema>;

export const emptyEmergencyContact = (): RegistrationInput['emergencyContacts'][number] => ({
  name: '',
  relationship: '',
  phone: '',
  alternatePhone: '',
});

export const emptyHealthWarning = (): RegistrationInput['healthWarnings'][number] => ({
  condition: '',
  severity: 'MEDIUM',
  notes: '',
  active: true,
});

export function emptyRegistration(homeBranchId: string): RegistrationInput {
  return {
    firstName: '',
    lastName: '',
    preferredName: '',
    gender: '',
    dateOfBirth: '',
    homeBranchId,
    joinedOn: todayInColombo(),
    phone: '',
    email: '',
    address: { line1: '', line2: '', city: '', postalCode: '' },
    createPortalAccess: false,
    emergencyContacts: [emptyEmergencyContact()],
    healthWarnings: [],
    idType: 'NIC',
    idNumber: '',
  };
}

// ---------------------------------------------------------------------------
// Form values → API requests
// ---------------------------------------------------------------------------

const orNull = (value: string) => value || null;
const e164 = (value: string) => toE164(value) ?? value;

/** Personal/contact/ID part of a register or update request. */
export function toDetailsRequest(v: DetailsValues) {
  return {
    firstName: v.firstName,
    lastName: v.lastName,
    preferredName: orNull(v.preferredName),
    gender: v.gender,
    dateOfBirth: v.dateOfBirth,
    homeBranchId: v.homeBranchId,
    phone: e164(v.phone),
    email: orNull(v.email),
    address: {
      line1: v.address.line1,
      line2: orNull(v.address.line2),
      city: v.address.city,
      postalCode: orNull(v.address.postalCode),
    },
    idType: v.idType,
    idNumber: normalizeIdNumber(v.idNumber),
  };
}

export function toEmergencyContactsRequest(
  contacts: z.output<typeof emergencyContactsField>,
): EmergencyContactInput[] {
  return contacts.map((c) => ({
    ...(c.existingId ? { id: c.existingId } : {}),
    name: c.name,
    relationship: c.relationship,
    phone: e164(c.phone),
    alternatePhone: c.alternatePhone ? e164(c.alternatePhone) : null,
  }));
}

export function toHealthWarningsRequest(
  warnings: z.output<typeof healthWarningsField>,
): HealthWarningInput[] {
  return warnings.map((w) => ({
    ...(w.existingId ? { id: w.existingId } : {}),
    condition: w.condition,
    severity: w.severity,
    notes: orNull(w.notes),
    active: w.active,
  }));
}

/** Validated (already trimmed) form values → the API request. */
export function toRegisterRequest(v: RegistrationValues): RegisterMemberRequest {
  return {
    ...toDetailsRequest(v),
    joinedOn: v.joinedOn || undefined,
    emergencyContacts: toEmergencyContactsRequest(v.emergencyContacts),
    // New warnings are always active.
    healthWarnings: toHealthWarningsRequest(v.healthWarnings).map((w) => ({ ...w, active: true })),
    createPortalAccess: v.createPortalAccess,
  };
}
