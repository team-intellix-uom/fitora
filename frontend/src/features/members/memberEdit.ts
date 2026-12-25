/**
 * Edit-drawer schemas, built from the same field rules as registration
 * (registration.ts), with defaults taken from a loaded Member.
 */
import { z } from 'zod';

import { formatPhone } from './fieldRules';
import {
  checkIdNumber,
  detailsShape,
  emergencyContactsField,
  healthWarningsField,
  toDetailsRequest,
} from './registration';
import type { Member, UpdateMemberRequest } from './types';

// ---------------------------------------------------------------------------
// Details (PUT /members/{id})
// ---------------------------------------------------------------------------

const EDITABLE_STATUSES = ['ACTIVE', 'INACTIVE'] as const;

/** `emailRequired`: the member has portal access (server: EMAIL_REQUIRED_FOR_PORTAL). */
export function memberDetailsSchema(emailRequired: boolean) {
  return z
    .object({
      ...detailsShape,
      status: z.enum(EDITABLE_STATUSES),
    })
    .superRefine((values, ctx) => {
      if (emailRequired && !values.email) {
        ctx.addIssue({
          code: 'custom',
          path: ['email'],
          message: 'This member has portal access, so an email is required',
        });
      }
      checkIdNumber(values, ctx);
    });
}

type DetailsSchema = ReturnType<typeof memberDetailsSchema>;
export type MemberDetailsInput = z.input<DetailsSchema>;
export type MemberDetailsValues = z.output<DetailsSchema>;

/** Phones are shown in local form ("077 123 4567") for editing. */
export function detailsDefaults(m: Member): MemberDetailsInput {
  return {
    firstName: m.firstName,
    lastName: m.lastName,
    preferredName: m.preferredName ?? '',
    gender: m.gender,
    dateOfBirth: m.dateOfBirth ?? '',
    homeBranchId: m.homeBranchId,
    joinedOn: m.joinedOn,
    phone: formatPhone(m.phone ?? ''),
    email: m.email ?? '',
    address: {
      line1: m.address?.line1 ?? '',
      line2: m.address?.line2 ?? '',
      city: m.address?.city ?? '',
      postalCode: m.address?.postalCode ?? '',
    },
    idType: m.idType ?? '',
    idNumber: m.idNumber ?? '',
    // An archived or erased member can't be edited; the drawer is not offered for them.
    status: m.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
  };
}

export function toUpdateRequest(v: MemberDetailsValues, current: Member): UpdateMemberRequest {
  return {
    ...toDetailsRequest(v),
    joinedOn: v.joinedOn || current.joinedOn,
    status: v.status,
  };
}

// ---------------------------------------------------------------------------
// Emergency contacts, health warnings (PUT …/emergency-contacts, …/health-warnings)
// ---------------------------------------------------------------------------

export const emergencyContactsSchema = z.object({ emergencyContacts: emergencyContactsField });
export type EmergencyContactsInput = z.input<typeof emergencyContactsSchema>;
export type EmergencyContactsValues = z.output<typeof emergencyContactsSchema>;

export const contactsDefaults = (m: Member): EmergencyContactsInput => ({
  emergencyContacts: m.emergencyContacts.map((c) => ({
    existingId: c.id,
    name: c.name,
    relationship: c.relationship,
    phone: formatPhone(c.phone),
    alternatePhone: c.alternatePhone ? formatPhone(c.alternatePhone) : '',
  })),
});

export const healthWarningsSchema = z.object({ healthWarnings: healthWarningsField });
export type HealthWarningsInput = z.input<typeof healthWarningsSchema>;
export type HealthWarningsValues = z.output<typeof healthWarningsSchema>;

export const warningsDefaults = (m: Member): HealthWarningsInput => ({
  healthWarnings: m.healthWarnings.map((w) => ({
    existingId: w.id,
    condition: w.condition,
    severity: w.severity,
    notes: w.notes ?? '',
    active: w.active,
  })),
});
