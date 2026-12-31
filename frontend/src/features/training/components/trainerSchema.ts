import { z } from 'zod';

import type { UUID } from '@/lib/api/types';

import { isBusinessDate, todayBusinessDate } from '../lib/time';
import type { CreateTrainerRequest, Trainer, UpdateTrainerRequest } from '../types';

/** Limits from docs/api/training.md#types (Trainer, Qualification). */
export const BIO_MAX_LENGTH = 1000;
export const MAX_QUALIFICATIONS = 20;
export const MAX_SPECIALISATIONS = 10;
export const SPECIALISATION_MAX_LENGTH = 40;
export const FIRST_QUALIFICATION_YEAR = 1950;

const thisYear = () => Number(todayBusinessDate().slice(0, 4));

const qualificationSchema = z.object({
  name: z.string().trim().min(1, 'Enter the qualification').max(100, 'Use 100 characters or fewer'),
  issuer: z.string().trim().max(100, 'Use 100 characters or fewer'),
  /** Text input; empty = unknown. */
  year: z
    .string()
    .trim()
    .refine(
      (v) =>
        v === '' ||
        (/^\d{4}$/.test(v) && Number(v) >= FIRST_QUALIFICATION_YEAR && Number(v) <= thisYear()),
      () => ({ message: `Enter a year from ${FIRST_QUALIFICATION_YEAR} to ${thisYear()}` }),
    ),
  /** Date input; empty = no expiry. */
  expiryDate: z.string().refine((v) => v === '' || isBusinessDate(v), 'Enter a valid date'),
});

export const trainerSchema = z.object({
  bio: z.string().max(BIO_MAX_LENGTH, `Use ${BIO_MAX_LENGTH} characters or fewer`),
  qualifications: z
    .array(qualificationSchema)
    .max(MAX_QUALIFICATIONS, `Up to ${MAX_QUALIFICATIONS} qualifications`),
  specialisations: z
    .array(
      z.object({
        value: z
          .string()
          .trim()
          .min(1, 'Enter a specialisation or remove the row')
          .max(SPECIALISATION_MAX_LENGTH, `Use ${SPECIALISATION_MAX_LENGTH} characters or fewer`),
      }),
    )
    .max(MAX_SPECIALISATIONS, `Up to ${MAX_SPECIALISATIONS} specialisations`)
    .superRefine((rows, ctx) => {
      const seen = new Set<string>();
      rows.forEach((row, i) => {
        const key = row.value.trim().toLowerCase();
        if (!key) return;
        if (seen.has(key)) {
          ctx.addIssue({ code: 'custom', path: [i, 'value'], message: 'Listed twice' });
        }
        seen.add(key);
      });
    }),
  branchIds: z.array(z.string()).min(1, 'Choose at least one branch'),
  active: z.boolean(),
});

export type TrainerFormValues = z.infer<typeof trainerSchema>;
export type QualificationValues = TrainerFormValues['qualifications'][number];

export const emptyQualification = (): QualificationValues => ({
  name: '',
  issuer: '',
  year: '',
  expiryDate: '',
});

export function emptyTrainerValues(branchIds: UUID[] = []): TrainerFormValues {
  return { bio: '', qualifications: [], specialisations: [], branchIds, active: true };
}

export function trainerToValues(trainer: Trainer): TrainerFormValues {
  return {
    bio: trainer.bio ?? '',
    qualifications: trainer.qualifications.map((q) => ({
      name: q.name,
      issuer: q.issuer ?? '',
      year: q.year === null ? '' : String(q.year),
      expiryDate: q.expiryDate ?? '',
    })),
    specialisations: trainer.specialisations.map((value) => ({ value })),
    branchIds: [...trainer.branchIds],
    active: trainer.active,
  };
}

export function valuesToRequest(values: TrainerFormValues): UpdateTrainerRequest {
  return {
    bio: values.bio.trim() || null,
    qualifications: values.qualifications.map((q) => ({
      name: q.name.trim(),
      issuer: q.issuer.trim() || null,
      year: q.year.trim() ? Number(q.year) : null,
      expiryDate: q.expiryDate || null,
    })),
    specialisations: values.specialisations.map((s) => s.value.trim()),
    branchIds: values.branchIds,
    active: values.active,
  };
}

export function valuesToCreateRequest(
  userId: UUID,
  values: TrainerFormValues,
): CreateTrainerRequest {
  return { userId, ...valuesToRequest(values) };
}
