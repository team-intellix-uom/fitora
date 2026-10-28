import { apiClient } from '@/lib/api/client';
import { isApiError, type ApiError } from '@/lib/api/errors';
import type { PageResponse } from '@/lib/api/types';
import { tokenStore } from '@/lib/auth';
import { createMockUser } from '@/lib/auth/mockAuth';
import { branchStore } from '@/lib/branch/branchStore';
import {
  ATLAS_COLOMBO_BRANCH_ID,
  ATLAS_NUGEGODA_BRANCH_ID,
  PULSE_KANDY_BRANCH_ID,
  PULSE_TENANT_ID,
  setMockTenant,
} from '@/mocks/db';

import { addDays, termEndDate, todayBusinessDate } from './lib/dates';
import { EXPIRING_CSV_HEADER, MOCK_MEMBERS, MOCK_PLANS } from './mocks';
import type {
  ExpiringMembership,
  MemberMemberships,
  Membership,
  MembershipEvent,
  MembershipPlan,
  MembershipStatusSummary,
  MembershipTransaction,
  PlanCategory,
  PlanRequest,
  PricePreview,
  SellMembershipRequest,
} from './types';

/** Contract tests: the mocks must behave as docs/api/memberships.md says. */

const M = MOCK_MEMBERS;
const P = MOCK_PLANS;
const today = () => todayBusinessDate();

async function get<T>(url: string, params?: Record<string, unknown>) {
  const { data } = await apiClient.get<T>(url, { params });
  return data;
}

async function post<T>(url: string, body?: unknown) {
  const { data, status } = await apiClient.post<T>(url, body);
  return { data, status };
}

async function apiErrorOf(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    if (isApiError(error)) return error;
    throw error;
  }
  throw new Error('expected the request to fail');
}

const membershipsOf = (memberId: string) =>
  get<MemberMemberships>(`/members/${memberId}/memberships`);

async function currentOf(memberId: string): Promise<Membership> {
  const { current } = await membershipsOf(memberId);
  if (!current) throw new Error(`no current membership for ${memberId}`);
  return current;
}

const sell = (body: Partial<SellMembershipRequest>) =>
  post<Membership>('/memberships', {
    discountPercent: 0,
    startDate: today(),
    ...body,
  });

const expiring = (params: Record<string, unknown>) =>
  get<PageResponse<ExpiringMembership>>('/memberships/expiring', { size: 100, ...params });

const validPlan = (overrides: Partial<PlanRequest> = {}): PlanRequest => ({
  name: 'Weekend Warrior',
  categoryId: '99999999-0000-0000-0001-000000000001',
  description: null,
  durationValue: 4,
  durationUnit: 'WEEKS',
  price: 6000,
  taxRatePercent: 0,
  maxDiscountPercent: 0,
  freezeAllowed: false,
  maxFreezeDaysPerTerm: 0,
  includesClasses: false,
  access: { scope: 'ALL_BRANCHES', branchIds: [], timeWindows: [] },
  ...overrides,
});

