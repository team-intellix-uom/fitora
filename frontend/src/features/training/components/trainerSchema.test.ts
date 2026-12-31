import { todayBusinessDate } from '../lib/time';
import type { Trainer } from '../types';

import {
  emptyQualification,
  emptyTrainerValues,
  trainerSchema,
  trainerToValues,
  valuesToRequest,
  type TrainerFormValues,
} from './trainerSchema';

const values = (over: Partial<TrainerFormValues> = {}): TrainerFormValues => ({
  ...emptyTrainerValues(['branch-1']),
  ...over,
});

function issues(v: TrainerFormValues) {
  const result = trainerSchema.safeParse(v);
  return result.success
    ? []
    : result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
}

describe('trainerSchema', () => {
  it('flags a specialisation listed twice, ignoring case', () => {
    expect(
      issues(
        values({ specialisations: [{ value: 'Yoga' }, { value: 'HIIT' }, { value: 'yoga ' }] }),
      ),
    ).toEqual([{ path: 'specialisations.2.value', message: 'Listed twice' }]);
  });

  it('needs at least one branch', () => {
    expect(issues(values({ branchIds: [] }))).toEqual([
      { path: 'branchIds', message: 'Choose at least one branch' },
    ]);
  });

  it('checks qualification name and year', () => {
    const thisYear = Number(todayBusinessDate().slice(0, 4));
    const year = String(thisYear + 1);
    expect(
      issues(values({ qualifications: [{ ...emptyQualification(), name: 'CPR', year }] })),
    ).toEqual([
      { path: 'qualifications.0.year', message: `Enter a year from 1950 to ${thisYear}` },
    ]);
    expect(issues(values({ qualifications: [emptyQualification()] }))).toEqual([
      { path: 'qualifications.0.name', message: 'Enter the qualification' },
    ]);
  });

  it('round-trips a trainer into the request, with empty fields as null', () => {
    const trainer = {
      bio: null,
      qualifications: [{ name: 'CPR', issuer: null, year: 2024, expiryDate: null }],
      specialisations: ['Yoga'],
      branchIds: ['branch-1'],
      active: true,
    } as Pick<Trainer, 'bio' | 'qualifications' | 'specialisations' | 'branchIds' | 'active'>;
    const form = trainerToValues(trainer as Trainer);
    expect(form.qualifications[0]).toEqual({
      name: 'CPR',
      issuer: '',
      year: '2024',
      expiryDate: '',
    });
    expect(valuesToRequest({ ...form, bio: '  ' })).toEqual(trainer);
  });
});
