import { http, HttpResponse, type HttpHandler } from 'msw';

import type { FieldError, UUID } from '@/lib/api/types';
import { readMockRole } from '@/lib/auth/mockAuth';
import {
  ATLAS_COLOMBO_BRANCH_ID,
  ATLAS_NUGEGODA_BRANCH_ID,
  ATLAS_TENANT_ID,
  PULSE_KANDY_BRANCH_ID,
  PULSE_TENANT_ID,
  apiUrl,
  branchFromRequest,
  branchesOf,
  businessRule,
  currentTenantId,
  db,
  notFound,
  onMockDbReset,
  paginate,
  problem,
  validationError,
} from '@/mocks/db';

import {
  addDays,
  daysBetween,
  inclusiveDays,
  isBusinessDate,
  termEndDate,
  todayBusinessDate,
} from './lib/dates';
import { computePricing, hasTwoDecimals } from './lib/pricing';
import {
  ACCESS_SCOPES,
  DAYS_OF_WEEK,
  DURATION_UNITS,
  type AccessRules,
  type ExpiringMembership,
  type FreezePeriod,
  type MemberMemberships,
  type MemberRef,
  type Membership,
  type MembershipEvent,
  type MembershipEventType,
  type MembershipPlan,
  type MembershipStatus,
  type MembershipStatusSummary,
  type MembershipTransaction,
  type PlanCategory,
  type PlanSnapshot,
  type PricePreview,
} from './types';

/**
 * MSW handlers for the Membership API, picked up by src/mocks/registry.ts.
 * CONTRACT: keep paths, shapes, status codes and error codes matching
 * docs/api/memberships.md (including its "Known mock-only limitations").
 *
 * Seed dates are relative to today, so the expiring list always has rows in the
 * 7, 14 and 30 day windows. Status is derived from the dates on every read, the
 * way the backend's daily job keeps it.
 */

// ---------------------------------------------------------------------------
// Members (mirror the members mocks' seed: same ids, numbers, names, phones)
// ---------------------------------------------------------------------------

interface StoredMember extends MemberRef {
  tenantId: UUID;
  phone: string | null;
  archived: boolean;
}

/** Seeded member ids (the same as the members and billing mocks), for tests. */
export const MOCK_MEMBERS = {
  dinesh: '22222222-0000-0000-0000-000000000001',
  piumi: '33333333-0000-0000-0001-000000000001',
  chathura: '33333333-0000-0000-0001-000000000002',
  sanduni: '33333333-0000-0000-0001-000000000003',
  lahiru: '33333333-0000-0000-0001-000000000006',
  nadeesha: '33333333-0000-0000-0001-000000000007',
  isuru: '33333333-0000-0000-0001-000000000008',
  hiruni: '33333333-0000-0000-0001-000000000009', // ARCHIVED in the members mocks
  nuwan: '33333333-0000-0000-0001-000000000010',
  ishara: '33333333-0000-0000-0001-000000000011',
  sameera: '33333333-0000-0000-0002-000000000040',
  dilhani: '33333333-0000-0000-0002-000000000041',
} as const;

function seedMembers(): StoredMember[] {
  const m = (
    tenantId: UUID,
    id: UUID,
    memberNumber: string,
    fullName: string,
    phone: string,
    archived = false,
  ): StoredMember => ({ tenantId, id, memberNumber, fullName, phone, archived });
  const A = ATLAS_TENANT_ID;
  const M = MOCK_MEMBERS;
  return [
    m(A, M.dinesh, 'MEM-000036', 'Dinesh Perera', '+94771000000'),
    m(A, M.piumi, 'MEM-000035', 'Piumi Herath', '+94771104729'),
    m(A, M.chathura, 'MEM-000034', 'Chathura Silva', '+94771209458'),
    m(A, M.sanduni, 'MEM-000033', 'Sanduni Ekanayake', '+94771314187'),
    m(A, M.lahiru, 'MEM-000030', 'Lahiru Wijesinghe', '+94771628374'),
    m(A, M.nadeesha, 'MEM-000029', 'Nadeesha Fernando', '+94771733103'),
    m(A, M.isuru, 'MEM-000028', 'Isuru Dissanayake', '+94771837832'),
    m(A, M.hiruni, 'MEM-000027', 'Hiruni Jayawardena', '+94771942561', true),
    m(A, M.nuwan, 'MEM-000026', 'Nuwan Senanayake', '+94772047290'),
    m(A, M.ishara, 'MEM-000025', 'Ishara Rajapaksha', '+94772152019'),
    m(PULSE_TENANT_ID, M.sameera, 'MEM-000004', 'Sameera Gunawardena', '+94775189160'),
    m(PULSE_TENANT_ID, M.dilhani, 'MEM-000003', 'Dilhani Bandara', '+94775293889'),
  ];
}

// ---------------------------------------------------------------------------
// Stored shapes
// ---------------------------------------------------------------------------

interface StoredCategory {
  tenantId: UUID;
  id: UUID;
  name: string;
  description: string | null;
  sortOrder: number;
}

interface StoredPlan extends Omit<MembershipPlan, 'categoryName'> {
  tenantId: UUID;
}

interface StoredMembership {
  tenantId: UUID;
  id: UUID;
  member: StoredMember;
  plan: PlanSnapshot;
  branchId: UUID;
  startDate: string;
  endDate: string;
  freezes: FreezePeriod[];
  pricing: PricePreview;
  invoiceId: UUID | null;
  invoiceNumber: string | null;
  /** Amount due at sale time; member views read the live one from billing. */
  balanceDue: number;
  renewedFromId: UUID | null;
  renewalId: UUID | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
}

interface StoredEvent extends MembershipEvent {
  tenantId: UUID;
  memberId: UUID;
}

interface StoredTransaction extends MembershipTransaction {
  tenantId: UUID;
  memberId: UUID;
}

interface State {
  members: StoredMember[];
  categories: StoredCategory[];
  plans: StoredPlan[];
  memberships: StoredMembership[];
  events: StoredEvent[];
  transactions: StoredTransaction[];
}

/** Fixed ids for seeded plans and categories, for tests. */
export const MOCK_PLANS = {
  monthlyGold: '88888888-0000-0000-0001-000000000001',
  quarterlySilver: '88888888-0000-0000-0001-000000000002',
  annualPlatinum: '88888888-0000-0000-0001-000000000003',
  studentMonthly: '88888888-0000-0000-0001-000000000004',
  dayPass: '88888888-0000-0000-0001-000000000005',
  offPeakMonthly: '88888888-0000-0000-0001-000000000006',
  summerShred: '88888888-0000-0000-0001-000000000007', // ARCHIVED
  studioMonthly: '88888888-0000-0000-0002-000000000001',
  studioQuarterly: '88888888-0000-0000-0002-000000000002',
} as const;

export const MOCK_CATEGORIES = {
  gym: '99999999-0000-0000-0001-000000000001',
  combo: '99999999-0000-0000-0001-000000000002',
  student: '99999999-0000-0000-0001-000000000003',
  studio: '99999999-0000-0000-0002-000000000001',
} as const;

const SEED_INSTANT = '2026-09-01T04:30:00.000Z';
const ALL_BRANCHES: AccessRules = { scope: 'ALL_BRANCHES', branchIds: [], timeWindows: [] };
const STAFF_NAME = { OWNER: 'Nimal Perera', RECEPTIONIST: 'Dilini Fernando' } as const;