beforeEach(() => {
  tokenStore.set(`mock.${createMockUser('OWNER').id}`);
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('memberships mocks: plans', () => {
  it('lists active plans by default and archived ones on request', async () => {
    const active = await get<PageResponse<MembershipPlan>>('/membership-plans');
    expect(active.content.every((p) => p.status === 'ACTIVE')).toBe(true);
    expect(active.content.map((p) => p.id)).not.toContain(P.summerShred);

    const all = await get<PageResponse<MembershipPlan>>('/membership-plans', { status: 'ALL' });
    expect(all.content.map((p) => p.id)).toContain(P.summerShred);
    const first = all.content[0];
    expect(typeof first?.categoryName).toBe('string');
    expect(Array.isArray(first?.access.branchIds)).toBe(true);
    expect(first?.access.timeWindows).toEqual(expect.any(Array) as unknown);
  });

  it('lists categories with active plan counts', async () => {
    const categories = await get<PlanCategory[]>('/membership-plan-categories');
    expect(categories.map((c) => c.name)).toEqual(['Gym only', 'Gym + classes', 'Student']);
    expect(categories.find((c) => c.name === 'Gym + classes')?.planCount).toBe(2);
  });

  it('sells only the plans valid at the branch', async () => {
    const colombo = await get<MembershipPlan[]>('/membership-plans/for-sale', {
      branchId: ATLAS_COLOMBO_BRANCH_ID,
    });
    const nugegoda = await get<MembershipPlan[]>('/membership-plans/for-sale', {
      branchId: ATLAS_NUGEGODA_BRANCH_ID,
    });
    expect(colombo.map((p) => p.id)).toContain(P.studentMonthly);
    expect(colombo.map((p) => p.id)).not.toContain(P.offPeakMonthly);
    expect(nugegoda.map((p) => p.id)).toContain(P.offPeakMonthly);
    expect(nugegoda.map((p) => p.id)).not.toContain(P.studentMonthly);
  });

  it('previews the price with HALF_UP maths and blocks discounts above the max', async () => {
    const preview = await get<PricePreview>(`/membership-plans/${P.annualPlatinum}/price-preview`, {
      discountPercent: 10,
    });
    expect(preview).toEqual({
      planId: P.annualPlatinum,
      discountPercent: 10,
      subtotal: 120000,
      discountAmount: 12000,
      taxableAmount: 108000,
      taxRatePercent: 18,
      taxAmount: 19440,
      total: 127440,
    });

    const error = await apiErrorOf(
      get(`/membership-plans/${P.monthlyGold}/price-preview`, { discountPercent: 10.01 }),
    );
    expect(error).toMatchObject({ status: 422, code: 'DISCOUNT_ABOVE_MAX' });
  });

  it('creates, edits, archives and restores a plan', async () => {
    const created = await post<MembershipPlan>('/membership-plans', validPlan());
    expect(created.status).toBe(201);
    expect(created.data).toMatchObject({ status: 'ACTIVE', categoryName: 'Gym only' });

    const { data: edited } = await apiClient.put<MembershipPlan>(
      `/membership-plans/${created.data.id}`,
      validPlan({ price: 6500 }),
    );
    expect(edited.price).toBe(6500);

    const archived = await post<MembershipPlan>(`/membership-plans/${created.data.id}/archive`);
    expect(archived.data.status).toBe('ARCHIVED');
    const editArchived = await apiErrorOf(
      apiClient.put(`/membership-plans/${created.data.id}`, validPlan()),
    );
    expect(editArchived).toMatchObject({ status: 422, code: 'PLAN_ARCHIVED' });

    const restored = await post<MembershipPlan>(`/membership-plans/${created.data.id}/restore`);
    expect(restored.data.status).toBe('ACTIVE');
  });

  it('validates access rules and time windows with field paths', async () => {
    const error = await apiErrorOf(
      post(
        '/membership-plans',
        validPlan({
          freezeAllowed: true,
          maxFreezeDaysPerTerm: 0,
          access: {
            scope: 'SELECTED_BRANCHES',
            branchIds: [],
            timeWindows: [{ dayOfWeek: 'MONDAY', start: '16:00', end: '06:00' }],
          },
        }),
      ),
    );
    expect(error.status).toBe(400);
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(error.fieldErrors.map((f) => f.field)).toEqual(
      expect.arrayContaining([
        'maxFreezeDaysPerTerm',
        'access.branchIds',
        'access.timeWindows[0].end',
      ]),
    );
  });

  it('rejects a duplicate plan name with 409 PLAN_NAME_TAKEN', async () => {
    const error = await apiErrorOf(post('/membership-plans', validPlan({ name: 'monthly gold' })));
    expect(error).toMatchObject({ status: 409, code: 'PLAN_NAME_TAKEN' });
  });
});

describe('memberships mocks: selling', () => {
  it('sells a membership that starts today, with a billing invoice', async () => {
    const { data, status } = await sell({
      memberId: M.isuru,
      planId: P.monthlyGold,
      discountPercent: 10,
    });
    expect(status).toBe(201);
    expect(data).toMatchObject({
      status: 'ACTIVE',
      startDate: today(),
      endDate: termEndDate(today(), 1, 'MONTHS'),
      pricing: { subtotal: 15000, discountAmount: 1500, total: 13500 },
      balanceDue: 13500,
      branchId: ATLAS_COLOMBO_BRANCH_ID,
      renewedFromId: null,
    });
    expect(data.invoiceId).toEqual(expect.any(String));

    const { data: invoice } = await apiClient.get<{ total: number; balanceDue: number }>(
      `/invoices/${data.invoiceId}`,
    );
    expect(invoice).toMatchObject({ total: 13500, balanceDue: 13500 });
  });

  it('makes a future sale PENDING', async () => {
    const { data } = await sell({
      memberId: M.isuru,
      planId: P.dayPass,
      startDate: addDays(today(), 3),
    });
    expect(data).toMatchObject({ status: 'PENDING', daysLeft: null });
  });

  it.each([
    [
      'START_DATE_IN_PAST',
      422,
      { memberId: M.isuru, planId: P.monthlyGold, startDate: addDays(todayBusinessDate(), -1) },
    ],
    ['DISCOUNT_ABOVE_MAX', 422, { memberId: M.isuru, planId: P.monthlyGold, discountPercent: 11 }],
    ['MEMBER_ARCHIVED', 422, { memberId: M.hiruni, planId: P.monthlyGold }],
    ['OVERLAPPING_MEMBERSHIP', 409, { memberId: M.piumi, planId: P.monthlyGold }],
    ['PLAN_ARCHIVED', 422, { memberId: M.isuru, planId: P.summerShred }],
    ['PLAN_NOT_AVAILABLE_AT_BRANCH', 422, { memberId: M.isuru, planId: P.offPeakMonthly }],
    [
      'MEMBER_NOT_FOUND',
      404,
      { memberId: '00000000-0000-0000-0000-00000000dead', planId: P.dayPass },
    ],
    ['PLAN_NOT_FOUND', 404, { memberId: M.isuru, planId: '00000000-0000-0000-0000-00000000dead' }],
  ] as const)('rejects with %s', async (code, status, body) => {
    const error = await apiErrorOf(sell(body));
    expect(error).toMatchObject({ status, code });
  });

  it('needs a branch', async () => {
    branchStore.set(null);
    const error = await apiErrorOf(sell({ memberId: M.isuru, planId: P.dayPass }));
    expect(error).toMatchObject({ status: 400, code: 'BRANCH_REQUIRED' });
  });

  it('reports missing fields as VALIDATION_FAILED', async () => {
    const error = await apiErrorOf(post('/memberships', { discountPercent: 101 }));
    expect(error.status).toBe(400);
    expect(error.fieldErrors.map((f) => f.field).sort()).toEqual([
      'discountPercent',
      'memberId',
      'planId',
      'startDate',
    ]);
  });
});

describe('memberships mocks: lifecycle', () => {
  it('renews from the day after the end date and links both memberships', async () => {
    const old = await currentOf(M.piumi);
    const { data: renewal, status } = await post<Membership>(`/memberships/${old.id}/renew`, {});
    expect(status).toBe(201);
    expect(renewal).toMatchObject({
      startDate: addDays(old.endDate, 1),
      renewedFromId: old.id,
      status: 'PENDING',
    });
    const { data: after } = await apiClient.get<Membership>(`/memberships/${old.id}`);
    expect(after.renewalId).toBe(renewal.id);

    const again = await apiErrorOf(post(`/memberships/${old.id}/renew`, {}));
    expect(again).toMatchObject({ status: 409, code: 'INVALID_STATUS_TRANSITION' });
  });

  it('freezes within the plan limit and pushes the end date back', async () => {
    const before = await currentOf(M.sanduni);
    expect(before).toMatchObject({ remainingFreezeDays: 14, currentFreeze: null });

    const { data } = await post<Membership>(`/memberships/${before.id}/freeze`, {
      startDate: today(),
      endDate: addDays(today(), 6),
      reason: 'Travelling',
    });
    expect(data).toMatchObject({
      status: 'FROZEN',
      endDate: addDays(before.endDate, 7),
      totalFrozenDays: 7,
      remainingFreezeDays: 7,
      currentFreeze: { days: 7, reason: 'Travelling', unfrozenAt: null },
    });
  });

  it('enforces the freeze limit, freeze rules and freeze dates', async () => {
    const sanduni = await currentOf(M.sanduni);
    const tooLong = await apiErrorOf(
      post(`/memberships/${sanduni.id}/freeze`, {
        startDate: today(),
        endDate: addDays(today(), 14),
        reason: 'Surgery',
      }),
    );
    expect(tooLong).toMatchObject({ status: 422, code: 'FREEZE_LIMIT_EXCEEDED' });

    const past = await apiErrorOf(
      post(`/memberships/${sanduni.id}/freeze`, {
        startDate: addDays(today(), -1),
        endDate: today(),
        reason: 'Late',
      }),
    );
    expect(past).toMatchObject({ status: 422, code: 'FREEZE_DATES_INVALID' });

    const { data: dayPass } = await sell({ memberId: M.isuru, planId: P.dayPass });
    const notAllowed = await apiErrorOf(
      post(`/memberships/${dayPass.id}/freeze`, {
        startDate: today(),
        endDate: today(),
        reason: 'Ill',
      }),
    );
    expect(notAllowed).toMatchObject({ status: 422, code: 'FREEZE_NOT_ALLOWED' });

    const chathura = await currentOf(M.chathura);
    expect(chathura).toMatchObject({ status: 'FROZEN', remainingFreezeDays: 0 });
    const twice = await apiErrorOf(
      post(`/memberships/${chathura.id}/freeze`, {
        startDate: today(),
        endDate: today(),
        reason: 'Again',
      }),
    );
    expect(twice).toMatchObject({ status: 409, code: 'INVALID_STATUS_TRANSITION' });
  });

  it('unfreezes and gives the unused days back', async () => {
    const frozen = await currentOf(M.chathura);
    const unused = 5; // the seeded freeze runs from today − 2 to today + 4
    const { data } = await post<Membership>(`/memberships/${frozen.id}/unfreeze`);
    expect(data).toMatchObject({
      status: 'ACTIVE',
      endDate: addDays(frozen.endDate, -unused),
      totalFrozenDays: 2,
      remainingFreezeDays: 5,
      currentFreeze: null,
    });

    const again = await apiErrorOf(post(`/memberships/${frozen.id}/unfreeze`));
    expect(again).toMatchObject({ status: 409, code: 'INVALID_STATUS_TRANSITION' });
  });

  it('cancels with a reason, once', async () => {
    const current = await currentOf(M.sanduni);
    const noReason = await apiErrorOf(post(`/memberships/${current.id}/cancel`, { reason: ' ' }));
    expect(noReason).toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });

    const { data } = await post<Membership>(`/memberships/${current.id}/cancel`, {
      reason: 'Moving abroad',
    });
    expect(data).toMatchObject({ status: 'CANCELLED', cancelReason: 'Moving abroad' });

    const again = await apiErrorOf(post(`/memberships/${current.id}/cancel`, { reason: 'x' }));
    expect(again).toMatchObject({ status: 409, code: 'INVALID_STATUS_TRANSITION' });
  });
});

