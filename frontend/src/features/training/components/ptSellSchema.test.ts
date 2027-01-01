import { createPtSellSchema, type PtSellFormValues } from './ptSellSchema';

const TODAY = '2026-12-31';
const member = { id: 'm-1', memberNumber: 'MEM-000001', fullName: 'Piumi Herath' };

function issues(v: Partial<PtSellFormValues>) {
  const result = createPtSellSchema(TODAY).safeParse({
    member,
    packageId: 'p-1',
    validFrom: TODAY,
    ...v,
  });
  return result.success
    ? []
    : result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
}

describe('createPtSellSchema', () => {
  it('needs a member and a package', () => {
    expect(issues({ member: null, packageId: '' })).toEqual([
      { path: 'member', message: 'Choose a member' },
      { path: 'packageId', message: 'Choose a package' },
    ]);
  });

  it('starts today at the earliest and within 90 days', () => {
    expect(issues({ validFrom: TODAY })).toEqual([]);
    expect(issues({ validFrom: '2026-12-30' })).toEqual([
      { path: 'validFrom', message: 'The start date cannot be in the past' },
    ]);
    expect(issues({ validFrom: '2027-03-31' })).toEqual([]);
    expect(issues({ validFrom: '2027-04-01' })).toEqual([
      { path: 'validFrom', message: 'Start within the next 90 days' },
    ]);
    expect(issues({ validFrom: '' })).toEqual([
      { path: 'validFrom', message: 'Enter a start date' },
    ]);
  });
});