function seedCategories(): StoredCategory[] {
  const c = (tenantId: UUID, id: UUID, name: string, sortOrder: number, description: string) => ({
    tenantId,
    id,
    name,
    sortOrder,
    description,
  });
  return [
    c(ATLAS_TENANT_ID, MOCK_CATEGORIES.gym, 'Gym only', 1, 'Gym floor access'),
    c(ATLAS_TENANT_ID, MOCK_CATEGORIES.combo, 'Gym + classes', 2, 'Gym floor and group classes'),
    c(ATLAS_TENANT_ID, MOCK_CATEGORIES.student, 'Student', 3, 'Valid student ID required'),
    c(PULSE_TENANT_ID, MOCK_CATEGORIES.studio, 'Studio', 1, 'Studio classes and open gym'),
  ];
}

type PlanSeed = Omit<StoredPlan, 'tenantId' | 'status' | 'createdAt' | 'updatedAt'> &
  Partial<Pick<StoredPlan, 'status'>>;

function seedPlans(): StoredPlan[] {
  const plan = (tenantId: UUID, p: PlanSeed): StoredPlan => ({
    tenantId,
    status: 'ACTIVE',
    createdAt: SEED_INSTANT,
    updatedAt: SEED_INSTANT,
    ...p,
  });
  const weekdays = (start: string, end: string) =>
    DAYS_OF_WEEK.slice(0, 5).map((dayOfWeek) => ({ dayOfWeek, start, end }));
  const base = {
    taxRatePercent: 0,
    maxDiscountPercent: 0,
    freezeAllowed: false,
    maxFreezeDaysPerTerm: 0,
    includesClasses: false,
    access: ALL_BRANCHES,
  };
  const A = ATLAS_TENANT_ID;
  const P = MOCK_PLANS;
  const C = MOCK_CATEGORIES;
  return [
    plan(A, {
      ...base,
      id: P.monthlyGold,
      name: 'Monthly Gold',
      categoryId: C.combo,
      description: 'Gym floor and every group class at both branches.',
      durationValue: 1,
      durationUnit: 'MONTHS',
      price: 15000,
      maxDiscountPercent: 10,
      freezeAllowed: true,
      maxFreezeDaysPerTerm: 14,
      includesClasses: true,
    }),
    plan(A, {
      ...base,
      id: P.quarterlySilver,
      name: 'Quarterly Silver',
      categoryId: C.gym,
      description: 'Three months of gym floor access at both branches.',
      durationValue: 3,
      durationUnit: 'MONTHS',
      price: 36000,
      maxDiscountPercent: 15,
      freezeAllowed: true,
      maxFreezeDaysPerTerm: 21,
    }),
    plan(A, {
      ...base,
      id: P.annualPlatinum,
      name: 'Annual Platinum',
      categoryId: C.combo,
      description: 'A full year with classes, priced with VAT.',
      durationValue: 1,
      durationUnit: 'YEARS',
      price: 120000,
      taxRatePercent: 18,
      maxDiscountPercent: 20,
      freezeAllowed: true,
      maxFreezeDaysPerTerm: 60,
      includesClasses: true,
    }),
    plan(A, {
      ...base,
      id: P.studentMonthly,
      name: 'Student Monthly',
      categoryId: C.student,
      description: 'Off-peak weekday access at Colombo.',
      durationValue: 1,
      durationUnit: 'MONTHS',
      price: 8000,
      access: {
        scope: 'SELECTED_BRANCHES',
        branchIds: [ATLAS_COLOMBO_BRANCH_ID],
        timeWindows: weekdays('06:00', '16:00'),
      },
    }),
    plan(A, {
      ...base,
      id: P.dayPass,
      name: 'Day Pass',
      categoryId: C.gym,
      description: 'One day of gym floor access.',
      durationValue: 1,
      durationUnit: 'DAYS',
      price: 1500,
    }),
    plan(A, {
      ...base,
      id: P.offPeakMonthly,
      name: 'Off-Peak Monthly',
      categoryId: C.gym,
      description: 'Weekday daytime and Saturday afternoon access at Nugegoda.',
      durationValue: 1,
      durationUnit: 'MONTHS',
      price: 9500,
      maxDiscountPercent: 5,
      freezeAllowed: true,
      maxFreezeDaysPerTerm: 7,
      access: {
        scope: 'SELECTED_BRANCHES',
        branchIds: [ATLAS_NUGEGODA_BRANCH_ID],
        timeWindows: [
          ...weekdays('10:00', '16:00'),
          { dayOfWeek: 'SATURDAY', start: '13:00', end: '18:00' },
        ],
      },
    }),
    plan(A, {
      ...base,
      id: P.summerShred,
      name: 'Summer Shred 6 Weeks',
      categoryId: C.combo,
      description: 'Seasonal programme; no longer sold.',
      durationValue: 6,
      durationUnit: 'WEEKS',
      price: 18000,
      includesClasses: true,
      status: 'ARCHIVED',
    }),
    plan(PULSE_TENANT_ID, {
      ...base,
      id: P.studioMonthly,
      name: 'Studio Monthly',
      categoryId: C.studio,
      description: 'Unlimited studio classes.',
      durationValue: 1,
      durationUnit: 'MONTHS',
      price: 9000,
      maxDiscountPercent: 10,
      freezeAllowed: true,
      maxFreezeDaysPerTerm: 10,
      includesClasses: true,
    }),
    plan(PULSE_TENANT_ID, {
      ...base,
      id: P.studioQuarterly,
      name: 'Studio Quarterly',
      categoryId: C.studio,
      description: 'Three months of unlimited studio classes.',
      durationValue: 3,
      durationUnit: 'MONTHS',
      price: 25000,
      maxDiscountPercent: 10,
      freezeAllowed: true,
      maxFreezeDaysPerTerm: 21,
      includesClasses: true,
    }),
  ];
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const state: State = {
  members: [],
  categories: [],
  plans: [],
  memberships: [],
  events: [],
  transactions: [],
};

function snapshotOf(plan: StoredPlan): PlanSnapshot {
  return {
    planId: plan.id,
    name: plan.name,
    categoryName: categoryName(plan.categoryId),
    durationValue: plan.durationValue,
    durationUnit: plan.durationUnit,
    price: plan.price,
    taxRatePercent: plan.taxRatePercent,
    maxDiscountPercent: plan.maxDiscountPercent,
    freezeAllowed: plan.freezeAllowed,
    maxFreezeDaysPerTerm: plan.maxFreezeDaysPerTerm,
    includesClasses: plan.includesClasses,
    access: structuredClone(plan.access),
  };
}

const instantOf = (date: string) => `${date}T04:30:00.000Z`; // 10:00 in Colombo

function addEvent(
  m: StoredMembership,
  type: MembershipEventType,
  occurredAt: string,
  actorName: string | null,
  details: string | null = null,
) {
  state.events.push({
    tenantId: m.tenantId,
    memberId: m.member.id,
    id: crypto.randomUUID(),
    membershipId: m.id,
    planName: m.plan.name,
    type,
    occurredAt,
    actorName,
    details,
  });
}

function addTransaction(m: StoredMembership, date: string) {
  state.transactions.push({
    tenantId: m.tenantId,
    memberId: m.member.id,
    id: crypto.randomUUID(),
    membershipId: m.id,
    type: m.renewedFromId ? 'RENEWAL' : 'SALE',
    date,
    planName: m.plan.name,
    invoiceId: m.invoiceId,
    invoiceNumber: m.invoiceNumber,
    subtotal: m.pricing.subtotal,
    discountAmount: m.pricing.discountAmount,
    taxAmount: m.pricing.taxAmount,
    total: m.pricing.total,
  });
}

interface NewMembership {
  member: StoredMember;
  plan: StoredPlan;
  branchId: UUID;
  startDate: string;
  discountPercent: number;
  invoice?: { id: UUID; number: string } | null;
  balanceDue?: number;
  renewedFrom?: StoredMembership | null;
  soldOn: string;
  actorName: string | null;
}

function createMembership(input: NewMembership): StoredMembership {
  const { plan, startDate } = input;
  const pricing = computePricing({
    planId: plan.id,
    price: plan.price,
    taxRatePercent: plan.taxRatePercent,
    discountPercent: input.discountPercent,
  });
  const m: StoredMembership = {
    tenantId: plan.tenantId,
    id: crypto.randomUUID(),
    member: input.member,
    plan: snapshotOf(plan),
    branchId: input.branchId,
    startDate,
    endDate: termEndDate(startDate, plan.durationValue, plan.durationUnit),
    freezes: [],
    pricing,
    invoiceId: input.invoice?.id ?? null,
    invoiceNumber: input.invoice?.number ?? null,
    balanceDue: input.balanceDue ?? pricing.total,
    renewedFromId: input.renewedFrom?.id ?? null,
    renewalId: null,
    cancelledAt: null,
    cancelReason: null,
    createdAt: instantOf(input.soldOn),
  };
  if (input.renewedFrom) input.renewedFrom.renewalId = m.id;
  state.memberships.push(m);
  addEvent(
    m,
    input.renewedFrom ? 'RENEWED' : 'SOLD',
    m.createdAt,
    input.actorName,
    `${startDate} to ${m.endDate}`,
  );
  addTransaction(m, input.soldOn);
  return m;
}

function addFreeze(m: StoredMembership, startDate: string, endDate: string, reason: string) {
  const days = inclusiveDays(startDate, endDate);
  const freeze: FreezePeriod = {
    id: crypto.randomUUID(),
    startDate,
    endDate,
    days,
    reason,
    createdAt: new Date().toISOString(),
    unfrozenAt: null,
  };
  m.freezes.push(freeze);
  m.endDate = addDays(m.endDate, days);
  return freeze;
}

function seed(): void {
  state.members = seedMembers();
  state.categories = seedCategories();
  state.plans = seedPlans();
  state.memberships = [];
  state.events = [];
  state.transactions = [];

  const T = todayBusinessDate();
  const member = (id: UUID) => state.members.find((x) => x.id === id)!;
  const plan = (id: UUID) => state.plans.find((x) => x.id === id)!;
  const M = MOCK_MEMBERS;
  const P = MOCK_PLANS;
  const COL = ATLAS_COLOMBO_BRANCH_ID;
  const NUG = ATLAS_NUGEGODA_BRANCH_ID;
  const sell = (
    memberId: UUID,
    planId: UUID,
    branchId: UUID,
    startOffset: number,
    extra: Partial<NewMembership> = {},
  ) => {
    const startDate = addDays(T, startOffset);
    return createMembership({
      member: member(memberId),
      plan: plan(planId),
      branchId,
      startDate,
      discountPercent: 0,
      balanceDue: 0,
      soldOn: startOffset > 0 ? addDays(T, -1) : startDate,
      actorName: STAFF_NAME.RECEPTIONIST,
      ...extra,
    });
  };

  // --- Atlas Fitness ----------------------------------------------------------
  // Expiring in about 0–3 days (7-day window), part paid.
  const piumi = sell(M.piumi, P.monthlyGold, COL, -27, { balanceDue: 5000 });
  addEvent(piumi, 'ACTIVATED', instantOf(piumi.startDate), null);

  // Expiring in about 8–11 days (14-day window), with a discount.
  sell(M.nadeesha, P.quarterlySilver, COL, -80, { discountPercent: 5, balanceDue: 7500 });

  // Expiring in about 21–24 days (30-day window).
  sell(M.sanduni, P.monthlyGold, COL, -6);

  // Long annual membership with a past freeze.
  const dinesh = sell(M.dinesh, P.annualPlatinum, COL, -120, {
    discountPercent: 10,
    actorName: STAFF_NAME.OWNER,
  });
  const past = addFreeze(dinesh, addDays(T, -60), addDays(T, -51), 'Travelling for work');
  addEvent(
    dinesh,
    'FROZEN',
    instantOf(addDays(T, -61)),
    STAFF_NAME.RECEPTIONIST,
    `${past.startDate} to ${past.endDate} · ${past.reason}`,
  );

  // FROZEN now, freeze limit used up (7 of 7 days).
  const chathura = sell(M.chathura, P.offPeakMonthly, NUG, -10);
  const running = addFreeze(chathura, addDays(T, -2), addDays(T, 4), 'Knee injury');
  addEvent(
    chathura,
    'FROZEN',
    instantOf(addDays(T, -3)),
    STAFF_NAME.RECEPTIONIST,
    `${running.startDate} to ${running.endDate} · ${running.reason}`,
  );

  // EXPIRED.
  const isuru = sell(M.isuru, P.monthlyGold, NUG, -50);
  addEvent(isuru, 'EXPIRED', instantOf(addDays(isuru.endDate, 1)), null);

  // PENDING (starts in 5 days).
  sell(M.lahiru, P.quarterlySilver, COL, 5);

  // CANCELLED.
  const nuwan = sell(M.nuwan, P.monthlyGold, COL, -15);
  nuwan.cancelledAt = instantOf(addDays(T, -5));
  nuwan.cancelReason = 'Moved to another city';
  addEvent(nuwan, 'CANCELLED', nuwan.cancelledAt, STAFF_NAME.OWNER, nuwan.cancelReason);

  // Expiring soon but already renewed (left out of the expiring list).
  const ishara = sell(M.ishara, P.quarterlySilver, NUG, -86);
  createMembership({
    member: member(M.ishara),
    plan: plan(P.quarterlySilver),
    branchId: NUG,
    startDate: addDays(ishara.endDate, 1),
    discountPercent: 0,
    balanceDue: 0,
    renewedFrom: ishara,
    soldOn: addDays(T, -2),
    actorName: STAFF_NAME.RECEPTIONIST,
  });

  // Archived member with an old, expired membership.
  sell(M.hiruni, P.monthlyGold, COL, -200);

  // --- Pulse Studio -----------------------------------------------------------
  sell(M.sameera, P.studioMonthly, PULSE_KANDY_BRANCH_ID, -25, { balanceDue: 9000 });
  sell(M.dilhani, P.studioQuarterly, PULSE_KANDY_BRANCH_ID, -30);
}

seed();
onMockDbReset(seed);

// ---------------------------------------------------------------------------
// Derived values
// ---------------------------------------------------------------------------

const mine = <T extends { tenantId: UUID }>(rows: T[]) =>
  rows.filter((r) => r.tenantId === currentTenantId());

function categoryName(id: UUID): string {
  return state.categories.find((c) => c.id === id)?.name ?? 'Uncategorised';
}

function branchName(id: UUID): string {
  return db.branches.find((b) => b.id === id)?.name ?? 'Unknown branch';
}

const freezeCovers = (f: FreezePeriod, date: string) => f.startDate <= date && date <= f.endDate;

function statusOf(m: StoredMembership, today = todayBusinessDate()): MembershipStatus {
  if (m.cancelledAt) return 'CANCELLED';
  if (today < m.startDate) return 'PENDING';
  if (today > m.endDate) return 'EXPIRED';
  if (m.freezes.some((f) => freezeCovers(f, today))) return 'FROZEN';
  return 'ACTIVE';
}

const isLive = (status: MembershipStatus) => status === 'ACTIVE' || status === 'FROZEN';

function currentFreezeOf(m: StoredMembership, today: string): FreezePeriod | null {
  if (m.cancelledAt) return null;
  return m.freezes.find((f) => f.endDate >= today) ?? null;
}

const totalFrozenDays = (m: StoredMembership) => m.freezes.reduce((t, f) => t + f.days, 0);

function toMembership(m: StoredMembership, balanceDue = m.balanceDue): Membership {
  const today = todayBusinessDate();
  const status = statusOf(m, today);
  const frozen = totalFrozenDays(m);
  return {
    id: m.id,
    member: { id: m.member.id, memberNumber: m.member.memberNumber, fullName: m.member.fullName },
    plan: structuredClone(m.plan),
    branchId: m.branchId,
    branchName: branchName(m.branchId),
    startDate: m.startDate,
    endDate: m.endDate,
    status,
    daysLeft: isLive(status) ? daysBetween(today, m.endDate) : null,
    totalFrozenDays: frozen,
    remainingFreezeDays: Math.max(0, m.plan.maxFreezeDaysPerTerm - frozen),
    currentFreeze: currentFreezeOf(m, today),
    freezes: structuredClone(m.freezes),
    pricing: { ...m.pricing },
    invoiceId: m.invoiceId,
    invoiceNumber: m.invoiceNumber,
    balanceDue,
    renewedFromId: m.renewedFromId,
    renewalId: m.renewalId,
    cancelledAt: m.cancelledAt,
    cancelReason: m.cancelReason,
    createdAt: m.createdAt,
  };
}

function toPlan(p: StoredPlan): MembershipPlan {
  const { tenantId: _tenantId, ...rest } = p;
  return { ...structuredClone(rest), categoryName: categoryName(p.categoryId) };
}

function toCategory(c: StoredCategory): PlanCategory {
  const { tenantId: _tenantId, ...rest } = c;
  return {
    ...rest,
    planCount: mine(state.plans).filter((p) => p.categoryId === c.id && p.status === 'ACTIVE')
      .length,
  };
}

const planAvailableAt = (p: { access: AccessRules }, branchId: UUID) =>
  p.access.scope === 'ALL_BRANCHES' || p.access.branchIds.includes(branchId);

const blocking = (m: StoredMembership, today: string) => {
  const status = statusOf(m, today);
  return status !== 'CANCELLED' && status !== 'EXPIRED';
};

/** Another non-cancelled, non-expired membership of the member overlapping [start, end]. */
function overlaps(memberId: UUID, start: string, end: string, ignoreId?: UUID) {
  const today = todayBusinessDate();
  return mine(state.memberships).some(
    (m) =>
      m.member.id === memberId &&
      m.id !== ignoreId &&
      blocking(m, today) &&
      m.startDate <= end &&
      start <= m.endDate,
  );
}

// ---------------------------------------------------------------------------
// Request helpers
// ---------------------------------------------------------------------------

const query = (request: Request) => new URL(request.url).searchParams;

function matches(search: string | null, ...values: (string | null)[]): boolean {
  if (!search) return true;
  const needle = search.trim().toLowerCase();
  return values.some((v) => v?.toLowerCase().includes(needle));
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = (await request.json()) as unknown;
    return typeof body === 'object' && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

const fe = (field: string, message: string, code = 'INVALID'): FieldError => ({
  field,
  message,
  code,
});

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isInt = (v: unknown): v is number => Number.isInteger(v);
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** `branchId` query param: undefined = every branch; a foreign branch -> 404. */
function branchFilter(
  request: Request,
): { ok: true; branchId: UUID | undefined } | { ok: false; response: Response } {
  const branchId = query(request).get('branchId');
  if (!branchId) return { ok: true, branchId: undefined };
  if (!branchesOf(currentTenantId()).some((b) => b.id === branchId)) {
    return { ok: false, response: notFound('BRANCH_NOT_FOUND', 'Branch not found') };
  }
  return { ok: true, branchId };
}

const branchRequired = () =>
  problem({ status: 400, code: 'BRANCH_REQUIRED', message: 'Select a branch first' });
const transitionError = (message: string) =>
  problem({ status: 409, code: 'INVALID_STATUS_TRANSITION', message });
const overlapError = () =>
  problem({
    status: 409,
    code: 'OVERLAPPING_MEMBERSHIP',
    message: 'This member already has a membership for these dates',
  });
const membershipNotFound = () => notFound('MEMBERSHIP_NOT_FOUND', 'Membership not found');
const planNotFound = () => notFound('PLAN_NOT_FOUND', 'Plan not found');
const memberNotFound = () => notFound('MEMBER_NOT_FOUND', 'Member not found');

const findPlan = (id: unknown) => mine(state.plans).find((p) => p.id === id);
const findMembership = (id: unknown) => mine(state.memberships).find((m) => m.id === id);

function actorName(): string {
  const role = readMockRole();
  return role === 'OWNER' || role === 'RECEPTIONIST' ? STAFF_NAME[role] : 'Staff';
}

/** Headers forwarded on nested calls to other features' mocks. */
function forwardHeaders(request: Request): Headers {
  const headers = new Headers({ 'Content-Type': 'application/json', Accept: 'application/json' });
  for (const name of ['Authorization', 'X-Branch-Id']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  return headers;
}

const nestedUrl = (request: Request, path: string) => new URL(`/api/v1${path}`, request.url);

/**
 * The member, as Module 4 sees it: GET /members/{id} from the members mocks when
 * that answers, otherwise this feature's own copy of the seed.
 */
async function resolveMember(request: Request, id: unknown): Promise<StoredMember | null> {
  if (typeof id !== 'string' || !id) return null;
  const local = mine(state.members).find((m) => m.id === id);
  try {
    const res = await fetch(nestedUrl(request, `/members/${id}`), {
      headers: forwardHeaders(request),
    });
    if (res.status === 404) return null;
    if (res.ok) {
      const m = (await res.json()) as {
        id: UUID;
        memberNumber: string;
        firstName: string;
        lastName: string;
        phone: string | null;
        status: string;
      };
      const resolved: StoredMember = {
        tenantId: currentTenantId(),
        id: m.id,
        memberNumber: m.memberNumber,
        fullName: `${m.firstName} ${m.lastName}`,
        phone: m.phone,
        archived: m.status === 'ARCHIVED',
      };
      if (!local) state.members.push(resolved);
      return local ? Object.assign(local, resolved) : resolved;
    }
  } catch {
    // members mocks unavailable: fall back to the local copy
  }
  return local ?? null;
}

/**
 * Creates the invoice through billing's own mock (docs/api/memberships.md, "Known
 * mock-only limitations"). null when billing does not know the member.
 * TODO(contracts): send sourceType MEMBERSHIP once billing's mock accepts it.
 */
async function createInvoice(
  request: Request,
  member: StoredMember,
  plan: StoredPlan,
  startDate: string,
  pricing: PricePreview,
): Promise<{ id: UUID; number: string } | null> {
  if (pricing.subtotal <= 0) return null;
  const today = todayBusinessDate();
  try {
    const res = await fetch(nestedUrl(request, '/invoices'), {
      method: 'POST',
      headers: forwardHeaders(request),
      body: JSON.stringify({
        memberId: member.id,
        issueDate: today,
        dueDate: startDate > today ? startDate : today,
        notes: `Membership ${startDate} to ${termEndDate(startDate, plan.durationValue, plan.durationUnit)}`,
        lines: [
          {
            description: `Membership - ${plan.name}`,
            quantity: 1,
            unitPrice: plan.price,
            discountType: 'PERCENT',
            discountValue: pricing.discountPercent,
            taxRate: plan.taxRatePercent,
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const invoice = (await res.json()) as { id: UUID; number: string };
    return { id: invoice.id, number: invoice.number };
  } catch {
    return null;
  }
}

/** Live balance from billing's mock; the stored one when billing cannot answer. */
async function liveBalance(request: Request, m: StoredMembership): Promise<number> {
  if (!m.invoiceId) return m.balanceDue;
  try {
    const res = await fetch(nestedUrl(request, `/invoices/${m.invoiceId}`), {
      headers: forwardHeaders(request),
    });
    if (!res.ok) return m.balanceDue;
    const invoice = (await res.json()) as { balanceDue: number };
    m.balanceDue = invoice.balanceDue;
    return invoice.balanceDue;
  } catch {
    return m.balanceDue;
  }
}

async function withBalance(request: Request, m: StoredMembership): Promise<Membership> {
  return toMembership(m, await liveBalance(request, m));
}

// ---------------------------------------------------------------------------
// Validation (docs/api/memberships.md field rules)
// ---------------------------------------------------------------------------

const DURATION_LIMIT = { DAYS: 365, WEEKS: 52, MONTHS: 36, YEARS: 5 } as const;
const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

function percentErrors(field: string, value: unknown): FieldError[] {
  if (!isNumber(value) || value < 0 || value > 100 || !hasTwoDecimals(value)) {
    return [fe(field, 'Enter a percentage from 0 to 100 (2 decimals)')];
  }
  return [];
}

function validatePlan(body: Record<string, unknown>, selfId?: UUID): FieldError[] {
  const errors: FieldError[] = [];
  const name = text(body.name);
  if (!name) errors.push(fe('name', 'Name is required', 'REQUIRED'));
  else if (name.length > 100) errors.push(fe('name', 'Use 100 characters or fewer'));
  if (!text(body.categoryId)) errors.push(fe('categoryId', 'Choose a category', 'REQUIRED'));
  if (typeof body.description === 'string' && body.description.length > 500) {
    errors.push(fe('description', 'Use 500 characters or fewer'));
  }
  if (!isOneOf(DURATION_UNITS, body.durationUnit)) {
    errors.push(fe('durationUnit', 'Choose a unit', 'REQUIRED'));
  } else if (
    !isInt(body.durationValue) ||
    body.durationValue < 1 ||
    body.durationValue > DURATION_LIMIT[body.durationUnit]
  ) {
    errors.push(
      fe('durationValue', `Enter 1 to ${DURATION_LIMIT[body.durationUnit]}`, 'OUT_OF_RANGE'),
    );
  }
  if (!isNumber(body.price) || body.price < 0 || !hasTwoDecimals(body.price)) {
    errors.push(fe('price', 'Enter a price of 0 or more (2 decimals)'));
  }
  errors.push(...percentErrors('taxRatePercent', body.taxRatePercent));
  errors.push(...percentErrors('maxDiscountPercent', body.maxDiscountPercent));
  const freeze = body.freezeAllowed === true;
  const days = body.maxFreezeDaysPerTerm;
  if (freeze && (!isInt(days) || days < 1 || days > 365)) {
    errors.push(fe('maxFreezeDaysPerTerm', 'Enter 1 to 365 days'));
  } else if (!freeze && days !== 0 && days !== undefined) {
    errors.push(fe('maxFreezeDaysPerTerm', 'Must be 0 when freezing is not allowed'));
  }

  const access = (body.access ?? {}) as Partial<AccessRules>;
  if (!isOneOf(ACCESS_SCOPES, access.scope)) {
    errors.push(fe('access.scope', 'Choose where the plan is valid', 'REQUIRED'));
  } else {
    const ids = Array.isArray(access.branchIds) ? access.branchIds : [];
    const tenantBranches = branchesOf(currentTenantId()).map((b) => b.id);
    if (access.scope === 'SELECTED_BRANCHES') {
      if (!ids.length) errors.push(fe('access.branchIds', 'Choose at least one branch'));
      else if (new Set(ids).size !== ids.length || ids.some((id) => !tenantBranches.includes(id))) {
        errors.push(fe('access.branchIds', 'Choose branches of this gym, once each'));
      }
    } else if (ids.length) {
      errors.push(fe('access.branchIds', 'Leave empty for all branches'));
    }
  }
  const windows = Array.isArray(access.timeWindows) ? access.timeWindows : [];
  if (windows.length > 21) errors.push(fe('access.timeWindows', 'Use 21 time windows or fewer'));
  windows.forEach((w, i) => {
    const path = `access.timeWindows[${i}]`;
    if (!isOneOf(DAYS_OF_WEEK, w?.dayOfWeek)) errors.push(fe(`${path}.dayOfWeek`, 'Choose a day'));
    if (!HH_MM.test(String(w?.start))) errors.push(fe(`${path}.start`, 'Use HH:mm'));
    if (!HH_MM.test(String(w?.end))) errors.push(fe(`${path}.end`, 'Use HH:mm'));
    else if (HH_MM.test(String(w.start)) && w.end <= w.start) {
      errors.push(fe(`${path}.end`, 'End must be after start'));
    } else {
      const clash = windows.some(
        (o, j) => j < i && o.dayOfWeek === w.dayOfWeek && o.start < w.end && w.start < o.end,
      );
      if (clash) errors.push(fe(`${path}.start`, 'Overlaps another window on the same day'));
    }
  });

  if (!errors.length && name) {
    const taken = mine(state.plans).some(
      (p) => p.id !== selfId && p.name.toLowerCase() === name.toLowerCase(),
    );
    if (taken) errors.push(fe('name', 'A plan with this name already exists', 'PLAN_NAME_TAKEN'));
  }
  return errors;
}

function planFromBody(
  body: Record<string, unknown>,
): Omit<StoredPlan, 'tenantId' | 'id' | 'status' | 'createdAt' | 'updatedAt'> {
  const access = body.access as AccessRules;
  return {
    name: text(body.name),
    categoryId: text(body.categoryId),
    description: text(body.description) || null,
    durationValue: body.durationValue as number,
    durationUnit: body.durationUnit as StoredPlan['durationUnit'],
    price: body.price as number,
    taxRatePercent: body.taxRatePercent as number,
    maxDiscountPercent: body.maxDiscountPercent as number,
    freezeAllowed: body.freezeAllowed === true,
    maxFreezeDaysPerTerm: body.freezeAllowed === true ? (body.maxFreezeDaysPerTerm as number) : 0,
    includesClasses: body.includesClasses === true,
    access: {
      scope: access.scope,
      branchIds: access.scope === 'ALL_BRANCHES' ? [] : [...access.branchIds],
      timeWindows: (access.timeWindows ?? []).map((w) => ({
        dayOfWeek: w.dayOfWeek,
        start: w.start,
        end: w.end,
      })),
    },
  };
}

/** Shared checks for sell and renew, in the contract's order (after member/plan lookup). */
function saleRuleError(
  plan: StoredPlan,
  branchId: UUID,
  startDate: string,
  discountPercent: number,
  memberId: UUID,
  ignoreOverlapId?: UUID,
): Response | null {
  if (plan.status !== 'ACTIVE') {
    return businessRule('PLAN_ARCHIVED', 'This plan is archived and can no longer be sold');
  }
  if (!planAvailableAt(plan, branchId)) {
    return businessRule('PLAN_NOT_AVAILABLE_AT_BRANCH', 'This plan is not sold at this branch');
  }
  const today = todayBusinessDate();
  if (startDate < today) {
    return businessRule('START_DATE_IN_PAST', 'The start date cannot be in the past');
  }
  if (startDate > addDays(today, 90)) {
    return validationError([fe('startDate', 'Start within the next 90 days')]);
  }
  if (discountPercent > plan.maxDiscountPercent) {
    return businessRule(
      'DISCOUNT_ABOVE_MAX',
      `The discount cannot be more than ${plan.maxDiscountPercent}% for this plan`,
    );
  }
  const endDate = termEndDate(startDate, plan.durationValue, plan.durationUnit);
  if (overlaps(memberId, startDate, endDate, ignoreOverlapId)) return overlapError();
  return null;
}

// ---------------------------------------------------------------------------
// Expiring list
// ---------------------------------------------------------------------------

function expiringRows(request: Request, branchId: UUID | undefined): ExpiringMembership[] {
  const q = query(request);
  const raw = Number.parseInt(q.get('days') ?? '30', 10);
  const days = Number.isFinite(raw) ? Math.min(90, Math.max(1, raw)) : 30;
  const today = todayBusinessDate();
  const last = addDays(today, days);
  return mine(state.memberships)
    .filter((m) => {
      const status = statusOf(m, today);
      return (
        isLive(status) &&
        !m.renewalId &&
        m.endDate >= today &&
        m.endDate <= last &&
        (!branchId || m.branchId === branchId) &&
        matches(q.get('search'), m.member.fullName, m.member.memberNumber, m.member.phone)
      );
    })
    .sort(
      (a, b) =>
        a.endDate.localeCompare(b.endDate) || a.member.fullName.localeCompare(b.member.fullName),
    )
    .map((m) => ({
      membershipId: m.id,
      member: {
        id: m.member.id,
        memberNumber: m.member.memberNumber,
        fullName: m.member.fullName,
        phone: m.member.phone,
      },
      planId: m.plan.planId,
      planName: m.plan.name,
      branchId: m.branchId,
      branchName: branchName(m.branchId),
      status: statusOf(m, today) as 'ACTIVE' | 'FROZEN',
      endDate: m.endDate,
      daysLeft: daysBetween(today, m.endDate),
      balanceDue: m.balanceDue,
    }));
}

function csvCell(value: string | number | null): string {
  const s = value == null ? '' : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const EXPIRING_CSV_HEADER =
  'Member number,Member name,Phone,Plan,Branch,Status,End date,Days left,Balance due';

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

type IdParams = { id: string };
type MemberParams = { memberId: string };

function createHandlers(): HttpHandler[] {
  return [
    // --- Plan categories ------------------------------------------------------
    http.get(apiUrl('/membership-plan-categories'), () =>
      HttpResponse.json(
        mine(state.categories)
          .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
          .map(toCategory),
      ),
    ),

    http.post(apiUrl('/membership-plan-categories'), async ({ request }) => {
      const body = await readBody(request);
      const name = text(body.name);
      if (!name || name.length > 60) {
        return validationError([fe('name', 'Enter a name of up to 60 characters')]);
      }
      if (mine(state.categories).some((c) => c.name.toLowerCase() === name.toLowerCase())) {
        return problem({
          status: 409,
          code: 'CATEGORY_NAME_TAKEN',
          message: 'A category with this name already exists',
        });
      }
      const category: StoredCategory = {
        tenantId: currentTenantId(),
        id: crypto.randomUUID(),
        name,
        description: text(body.description) || null,
        sortOrder: isInt(body.sortOrder) ? body.sortOrder : mine(state.categories).length + 1,
      };
      state.categories.push(category);
      return HttpResponse.json(toCategory(category), { status: 201 });
    }),

    // --- Plans (fixed paths before /:id) --------------------------------------
    http.get(apiUrl('/membership-plans/for-sale'), ({ request }) => {
      const id = query(request).get('branchId') ?? request.headers.get('X-Branch-Id');
      const branch = branchesOf(currentTenantId()).find((b) => b.id === id);
      if (!branch) return notFound('BRANCH_NOT_FOUND', 'Branch not found');
      const plans = mine(state.plans)
        .filter((p) => p.status === 'ACTIVE' && planAvailableAt(p, branch.id))
        .map(toPlan)
        .sort(
          (a, b) => a.categoryName.localeCompare(b.categoryName) || a.name.localeCompare(b.name),
        );
      return HttpResponse.json(plans);
    }),

    http.get(apiUrl('/membership-plans'), ({ request }) => {
      const branch = branchFilter(request);
      if (!branch.ok) return branch.response;
      const q = query(request);
      const status = q.get('status') ?? 'ACTIVE';
      const rows = mine(state.plans)
        .filter(
          (p) =>
            (status === 'ALL' || p.status === status) &&
            (!q.get('categoryId') || p.categoryId === q.get('categoryId')) &&
            (!branch.branchId || planAvailableAt(p, branch.branchId)) &&
            matches(q.get('search'), p.name),
        )
        .map(toPlan)
        .sort(
          (a, b) => a.categoryName.localeCompare(b.categoryName) || a.name.localeCompare(b.name),
        );
      return HttpResponse.json(paginate(rows, request));
    }),

    http.get<IdParams>(apiUrl('/membership-plans/:id/price-preview'), ({ request, params }) => {
      const plan = findPlan(params.id);
      if (!plan) return planNotFound();
      const raw = query(request).get('discountPercent');
      const discountPercent = raw === null || raw === '' ? 0 : Number(raw);
      const errors = percentErrors('discountPercent', discountPercent);
      if (errors.length) return validationError(errors);
      if (discountPercent > plan.maxDiscountPercent) {
        return businessRule(
          'DISCOUNT_ABOVE_MAX',
          `The discount cannot be more than ${plan.maxDiscountPercent}% for this plan`,
        );
      }
      return HttpResponse.json(
        computePricing({
          planId: plan.id,
          price: plan.price,
          taxRatePercent: plan.taxRatePercent,
          discountPercent,
        }),
      );
    }),

    http.get<IdParams>(apiUrl('/membership-plans/:id'), ({ params }) => {
      const plan = findPlan(params.id);
      return plan ? HttpResponse.json(toPlan(plan)) : planNotFound();
    }),

    http.post(apiUrl('/membership-plans'), async ({ request }) => {
      const body = await readBody(request);
      const errors = validatePlan(body);
      const taken = errors.find((e) => e.code === 'PLAN_NAME_TAKEN');
      if (taken) return problem({ status: 409, code: 'PLAN_NAME_TAKEN', message: taken.message });
      if (errors.length) return validationError(errors);
      if (!mine(state.categories).some((c) => c.id === body.categoryId)) {
        return notFound('CATEGORY_NOT_FOUND', 'Category not found');
      }
      const now = new Date().toISOString();
      const plan: StoredPlan = {
        tenantId: currentTenantId(),
        id: crypto.randomUUID(),
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
        ...planFromBody(body),
      };
      state.plans.push(plan);
      return HttpResponse.json(toPlan(plan), { status: 201 });
    }),

    http.put<IdParams>(apiUrl('/membership-plans/:id'), async ({ request, params }) => {
      const plan = findPlan(params.id);
      if (!plan) return planNotFound();
      const body = await readBody(request);
      const errors = validatePlan(body, plan.id);
      const taken = errors.find((e) => e.code === 'PLAN_NAME_TAKEN');
      if (taken) return problem({ status: 409, code: 'PLAN_NAME_TAKEN', message: taken.message });
      if (errors.length) return validationError(errors);
      if (!mine(state.categories).some((c) => c.id === body.categoryId)) {
        return notFound('CATEGORY_NOT_FOUND', 'Category not found');
      }
      if (plan.status === 'ARCHIVED') {
        return businessRule('PLAN_ARCHIVED', 'Restore this plan before editing it');
      }
      Object.assign(plan, planFromBody(body), { updatedAt: new Date().toISOString() });
      return HttpResponse.json(toPlan(plan));
    }),

    http.post<IdParams>(apiUrl('/membership-plans/:id/archive'), ({ params }) => {
      const plan = findPlan(params.id);
      if (!plan) return planNotFound();
      plan.status = 'ARCHIVED';
      plan.updatedAt = new Date().toISOString();
      return HttpResponse.json(toPlan(plan));
    }),

    http.post<IdParams>(apiUrl('/membership-plans/:id/restore'), ({ params }) => {
      const plan = findPlan(params.id);
      if (!plan) return planNotFound();
      plan.status = 'ACTIVE';
      plan.updatedAt = new Date().toISOString();
      return HttpResponse.json(toPlan(plan));
    }),

    // --- Expiring (before /memberships/:id) ------------------------------------
    http.get(apiUrl('/memberships/expiring'), ({ request }) => {
      const branch = branchFilter(request);
      if (!branch.ok) return branch.response;
      return HttpResponse.json(paginate(expiringRows(request, branch.branchId), request));
    }),

    http.get(apiUrl('/memberships/expiring.csv'), ({ request }) => {
      const branch = branchFilter(request);
      if (!branch.ok) return branch.response;
      const lines = expiringRows(request, branch.branchId).map((r) =>
        [
          r.member.memberNumber,
          r.member.fullName,
          r.member.phone,
          r.planName,
          r.branchName,
          r.status,
          r.endDate,
          r.daysLeft,
          r.balanceDue.toFixed(2),
        ]
          .map(csvCell)
          .join(','),
      );
      return new HttpResponse([EXPIRING_CSV_HEADER, ...lines].join('\n') + '\n', {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="expiring-memberships-${todayBusinessDate()}.csv"`,
        },
      });
    }),

    // --- Memberships ------------------------------------------------------------
    http.post(apiUrl('/memberships'), async ({ request }) => {
      const body = await readBody(request);
      const errors: FieldError[] = [];
      if (!text(body.memberId)) errors.push(fe('memberId', 'Choose a member', 'REQUIRED'));
      if (!text(body.planId)) errors.push(fe('planId', 'Choose a plan', 'REQUIRED'));
      if (!isBusinessDate(body.startDate)) {
        errors.push(fe('startDate', 'Enter a start date', 'REQUIRED'));
      }
      const discountPercent = body.discountPercent ?? 0;
      errors.push(...percentErrors('discountPercent', discountPercent));
      if (errors.length) return validationError(errors);
      const branch = branchFromRequest(request);
      if (!branch) return branchRequired();

      const member = await resolveMember(request, body.memberId);
      if (!member) return memberNotFound();
      if (member.archived) {
        return businessRule('MEMBER_ARCHIVED', 'Restore this member before selling a membership');
      }
      const plan = findPlan(body.planId);
      if (!plan) return planNotFound();
      const startDate = body.startDate as string;
      const percent = discountPercent as number;
      const ruleError = saleRuleError(plan, branch.id, startDate, percent, member.id);
      if (ruleError) return ruleError;

      const pricing = computePricing({
        planId: plan.id,
        price: plan.price,
        taxRatePercent: plan.taxRatePercent,
        discountPercent: percent,
      });
      const invoice = await createInvoice(request, member, plan, startDate, pricing);
      const created = createMembership({
        member,
        plan,
        branchId: branch.id,
        startDate,
        discountPercent: percent,
        invoice,
        soldOn: todayBusinessDate(),
        actorName: actorName(),
      });
      return HttpResponse.json(toMembership(created), { status: 201 });
    }),

    http.get<IdParams>(apiUrl('/memberships/:id'), async ({ request, params }) => {
      const m = findMembership(params.id);
      return m ? HttpResponse.json(await withBalance(request, m)) : membershipNotFound();
    }),

    http.post<IdParams>(apiUrl('/memberships/:id/renew'), async ({ request, params }) => {
      const old = findMembership(params.id);
      if (!old) return membershipNotFound();
      const body = await readBody(request);
      const today = todayBusinessDate();
      const status = statusOf(old, today);
      const defaultStart = status === 'EXPIRED' ? today : addDays(old.endDate, 1);
      const startDate = body.startDate ?? defaultStart;
      const discountPercent = body.discountPercent ?? 0;
      const errors: FieldError[] = [];
      if (!isBusinessDate(startDate)) errors.push(fe('startDate', 'Enter a start date'));
      errors.push(...percentErrors('discountPercent', discountPercent));
      if (errors.length) return validationError(errors);
      const branch = branchFromRequest(request);
      if (!branch) return branchRequired();

      if (!['ACTIVE', 'FROZEN', 'EXPIRED'].includes(status) || old.renewalId) {
        return transitionError(
          old.renewalId
            ? 'This membership has already been renewed'
            : `A ${status.toLowerCase()} membership cannot be renewed`,
        );
      }
      const member = await resolveMember(request, old.member.id);
      if (!member) return memberNotFound();
      if (member.archived) {
        return businessRule('MEMBER_ARCHIVED', 'Restore this member before renewing');
      }
      const plan = findPlan(body.planId ?? old.plan.planId);
      if (!plan) return planNotFound();
      const percent = discountPercent as number;
      const ruleError = saleRuleError(plan, branch.id, startDate as string, percent, member.id);
      if (ruleError) return ruleError;

      const pricing = computePricing({
        planId: plan.id,
        price: plan.price,
        taxRatePercent: plan.taxRatePercent,
        discountPercent: percent,
      });
      const invoice = await createInvoice(request, member, plan, startDate as string, pricing);
      const created = createMembership({
        member,
        plan,
        branchId: branch.id,
        startDate: startDate as string,
        discountPercent: percent,
        invoice,
        renewedFrom: old,
        soldOn: today,
        actorName: actorName(),
      });
      return HttpResponse.json(toMembership(created), { status: 201 });
    }),

    http.post<IdParams>(apiUrl('/memberships/:id/freeze'), async ({ request, params }) => {
      const m = findMembership(params.id);
      if (!m) return membershipNotFound();
      const body = await readBody(request);
      const errors: FieldError[] = [];
      if (!isBusinessDate(body.startDate)) errors.push(fe('startDate', 'Enter a start date'));
      if (!isBusinessDate(body.endDate)) errors.push(fe('endDate', 'Enter an end date'));
      else if (isBusinessDate(body.startDate) && body.endDate < body.startDate) {
        errors.push(fe('endDate', 'The end date must be on or after the start date'));
      }
      const reason = text(body.reason);
      if (!reason || reason.length > 200) {
        errors.push(fe('reason', 'Enter a reason of up to 200 characters'));
      }
      if (errors.length) return validationError(errors);

      const today = todayBusinessDate();
      const status = statusOf(m, today);
      if ((status !== 'ACTIVE' && status !== 'PENDING') || currentFreezeOf(m, today)) {
        return transitionError(
          currentFreezeOf(m, today)
            ? 'This membership already has a freeze'
            : `A ${status.toLowerCase()} membership cannot be frozen`,
        );
      }
      if (!m.plan.freezeAllowed) {
        return businessRule('FREEZE_NOT_ALLOWED', 'This plan does not allow freezing');
      }
      const startDate = body.startDate as string;
      const endDate = body.endDate as string;
      if (startDate < today || startDate < m.startDate || startDate > m.endDate) {
        return businessRule(
          'FREEZE_DATES_INVALID',
          'The freeze must start today or later, within the membership term',
        );
      }
      const days = inclusiveDays(startDate, endDate);
      const left = m.plan.maxFreezeDaysPerTerm - totalFrozenDays(m);
      if (days > left) {
        return businessRule(
          'FREEZE_LIMIT_EXCEEDED',
          `Only ${Math.max(0, left)} freeze day${left === 1 ? '' : 's'} left on this membership`,
        );
      }
      if (overlaps(m.member.id, m.startDate, addDays(m.endDate, days), m.id)) {
        return overlapError();
      }
      addFreeze(m, startDate, endDate, reason);
      addEvent(
        m,
        'FROZEN',
        new Date().toISOString(),
        actorName(),
        `${startDate} to ${endDate} · ${reason}`,
      );
      return HttpResponse.json(await withBalance(request, m));
    }),

    http.post<IdParams>(apiUrl('/memberships/:id/unfreeze'), async ({ request, params }) => {
      const m = findMembership(params.id);
      if (!m) return membershipNotFound();
      const today = todayBusinessDate();
      const freeze = currentFreezeOf(m, today);
      if (!freeze) return transitionError('This membership has no freeze to end');

      let given: number;
      if (freeze.startDate > today) {
        // Scheduled: remove it entirely.
        given = freeze.days;
        m.freezes = m.freezes.filter((f) => f.id !== freeze.id);
      } else {
        const newEnd = addDays(today, -1);
        given = daysBetween(newEnd, freeze.endDate);
        if (newEnd < freeze.startDate) {
          m.freezes = m.freezes.filter((f) => f.id !== freeze.id);
        } else {
          freeze.endDate = newEnd;
          freeze.days = inclusiveDays(freeze.startDate, newEnd);
          freeze.unfrozenAt = new Date().toISOString();
        }
      }
      m.endDate = addDays(m.endDate, -given);
      addEvent(
        m,
        'UNFROZEN',
        new Date().toISOString(),
        actorName(),
        `${given} unused day${given === 1 ? '' : 's'} given back`,
      );
      return HttpResponse.json(await withBalance(request, m));
    }),

    http.post<IdParams>(apiUrl('/memberships/:id/cancel'), async ({ request, params }) => {
      const m = findMembership(params.id);
      if (!m) return membershipNotFound();
      const body = await readBody(request);
      const reason = text(body.reason);
      if (!reason || reason.length > 200) {
        return validationError([fe('reason', 'Enter a reason of up to 200 characters')]);
      }
      const status = statusOf(m);
      if (status === 'EXPIRED' || status === 'CANCELLED') {
        return transitionError(`A ${status.toLowerCase()} membership cannot be cancelled`);
      }
      m.cancelledAt = new Date().toISOString();
      m.cancelReason = reason;
      addEvent(m, 'CANCELLED', m.cancelledAt, actorName(), reason);
      return HttpResponse.json(await withBalance(request, m));
    }),

    // --- Member views -------------------------------------------------------------
    http.get<MemberParams>(
      apiUrl('/members/:memberId/memberships'),
      async ({ request, params }) => {
        if (!mine(state.members).some((x) => x.id === params.memberId)) {
          const member = await resolveMember(request, params.memberId);
          if (!member) return memberNotFound();
        }
        const rows = mine(state.memberships)
          .filter((m) => m.member.id === params.memberId)
          .sort((a, b) => b.startDate.localeCompare(a.startDate));
        const memberships = await Promise.all(rows.map((m) => withBalance(request, m)));
        const body: MemberMemberships = {
          current: memberships.find((m) => isLive(m.status)) ?? null,
          memberships,
        };
        return HttpResponse.json(body);
      },
    ),

    http.get<MemberParams>(
      apiUrl('/members/:memberId/membership-status'),
      async ({ request, params }) => {
        if (!mine(state.members).some((x) => x.id === params.memberId)) {
          const member = await resolveMember(request, params.memberId);
          if (!member) return memberNotFound();
        }
        const today = todayBusinessDate();
        const rows = mine(state.memberships)
          .filter((m) => m.member.id === params.memberId)
          .sort((a, b) => b.startDate.localeCompare(a.startDate));
        const pick =
          rows.find((m) => isLive(statusOf(m, today))) ??
          rows.find((m) => statusOf(m, today) === 'PENDING') ??
          rows[0];
        const status = pick ? statusOf(pick, today) : 'NONE';
        const daysLeft =
          pick && isLive(status as MembershipStatus) ? daysBetween(today, pick.endDate) : null;
        const body: MembershipStatusSummary = {
          memberId: params.memberId,
          status,
          membershipId: pick?.id ?? null,
          planName: pick?.plan.name ?? null,
          startDate: pick?.startDate ?? null,
          endDate: pick?.endDate ?? null,
          daysLeft,
          expiringSoon: daysLeft !== null && daysLeft <= 7,
        };
        return HttpResponse.json(body);
      },
    ),

    http.get<MemberParams>(
      apiUrl('/members/:memberId/membership-history'),
      async ({ request, params }) => {
        if (!mine(state.members).some((x) => x.id === params.memberId)) {
          const member = await resolveMember(request, params.memberId);
          if (!member) return memberNotFound();
        }
        const membershipId = query(request).get('membershipId');
        const rows = mine(state.events)
          .filter(
            (e) =>
              e.memberId === params.memberId && (!membershipId || e.membershipId === membershipId),
          )
          .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
          .map(({ tenantId: _t, memberId: _m, ...event }) => event);
        return HttpResponse.json(paginate(rows, request));
      },
    ),

    http.get<MemberParams>(
      apiUrl('/members/:memberId/membership-transactions'),
      async ({ request, params }) => {
        if (!mine(state.members).some((x) => x.id === params.memberId)) {
          const member = await resolveMember(request, params.memberId);
          if (!member) return memberNotFound();
        }
        const rows = mine(state.transactions)
          .filter((t) => t.memberId === params.memberId)
          .sort((a, b) => b.date.localeCompare(a.date))
          .map(({ tenantId: _t, memberId: _m, ...tx }) => tx);
        return HttpResponse.json(paginate(rows, request));
      },
    ),
  ];
}

export const handlers: HttpHandler[] = import.meta.env.DEV ? createHandlers() : [];