describe('memberships mocks: member views', () => {
  it('returns the current membership and every past one', async () => {
    const { current, memberships } = await membershipsOf(M.dinesh);
    expect(current).toMatchObject({ status: 'ACTIVE', totalFrozenDays: 10 });
    expect(current?.freezes).toHaveLength(1);
    expect(memberships).toHaveLength(1);

    const isuru = await membershipsOf(M.isuru);
    expect(isuru.current).toBeNull();
    expect(isuru.memberships[0]?.status).toBe('EXPIRED');
  });

  it('summarises the status for badges', async () => {
    const pending = await get<MembershipStatusSummary>(`/members/${M.lahiru}/membership-status`);
    expect(pending).toMatchObject({ status: 'PENDING', daysLeft: null, expiringSoon: false });

    const soon = await get<MembershipStatusSummary>(`/members/${M.piumi}/membership-status`);
    expect(soon).toMatchObject({ status: 'ACTIVE', expiringSoon: true });

    const cancelled = await get<MembershipStatusSummary>(`/members/${M.nuwan}/membership-status`);
    expect(cancelled.status).toBe('CANCELLED');
  });

  it('pages history (newest first) and transactions', async () => {
    const history = await get<PageResponse<MembershipEvent>>(
      `/members/${M.dinesh}/membership-history`,
    );
    expect(history.content.map((e) => e.type)).toEqual(['FROZEN', 'SOLD']);

    const tx = await get<PageResponse<MembershipTransaction>>(
      `/members/${M.dinesh}/membership-transactions`,
    );
    expect(tx.content[0]).toMatchObject({
      type: 'SALE',
      planName: 'Annual Platinum',
      subtotal: 120000,
      discountAmount: 12000,
      taxAmount: 19440,
      total: 127440,
    });
  });

  it('returns 404 MEMBER_NOT_FOUND for an unknown member', async () => {
    const error = await apiErrorOf(membershipsOf('00000000-0000-0000-0000-00000000dead'));
    expect(error).toMatchObject({ status: 404, code: 'MEMBER_NOT_FOUND' });
  });
});

