import type { FieldPath } from 'react-hook-form';

import type { RegistrationInput } from '../../registration';

type Field = FieldPath<RegistrationInput>;

export interface WizardStep {
  id: string;
  title: string;
  description: string;
  /** Validated before leaving the step. */
  fields: readonly Field[];
}

export const STEPS = [
  {
    id: 'personal',
    title: 'Personal',
    description: 'Name, gender, date of birth and home branch.',
    fields: [
      'firstName',
      'lastName',
      'preferredName',
      'gender',
      'dateOfBirth',
      'homeBranchId',
      'joinedOn',
    ],
  },
  {
    id: 'contact',
    title: 'Contact',
    description: 'How to reach the member, and portal access.',
    fields: ['phone', 'email', 'address', 'createPortalAccess'],
  },
  {
    id: 'emergency',
    title: 'Emergency contacts',
    description: 'At least one person to call in an emergency.',
    fields: ['emergencyContacts'],
  },
  {
    id: 'health',
    title: 'Health warnings',
    description: 'Conditions trainers and reception should know about. Optional.',
    fields: ['healthWarnings'],
  },
  {
    id: 'identity',
    title: 'ID & photo',
    description: 'Identity document and a photo for the member card.',
    fields: ['idType', 'idNumber'],
  },
  {
    id: 'review',
    title: 'Review',
    description: 'Check the details, then register the member.',
    fields: [],
  },
] as const satisfies readonly WizardStep[];

export const REVIEW_STEP = STEPS.length - 1;

/**
 * Index of the step that owns a field path, e.g. `emergencyContacts[0].phone` or
 * `address.city` (server style) and `emergencyContacts.0.phone` (RHF style).
 */
export function stepOfField(field: string): number {
  const root = field.split(/[.[]/)[0] ?? field;
  const index = STEPS.findIndex((s) => (s.fields as readonly string[]).includes(root));
  return index >= 0 ? index : REVIEW_STEP;
}
