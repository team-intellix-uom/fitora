import { checkFreeze, FREEZE_NOT_ALLOWED_MESSAGE, type FreezeTarget } from './freeze';

const TODAY = '2026-10-29';

const membership = (overrides: Partial<FreezeTarget> = {}): FreezeTarget => ({
  startDate: '2026-10-01',
  endDate: '2026-10-31',
  totalFrozenDays: 4,
  remainingFreezeDays: 10,
  plan: { freezeAllowed: true, maxFreezeDaysPerTerm: 14 },
  ...overrides,
});

const check = (startDate: string, endDate: string, m = membership()) =>
  checkFreeze({ membership: m, startDate, endDate, today: TODAY });

describe('checkFreeze', () => {
  it('counts days inclusively and what is left after', () => {
    expect(check('2026-10-29', '2026-11-04')).toEqual({ ok: true, days: 7, remainingAfter: 3 });
  });

  it('allows using exactly the days left', () => {
    expect(check('2026-10-29', '2026-11-07')).toEqual({ ok: true, days: 10, remainingAfter: 0 });
  });

  it('blocks going over the limit with the server message', () => {
    expect(check('2026-10-29', '2026-11-08')).toMatchObject({
      ok: false,
      field: 'endDate',
      code: 'FREEZE_LIMIT_EXCEEDED',
      message: 'Only 10 freeze days left on this membership',
    });
    expect(check('2026-10-29', '2026-10-29', membership({ remainingFreezeDays: 1 }))).toMatchObject(
      { ok: true, days: 1, remainingAfter: 0 },
    );
    expect(check('2026-10-29', '2026-10-30', membership({ remainingFreezeDays: 1 }))).toMatchObject(
      { message: 'Only 1 freeze day left on this membership' },
    );
  });

  it('blocks plans without freezing', () => {
    const m = membership({ plan: { freezeAllowed: false, maxFreezeDaysPerTerm: 0 } });
    expect(check('2026-10-29', '2026-10-30', m)).toMatchObject({
      ok: false,
      code: 'FREEZE_NOT_ALLOWED',
      message: FREEZE_NOT_ALLOWED_MESSAGE,
    });
  });

  it('blocks a past start or a start outside the term', () => {
    expect(check('2026-10-28', '2026-10-30')).toMatchObject({
      field: 'startDate',
      code: 'FREEZE_DATES_INVALID',
    });
    expect(check('2026-11-01', '2026-11-02')).toMatchObject({
      field: 'startDate',
      message: 'The freeze must start within the membership term',
    });
    const pending = membership({ startDate: '2026-11-05', endDate: '2026-12-04' });
    expect(check('2026-10-30', '2026-10-31', pending)).toMatchObject({
      code: 'FREEZE_DATES_INVALID',
    });
  });

  it('needs an end on or after the start', () => {
    expect(check('2026-10-30', '2026-10-29')).toMatchObject({
      field: 'endDate',
      code: null,
      message: 'The end date must be on or after the start date',
    });
    expect(check('', '2026-10-29')).toMatchObject({ field: 'startDate' });
  });
});
