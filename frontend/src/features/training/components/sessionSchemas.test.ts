import {
  bookableDates,
  cancelSessionSchema,
  createBookSessionSchema,
  type BookSessionFormValues,
} from './sessionSchemas';

const member = { id: 'm-1', memberNumber: 'MEM-000001', fullName: 'Piumi Herath' };
const range = { min: '2027-01-01', max: '2027-01-31' };

function issues(v: Partial<BookSessionFormValues>, r = range) {
  const result = createBookSessionSchema(r).safeParse({
    member,
    memberPtPackageId: 'mp-1',
    trainerId: 't-1',
    date: '2027-01-11',
    startAt: '2027-01-11T02:30:00.000Z',
    ...v,
  });
  return result.success
    ? []
    : result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
}

describe('bookableDates', () => {
  it('starts today, or on the first day of a package that has not started', () => {
    expect(
      bookableDates({ validFrom: '2026-12-01', validUntil: '2027-01-29' }, '2027-01-01'),
    ).toEqual({ min: '2027-01-01', max: '2027-01-29' });
    expect(
      bookableDates({ validFrom: '2027-01-04', validUntil: '2027-04-03' }, '2027-01-01'),
    ).toEqual({ min: '2027-01-04', max: '2027-04-03' });
  });
});

describe('createBookSessionSchema', () => {
  it('asks for every choice in turn', () => {
    expect(
      issues({ member: null, memberPtPackageId: '', trainerId: '', date: '', startAt: '' }),
    ).toEqual([
      { path: 'member', message: 'Choose a member' },
      { path: 'memberPtPackageId', message: 'Choose a package' },
      { path: 'trainerId', message: 'Choose a trainer' },
      { path: 'date', message: 'Choose a date' },
      { path: 'startAt', message: 'Choose a time' },
    ]);
  });

  it('keeps the day inside the package validity, both ends included', () => {
    expect(issues({ date: range.min })).toEqual([]);
    expect(issues({ date: range.max })).toEqual([]);
    expect(issues({ date: '2027-02-01' })).toEqual([
      { path: 'date', message: 'Choose a day the package is valid' },
    ]);
  });
});

describe('cancelSessionSchema', () => {
  it('needs a reason of at most 200 characters', () => {
    expect(cancelSessionSchema.safeParse({ reason: '  ' }).success).toBe(false);
    expect(cancelSessionSchema.safeParse({ reason: 'x'.repeat(201) }).success).toBe(false);
    expect(cancelSessionSchema.safeParse({ reason: 'Feeling unwell' }).success).toBe(true);
  });
});