describe('memberships mocks: expiring', () => {
  it('buckets by days, sorted by end date, without renewed or pending ones', async () => {
    const week = await expiring({ days: 7 });
    const names = (rows: ExpiringMembership[]) => rows.map((r) => r.member.fullName);
    expect(names(week.content)).toContain('Piumi Herath');
    expect(names(week.content)).not.toContain('Nadeesha Fernando');
    expect(names(week.content)).not.toContain('Ishara Rajapaksha'); // already renewed

    const fortnight = await expiring({ days: 14 });
    expect(names(fortnight.content)).toContain('Nadeesha Fernando');

    const month = await expiring({ days: 30 });
    expect(names(month.content)).toEqual(
      expect.arrayContaining(['Sanduni Ekanayake', 'Chathura Silva']),
    );
    expect(names(month.content)).not.toContain('Lahiru Wijesinghe');
    const ends = month.content.map((r) => r.endDate);
    expect(ends).toEqual([...ends].sort());
    expect(month.content.every((r) => r.daysLeft >= 0 && r.daysLeft <= 30)).toBe(true);
  });

  it('filters by branch and search', async () => {
    const nugegoda = await expiring({ days: 30, branchId: ATLAS_NUGEGODA_BRANCH_ID });
    expect(nugegoda.content.every((r) => r.branchId === ATLAS_NUGEGODA_BRANCH_ID)).toBe(true);
    expect(nugegoda.content.map((r) => r.member.fullName)).toEqual(['Chathura Silva']);

    const byNumber = await expiring({ days: 30, search: 'MEM-000035' });
    expect(byNumber.content.map((r) => r.member.fullName)).toEqual(['Piumi Herath']);

    const foreign = await apiErrorOf(expiring({ branchId: PULSE_KANDY_BRANCH_ID }));
    expect(foreign).toMatchObject({ status: 404, code: 'BRANCH_NOT_FOUND' });
  });

  it('exports the same rows as CSV', async () => {
    const { data, headers } = await apiClient.get<string>('/memberships/expiring.csv', {
      params: { days: 30 },
      responseType: 'text',
    });
    expect(String(headers['content-type'])).toContain('text/csv');
    const lines = data.trim().split('\n');
    expect(lines[0]).toBe(EXPIRING_CSV_HEADER);
    const rows = await expiring({ days: 30 });
    expect(lines).toHaveLength(rows.totalElements + 1);
    expect(lines[1]).toMatch(/^MEM-\d{6},/);
  });
});

describe('memberships mocks: tenants', () => {
  it("never shows another tenant's plans or memberships", async () => {
    const atlasMembership = await currentOf(M.piumi);
    setMockTenant(PULSE_TENANT_ID);
    branchStore.set(PULSE_KANDY_BRANCH_ID);

    const plans = await get<PageResponse<MembershipPlan>>('/membership-plans');
    expect(plans.content.map((p) => p.name).sort()).toEqual(['Studio Monthly', 'Studio Quarterly']);

    const error = await apiErrorOf(get(`/memberships/${atlasMembership.id}`));
    expect(error).toMatchObject({ status: 404, code: 'MEMBERSHIP_NOT_FOUND' });

    const pulse = await expiring({ days: 30 });
    expect(pulse.content.map((r) => r.member.fullName)).toEqual(['Sameera Gunawardena']);
  });
});
