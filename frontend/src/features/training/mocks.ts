import { http, HttpResponse, type HttpHandler } from 'msw';

import type { FieldError, UUID } from '@/lib/api/types';
import { ROLES, type Role } from '@/lib/auth';
import { MOCK_ACCESS_TOKEN, createMockUser, readMockRole } from '@/lib/auth/mockAuth';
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
  notFound,
  onMockDbReset,
  paginate,
  problem,
  validationError,
} from '@/mocks/db';

import {
  DEFAULT_LATE_CANCEL_HOURS,
  SLOT_STEP_MINUTES,
  computeFreeSlots,
  findAvailabilityOverlaps,
  hasTwoDecimals,
  insideOpeningHours,
  isLateCancel,
  lateCancelAtOf,
  openingHoursFor,
  packageBalance,
  packagePricing,
  packageStatus,
  rangesOverlap,
  validUntilOf,
} from './lib/rules';
import {
  addDays,
  addMinutes,
  dayOfWeekOf,
  daysBetween,
  instantAt,
  isBusinessDate,
  isInstant,
  isTime,
  localPartsOf,
  nextDateOn,
  toMinutes,
  todayBusinessDate,
} from './lib/time';
import {
  DAYS_OF_WEEK,
  MEMBER_PT_PACKAGE_STATUSES,
  PT_SESSION_STATUSES,
  type AvailabilitySlot,
  type DayOfWeek,
  type FreeSlots,
  type FreeSlotsReason,
  type MemberPtPackage,
  type MemberRef,
  type OpeningHours,
  type PtPackage,
  type PtPackageSnapshot,
  type PtSession,
  type PtSessionStatus,
  type Qualification,
  type Trainer,
  type TrainerAvailability,
  type TrainerCalendar,
  type TrainerCandidate,
  type TrainerLeave,
  type TrainerSummary,
} from './types';

/**
 * MSW handlers for the Trainer & PT API, picked up by src/mocks/registry.ts.
 * CONTRACT: keep paths, shapes, status codes and error codes matching
 * docs/api/training.md (including its "Known mock-only limitations").
 *
 * Seed dates and times are relative to today, so there is always a trainer on
 * leave, upcoming bookings and sessions waiting to be marked. Booked sessions of
 * Piumi start on the first Mon/Wed/Fri at least a week ahead (see seed()).
 */

// ---------------------------------------------------------------------------
// Members (mirror the members mocks' seed: same ids, numbers, names)
// ---------------------------------------------------------------------------

interface StoredMember extends MemberRef {
  tenantId: UUID;
  archived: boolean;
}

/** Seeded member ids (the same as the members, billing and memberships mocks), for tests. */
export const MOCK_MEMBERS = {
  piumi: '33333333-0000-0000-0001-000000000001',
  chathura: '33333333-0000-0000-0001-000000000002',
  sanduni: '33333333-0000-0000-0001-000000000003',
  lahiru: '33333333-0000-0000-0001-000000000006',
  nadeesha: '33333333-0000-0000-0001-000000000007',
  isuru: '33333333-0000-0000-0001-000000000008',
  hiruni: '33333333-0000-0000-0001-000000000009', // ARCHIVED in the members mocks
  nuwan: '33333333-0000-0000-0001-000000000010',
  sameera: '33333333-0000-0000-0002-000000000040',
  dilhani: '33333333-0000-0000-0002-000000000041',
} as const;

function seedMembers(): StoredMember[] {
  const m = (
    tenantId: UUID,
    id: UUID,
    memberNumber: string,
    fullName: string,
    archived = false,
  ): StoredMember => ({ tenantId, id, memberNumber, fullName, archived });
  const A = ATLAS_TENANT_ID;
  const M = MOCK_MEMBERS;
  return [
    m(A, M.piumi, 'MEM-000035', 'Piumi Herath'),
    m(A, M.chathura, 'MEM-000034', 'Chathura Silva'),
    m(A, M.sanduni, 'MEM-000033', 'Sanduni Ekanayake'),
    m(A, M.lahiru, 'MEM-000030', 'Lahiru Wijesinghe'),
    m(A, M.nadeesha, 'MEM-000029', 'Nadeesha Fernando'),
    m(A, M.isuru, 'MEM-000028', 'Isuru Dissanayake'),
    m(A, M.hiruni, 'MEM-000027', 'Hiruni Jayawardena', true),
    m(A, M.nuwan, 'MEM-000026', 'Nuwan Senanayake'),
    m(PULSE_TENANT_ID, M.sameera, 'MEM-000004', 'Sameera Gunawardena'),
    m(PULSE_TENANT_ID, M.dilhani, 'MEM-000003', 'Dilhani Bandara'),
  ];
}

// ---------------------------------------------------------------------------
// Stored shapes
// ---------------------------------------------------------------------------

/** A staff user with role TRAINER, as auth would return it. */
interface StaffUser {
  tenantId: UUID;
  userId: UUID;
  name: string;
  email: string;
  phone: string;
}

interface StoredTrainer {
  tenantId: UUID;
  userId: UUID;
  bio: string | null;
  photoUrl: string | null;
  qualifications: Qualification[];
  specialisations: string[];
  branchIds: UUID[];
  active: boolean;
  availability: AvailabilitySlot[];
  createdAt: string;
  updatedAt: string;
}

interface StoredLeave extends TrainerLeave {
  tenantId: UUID;
}

interface StoredPackage extends Omit<PtPackage, 'soldCount'> {
  tenantId: UUID;
}

interface StoredMemberPackage {
  tenantId: UUID;
  id: UUID;
  member: StoredMember;
  package: PtPackageSnapshot;
  branchId: UUID;
  validFrom: string;
  validUntil: string;
  subtotal: number;
  taxAmount: number;
  total: number;
  invoiceId: UUID | null;
  invoiceNumber: string | null;
  soldAt: string;
  soldByName: string;
}

interface StoredSession {
  tenantId: UUID;
  id: UUID;
  trainerId: UUID;
  memberId: UUID;
  memberPtPackageId: UUID;
  branchId: UUID;
  startAt: string;
  endAt: string;
  status: PtSessionStatus;
  cancelReason: string | null;
  cancelledAt: string | null;
  trainerNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

interface State {
  members: StoredMember[];
  staff: StaffUser[];
  trainers: StoredTrainer[];
  leave: StoredLeave[];
  packages: StoredPackage[];
  memberPackages: StoredMemberPackage[];
  sessions: StoredSession[];
}

/** Trainer (staff user) ids, for tests. Kasun is the mock TRAINER account. */
export const MOCK_TRAINERS = {
  kasun: createMockUser('TRAINER').id,
  chamari: '11111111-0000-0000-0000-000000000010', // inactive
  ruwan: '11111111-0000-0000-0000-000000000011', // on leave around today
  tharushi: '11111111-0000-0000-0000-000000000012',
  amaya: '11111111-0000-0000-0000-000000000013', // staff user without a profile
  dinuka: '11111111-0000-0000-0002-000000000001',
  sachini: '11111111-0000-0000-0002-000000000002',
  kavindi: '11111111-0000-0000-0002-000000000003', // staff user without a profile
} as const;

export const MOCK_PT_PACKAGES = {
  starter5: '77777777-0000-0000-0001-000000000001',
  standard10: '77777777-0000-0000-0001-000000000002',
  intensive20: '77777777-0000-0000-0001-000000000003',
  summerShred8: '77777777-0000-0000-0001-000000000004', // archived
  studio4: '77777777-0000-0000-0002-000000000001',
  studio12: '77777777-0000-0000-0002-000000000002',
} as const;

export const MOCK_MEMBER_PT_PACKAGES = {
  piumi: '66666666-0000-0000-0001-000000000001', // ACTIVE, balance 2 (3 booked)
  lahiru: '66666666-0000-0000-0001-000000000002', // ACTIVE, balance 1
  chathura: '66666666-0000-0000-0001-000000000003', // EXHAUSTED
  sanduni: '66666666-0000-0000-0001-000000000004', // EXPIRED
  nadeesha: '66666666-0000-0000-0001-000000000005', // ACTIVE, starts in 3 days
  sameera: '66666666-0000-0000-0002-000000000001', // Pulse, ACTIVE
} as const;

export const MOCK_PT_SESSIONS = {
  /** Kasun + Piumi, started 2 hours ago, still BOOKED (waiting to be marked). */
  piumiAwaiting: '55555555-0000-0000-0001-000000000001',
  /** Kasun + Piumi at 07:00 on the first Mon/Wed/Fri ≥ today + 7, Colombo. */
  piumiNext: '55555555-0000-0000-0001-000000000002',
  /** Kasun + Piumi at 07:00 on the Mon/Wed/Fri after piumiNext. */
  piumiLater: '55555555-0000-0000-0001-000000000003',
  sameeraNext: '55555555-0000-0000-0002-000000000001',
} as const;

const SEED_INSTANT = '2026-09-01T04:30:00.000Z';
const STAFF_NAME = { OWNER: 'Nimal Perera', RECEPTIONIST: 'Dilini Fernando' } as const;

/** Default branch opening hours (docs/api/training.md, mock-only limitation). */
function openingHoursOf(branchId: UUID): OpeningHours[] {
  return DAYS_OF_WEEK.map((dayOfWeek) =>
    dayOfWeek === 'SUNDAY'
      ? { branchId, dayOfWeek, open: '07:00', close: '19:00' }
      : { branchId, dayOfWeek, open: '05:30', close: '22:00' },
  );
}
const lateCancelHoursOf = (_branchId: UUID) => DEFAULT_LATE_CANCEL_HOURS;

const state: State = {
  members: [],
  staff: [],
  trainers: [],
  leave: [],
  packages: [],
  memberPackages: [],
  sessions: [],
};

// ---------------------------------------------------------------------------
// Seed
// ---------------------------------------------------------------------------

function seedStaff(): StaffUser[] {
  const s = (tenantId: UUID, userId: UUID, name: string, email: string, phone: string) => ({
    tenantId,
    userId,
    name,
    email,
    phone,
  });
  const T = MOCK_TRAINERS;
  return [
    s(ATLAS_TENANT_ID, T.kasun, 'Kasun Jayasuriya', 'trainer@atlasfitness.lk', '+94771500100'),
    s(ATLAS_TENANT_ID, T.chamari, 'Chamari Atapattu', 'chamari@atlasfitness.lk', '+94771500101'),
    s(ATLAS_TENANT_ID, T.ruwan, 'Ruwan Fernando', 'ruwan@atlasfitness.lk', '+94771500102'),
    s(ATLAS_TENANT_ID, T.tharushi, 'Tharushi Silva', 'tharushi@atlasfitness.lk', '+94771500103'),
    s(ATLAS_TENANT_ID, T.amaya, 'Amaya Gunasekara', 'amaya@atlasfitness.lk', '+94771500104'),
    s(PULSE_TENANT_ID, T.dinuka, 'Dinuka Rathnayake', 'dinuka@pulsestudio.lk', '+94775600100'),
    s(
      PULSE_TENANT_ID,
      T.sachini,
      'Sachini Wickramasinghe',
      'sachini@pulsestudio.lk',
      '+94775600101',
    ),
    s(PULSE_TENANT_ID, T.kavindi, 'Kavindi Perera', 'kavindi@pulsestudio.lk', '+94775600102'),
  ];
}

const slot = (dayOfWeek: DayOfWeek, start: string, end: string, branchId: UUID) => ({
  dayOfWeek,
  start,
  end,
  branchId,
});

const weekly = (days: readonly DayOfWeek[], start: string, end: string, branchId: UUID) =>
  days.map((d) => slot(d, start, end, branchId));

const MON_WED_FRI = ['MONDAY', 'WEDNESDAY', 'FRIDAY'] as const satisfies readonly DayOfWeek[];
const MON_TO_FRI = DAYS_OF_WEEK.slice(0, 5);
const MON_TO_SAT = DAYS_OF_WEEK.slice(0, 6);

function seedTrainers(): StoredTrainer[] {
  const T = MOCK_TRAINERS;
  const C = ATLAS_COLOMBO_BRANCH_ID;
  const N = ATLAS_NUGEGODA_BRANCH_ID;
  const K = PULSE_KANDY_BRANCH_ID;
  const t = (
    tenantId: UUID,
    userId: UUID,
    fields: Partial<StoredTrainer> & Pick<StoredTrainer, 'branchIds'>,
  ): StoredTrainer => ({
    tenantId,
    userId,
    bio: null,
    photoUrl: null,
    qualifications: [],
    specialisations: [],
    active: true,
    availability: [],
    createdAt: SEED_INSTANT,
    updatedAt: SEED_INSTANT,
    ...fields,
  });
  return [
    t(ATLAS_TENANT_ID, T.kasun, {
      bio: 'Strength coach with eight years on the floor. Loves a good deadlift.',
      qualifications: [
        {
          name: 'Certified Personal Trainer',
          issuer: 'NASM',
          year: 2018,
          expiryDate: '2027-06-30',
        },
        {
          name: 'First Aid and CPR',
          issuer: 'Red Cross Sri Lanka',
          year: 2025,
          expiryDate: '2027-01-31',
        },
      ],
      specialisations: ['Strength', 'Weight loss', 'Powerlifting'],
      branchIds: [C, N],
      availability: [
        ...weekly(MON_WED_FRI, '06:00', '12:00', C),
        ...weekly(MON_WED_FRI, '16:00', '20:00', C),
        ...weekly(['TUESDAY', 'THURSDAY'], '07:00', '13:00', N),
        slot('SATURDAY', '08:00', '12:00', C),
      ],
    }),
    t(ATLAS_TENANT_ID, T.chamari, {
      bio: 'Yoga and mobility.',
      qualifications: [{ name: 'RYT 200', issuer: 'Yoga Alliance', year: 2020, expiryDate: null }],
      specialisations: ['Yoga', 'Mobility'],
      branchIds: [N],
      active: false,
    }),
    t(ATLAS_TENANT_ID, T.ruwan, {
      bio: 'Former national-level sprinter; conditioning and athletic performance.',
      qualifications: [
        {
          name: 'Strength and Conditioning Specialist',
          issuer: 'NSCA',
          year: 2019,
          expiryDate: null,
        },
      ],
      specialisations: ['Conditioning', 'Sports performance'],
      branchIds: [C],
      availability: weekly(MON_TO_SAT, '06:00', '14:00', C),
    }),
    t(ATLAS_TENANT_ID, T.tharushi, {
      bio: 'Helps beginners build habits that last.',
      qualifications: [
        { name: 'Level 3 Personal Trainer', issuer: 'REPs', year: 2022, expiryDate: '2026-12-31' },
      ],
      specialisations: ['Beginners', 'Pre and post natal'],
      branchIds: [N],
      availability: weekly(MON_TO_FRI, '15:00', '21:00', N),
    }),
    t(PULSE_TENANT_ID, T.dinuka, {
      bio: 'Functional training and HIIT.',
      specialisations: ['HIIT', 'Functional'],
      branchIds: [K],
      availability: weekly(MON_TO_SAT, '06:00', '13:00', K),
    }),
    t(PULSE_TENANT_ID, T.sachini, {
      specialisations: ['Pilates'],
      branchIds: [K],
      availability: weekly(MON_TO_FRI, '14:00', '20:00', K),
    }),
  ];
}

function seedPackages(): StoredPackage[] {
  const P = MOCK_PT_PACKAGES;
  const p = (
    tenantId: UUID,
    id: UUID,
    name: string,
    sessionCount: number,
    validityDays: number,
    sessionDurationMinutes: number,
    price: number,
    taxRatePercent = 0,
    active = true,
    description: string | null = null,
  ): StoredPackage => ({
    tenantId,
    id,
    name,
    description,
    sessionCount,
    validityDays,
    sessionDurationMinutes,
    price,
    taxRatePercent,
    active,
    createdAt: SEED_INSTANT,
    updatedAt: SEED_INSTANT,
  });
  const A = ATLAS_TENANT_ID;
  return [
    p(
      A,
      P.starter5,
      'PT Starter 5',
      5,
      30,
      60,
      12500,
      0,
      true,
      'Five one-hour sessions to get going.',
    ),
    p(A, P.standard10, 'PT Standard 10', 10, 60, 60, 23000),
    p(A, P.intensive20, 'PT Intensive 20', 20, 90, 45, 42000, 2.5),
    p(A, P.summerShred8, 'Summer Shred PT 8', 8, 30, 45, 16000, 0, false),
    p(PULSE_TENANT_ID, P.studio4, 'Studio PT 4', 4, 30, 45, 9000),
    p(PULSE_TENANT_ID, P.studio12, 'Studio PT 12', 12, 90, 60, 25500),
  ];
}

function seed(): void {
  state.members = seedMembers();
  state.staff = seedStaff();
  state.trainers = seedTrainers();
  state.packages = seedPackages();
  state.leave = [];
  state.memberPackages = [];
  state.sessions = [];

  const today = todayBusinessDate();
  const T = MOCK_TRAINERS;
  const MP = MOCK_MEMBER_PT_PACKAGES;
  const C = ATLAS_COLOMBO_BRANCH_ID;

  const leave = (
    tenantId: UUID,
    trainerId: UUID,
    from: number,
    to: number,
    reason: string,
    id: string,
  ) =>
    state.leave.push({
      tenantId,
      id,
      trainerId,
      fromDate: addDays(today, from),
      toDate: addDays(today, to),
      reason,
      createdAt: SEED_INSTANT,
    });
  leave(ATLAS_TENANT_ID, T.ruwan, -1, 5, 'Annual leave', '44444444-0000-0000-0001-000000000001');
  leave(
    ATLAS_TENANT_ID,
    T.kasun,
    20,
    22,
    'Coaching course',
    '44444444-0000-0000-0001-000000000002',
  );

  const sell = (
    id: UUID,
    memberId: UUID,
    packageId: UUID,
    validFromOffset: number,
    branchId: UUID = C,
  ) => {
    const member = state.members.find((m) => m.id === memberId);
    const pkg = state.packages.find((p) => p.id === packageId);
    if (!member || !pkg) throw new Error('bad training seed');
    const validFrom = addDays(today, validFromOffset);
    state.memberPackages.push({
      tenantId: member.tenantId,
      id,
      member,
      package: snapshotOf(pkg),
      branchId,
      validFrom,
      validUntil: validUntilOf(validFrom, pkg.validityDays),
      ...packagePricing(pkg.price, pkg.taxRatePercent),
      invoiceId: null,
      invoiceNumber: null,
      soldAt: instantAt(validFrom, 9 * 60),
      soldByName: STAFF_NAME.RECEPTIONIST,
    });
  };
  sell(MP.piumi, MOCK_MEMBERS.piumi, MOCK_PT_PACKAGES.standard10, -20);
  sell(MP.lahiru, MOCK_MEMBERS.lahiru, MOCK_PT_PACKAGES.starter5, -10);
  sell(MP.chathura, MOCK_MEMBERS.chathura, MOCK_PT_PACKAGES.starter5, -25);
  sell(MP.sanduni, MOCK_MEMBERS.sanduni, MOCK_PT_PACKAGES.standard10, -80);
  sell(
    MP.nadeesha,
    MOCK_MEMBERS.nadeesha,
    MOCK_PT_PACKAGES.intensive20,
    3,
    ATLAS_NUGEGODA_BRANCH_ID,
  );
  sell(MP.sameera, MOCK_MEMBERS.sameera, MOCK_PT_PACKAGES.studio12, -5, PULSE_KANDY_BRANCH_ID);

  let counter = 100;
  const session = (
    memberPtPackageId: UUID,
    trainerId: UUID,
    startAt: string,
    status: PtSessionStatus,
    extra: Partial<StoredSession> = {},
  ) => {
    const mp = state.memberPackages.find((p) => p.id === memberPtPackageId);
    if (!mp) throw new Error('bad training seed');
    counter += 1;
    state.sessions.push({
      tenantId: mp.tenantId,
      id: `55555555-0000-0000-0000-${String(counter).padStart(12, '0')}`,
      trainerId,
      memberId: mp.member.id,
      memberPtPackageId,
      branchId: mp.branchId,
      startAt,
      endAt: addMinutes(startAt, mp.package.sessionDurationMinutes),
      status,
      cancelReason: null,
      cancelledAt: null,
      trainerNotes: status === 'COMPLETED' ? 'Good session; increase load next time.' : null,
      createdAt: SEED_INSTANT,
      updatedAt: SEED_INSTANT,
      ...extra,
    });
  };
  const at = (dayOffset: number, time: string) =>
    instantAt(addDays(today, dayOffset), toMinutes(time));

  // Piumi (Standard 10): 3 completed, 1 no-show, 1 late-cancelled, 1 cancelled, 3 booked.
  for (const d of [-18, -14, -10]) session(MP.piumi, T.kasun, at(d, '07:00'), 'COMPLETED');
  session(MP.piumi, T.kasun, at(-6, '07:00'), 'NO_SHOW');
  session(MP.piumi, T.kasun, at(-4, '07:00'), 'LATE_CANCELLED', {
    cancelReason: 'Stuck at work',
    cancelledAt: addMinutes(at(-4, '07:00'), -180),
  });
  session(MP.piumi, T.kasun, at(-2, '07:00'), 'CANCELLED', {
    cancelReason: 'Travelling',
    cancelledAt: addMinutes(at(-2, '07:00'), -2 * 24 * 60),
  });
  const quarter = SLOT_STEP_MINUTES * 60_000;
  const awaiting = new Date(
    Math.floor((Date.now() - 2 * 3_600_000) / quarter) * quarter,
  ).toISOString();
  session(MP.piumi, T.kasun, awaiting, 'BOOKED', { id: MOCK_PT_SESSIONS.piumiAwaiting });
  const next = nextDateOn(MON_WED_FRI, addDays(today, 7));
  const later = nextDateOn(MON_WED_FRI, addDays(next, 1));
  session(MP.piumi, T.kasun, instantAt(next, 7 * 60), 'BOOKED', { id: MOCK_PT_SESSIONS.piumiNext });
  session(MP.piumi, T.kasun, instantAt(later, 7 * 60), 'BOOKED', {
    id: MOCK_PT_SESSIONS.piumiLater,
  });

  // Lahiru (Starter 5): 4 completed, balance 1.
  for (const d of [-9, -7, -5, -3]) session(MP.lahiru, T.kasun, at(d, '18:00'), 'COMPLETED');
  // Chathura (Starter 5): all 5 completed -> EXHAUSTED.
  for (const d of [-24, -20, -16, -12, -8])
    session(MP.chathura, T.kasun, at(d, '17:00'), 'COMPLETED');
  // Sanduni (Standard 10, ended 3 weeks ago): 6 completed -> EXPIRED.
  for (const d of [-78, -70, -60, -50, -40, -30])
    session(MP.sanduni, T.ruwan, at(d, '08:00'), 'COMPLETED');
  // Nadeesha (Intensive 20 at Nugegoda, starts in 3 days): first session booked.
  const nadeeshaFirst = nextDateOn(MON_TO_FRI, addDays(today, 3));
  session(MP.nadeesha, T.tharushi, instantAt(nadeeshaFirst, 16 * 60), 'BOOKED');
  // Pulse: Sameera (Studio PT 12) with Dinuka.
  for (const d of [-4, -2]) session(MP.sameera, T.dinuka, at(d, '07:00'), 'COMPLETED');
  const sameeraNext = nextDateOn(MON_TO_SAT, addDays(today, 2));
  session(MP.sameera, T.dinuka, instantAt(sameeraNext, 7 * 60), 'BOOKED', {
    id: MOCK_PT_SESSIONS.sameeraNext,
  });
}

seed();
onMockDbReset(seed);

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

const mine = <T extends { tenantId: UUID }>(rows: T[]) =>
  rows.filter((r) => r.tenantId === currentTenantId());

function branchName(id: UUID): string {
  return branchesOf(currentTenantId()).find((b) => b.id === id)?.name ?? 'Unknown branch';
}

function snapshotOf(p: StoredPackage): PtPackageSnapshot {
  return {
    packageId: p.id,
    name: p.name,
    sessionCount: p.sessionCount,
    validityDays: p.validityDays,
    sessionDurationMinutes: p.sessionDurationMinutes,
    price: p.price,
    taxRatePercent: p.taxRatePercent,
  };
}

const staffOf = (userId: UUID) => mine(state.staff).find((s) => s.userId === userId);
const trainerName = (userId: UUID) => staffOf(userId)?.name ?? 'Unknown trainer';

const onLeave = (trainerId: UUID, date: string) =>
  mine(state.leave).some(
    (l) => l.trainerId === trainerId && l.fromDate <= date && date <= l.toDate,
  );

function toTrainer(t: StoredTrainer): Trainer {
  const staff = staffOf(t.userId);
  return {
    userId: t.userId,
    name: staff?.name ?? 'Unknown trainer',
    email: staff?.email ?? null,
    phone: staff?.phone ?? null,
    bio: t.bio,
    photoUrl: t.photoUrl,
    qualifications: t.qualifications.map((q) => ({ ...q })),
    specialisations: [...t.specialisations],
    branchIds: [...t.branchIds],
    branchNames: t.branchIds.map(branchName),
    active: t.active,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
}

function toSummary(t: StoredTrainer): TrainerSummary {
  const full = toTrainer(t);
  return {
    userId: full.userId,
    name: full.name,
    phone: full.phone,
    photoUrl: full.photoUrl,
    specialisations: full.specialisations,
    branchIds: full.branchIds,
    branchNames: full.branchNames,
    active: full.active,
    onLeaveToday: onLeave(t.userId, todayBusinessDate()),
  };
}

const sortSlots = (slots: AvailabilitySlot[]) =>
  [...slots].sort(
    (a, b) =>
      DAYS_OF_WEEK.indexOf(a.dayOfWeek) - DAYS_OF_WEEK.indexOf(b.dayOfWeek) ||
      a.start.localeCompare(b.start),
  );

function toAvailability(t: StoredTrainer): TrainerAvailability {
  return {
    trainerId: t.userId,
    slots: sortSlots(t.availability).map((s) => ({ ...s })),
    openingHours: t.branchIds.flatMap(openingHoursOf),
  };
}

const toLeave = ({ tenantId: _t, ...l }: StoredLeave): TrainerLeave => ({ ...l });

const soldCount = (packageId: UUID) =>
  mine(state.memberPackages).filter((m) => m.package.packageId === packageId).length;

function toPackage({ tenantId: _t, ...p }: StoredPackage): PtPackage {
  return { ...p, soldCount: soldCount(p.id) };
}

const sessionsOf = (memberPtPackageId: UUID) =>
  mine(state.sessions).filter((s) => s.memberPtPackageId === memberPtPackageId);

function balanceOf(mp: StoredMemberPackage, today = todayBusinessDate()) {
  const counts = packageBalance(
    mp.package.sessionCount,
    sessionsOf(mp.id).map((s) => s.status),
  );
  return {
    ...counts,
    status: packageStatus(mp.package.sessionCount, counts.sessionsUsed, mp.validUntil, today),
  };
}

const memberRef = (m: StoredMember): MemberRef => ({
  id: m.id,
  memberNumber: m.memberNumber,
  fullName: m.fullName,
});

function toMemberPackage(mp: StoredMemberPackage): MemberPtPackage {
  const { sessionsUsed, upcomingBooked, balance, status } = balanceOf(mp);
  return {
    id: mp.id,
    member: memberRef(mp.member),
    package: { ...mp.package },
    branchId: mp.branchId,
    branchName: branchName(mp.branchId),
    sessionsTotal: mp.package.sessionCount,
    sessionsUsed,
    upcomingBooked,
    balance,
    validFrom: mp.validFrom,
    validUntil: mp.validUntil,
    status,
    subtotal: mp.subtotal,
    taxAmount: mp.taxAmount,
    total: mp.total,
    invoiceId: mp.invoiceId,
    invoiceNumber: mp.invoiceNumber,
    soldAt: mp.soldAt,
    soldByName: mp.soldByName,
  };
}

function toSession(s: StoredSession): PtSession {
  const mp = state.memberPackages.find((p) => p.id === s.memberPtPackageId);
  const member = mine(state.members).find((m) => m.id === s.memberId);
  return {
    id: s.id,
    trainerId: s.trainerId,
    trainerName: trainerName(s.trainerId),
    member: member
      ? memberRef(member)
      : { id: s.memberId, memberNumber: '', fullName: 'Unknown member' },
    memberPtPackageId: s.memberPtPackageId,
    packageName: mp?.package.name ?? '',
    branchId: s.branchId,
    branchName: branchName(s.branchId),
    startAt: s.startAt,
    endAt: s.endAt,
    status: s.status,
    lateCancelAt: lateCancelAtOf(s.startAt, lateCancelHoursOf(s.branchId)),
    cancelReason: s.cancelReason,
    cancelledAt: s.cancelledAt,
    trainerNotes: s.trainerNotes,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

const byStartAt = (a: StoredSession, b: StoredSession) => a.startAt.localeCompare(b.startAt);

// ---------------------------------------------------------------------------
// Caller and roles
// ---------------------------------------------------------------------------

interface Caller {
  id: UUID;
  role: Role;
}

const roleId = (role: Role) => createMockUser(role).id;

/** The mock "JWT": `mock.<userId>` in tests, or the dev mock login's role. */
function callerOf(request: Request): Caller | null {
  const auth = request.headers.get('authorization') ?? '';
  let role: Role | null = null;
  if (auth === `Bearer ${MOCK_ACCESS_TOKEN}`) {
    role = readMockRole();
  } else if (auth.startsWith('Bearer mock.')) {
    const id = auth.slice('Bearer mock.'.length);
    role = ROLES.find((r) => roleId(r) === id) ?? null;
  }
  return role ? { id: roleId(role), role } : null;
}

const forbidden = (message = 'You do not have access to this') =>
  problem({ status: 403, code: 'FORBIDDEN', message });

/** The caller when their role is allowed, otherwise the 401/403 response. */
function authorize(request: Request, roles: readonly Role[]): Caller | Response {
  const caller = callerOf(request);
  if (!caller) return problem({ status: 401, code: 'UNAUTHENTICATED', message: 'Sign in again' });
  return roles.includes(caller.role) ? caller : forbidden();
}

/** TRAINER callers may only act on their own trainer id. */
const notOwn = (caller: Caller, trainerId: UUID) =>
  caller.role === 'TRAINER' && caller.id !== trainerId;

const MANAGE = ['OWNER'] as const satisfies readonly Role[];
const FRONT_DESK = ['OWNER', 'RECEPTIONIST'] as const satisfies readonly Role[];
const WITH_TRAINER = ['OWNER', 'RECEPTIONIST', 'TRAINER'] as const satisfies readonly Role[];
const SELF_SERVICE = ['OWNER', 'TRAINER'] as const satisfies readonly Role[];
const PACKAGE_READ = ['OWNER', 'RECEPTIONIST', 'FINANCE'] as const satisfies readonly Role[];

function actorName(caller: Caller): string {
  return caller.role === 'OWNER' || caller.role === 'RECEPTIONIST'
    ? STAFF_NAME[caller.role]
    : 'Staff';
}

// ---------------------------------------------------------------------------
// Request helpers and errors
// ---------------------------------------------------------------------------

const query = (request: Request) => new URL(request.url).searchParams;

async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function matches(search: string | null, ...values: (string | null)[]): boolean {
  const term = search?.trim().toLowerCase();
  if (!term) return true;
  return values.some((v) => v?.toLowerCase().includes(term));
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
const optionalText = (v: unknown) => text(v) || null;

const rule = (status: 409 | 422, code: string, message: string, fieldErrors: FieldError[] = []) =>
  problem({ status, code, message, fieldErrors });
const transitionError = (message: string) => businessRule('INVALID_STATUS_TRANSITION', message);

const trainerNotFound = () => notFound('TRAINER_NOT_FOUND', 'Trainer not found');
const packageNotFound = () => notFound('PACKAGE_NOT_FOUND', 'PT package not found');
const memberPackageNotFound = () =>
  notFound('MEMBER_PT_PACKAGE_NOT_FOUND', 'Member PT package not found');
const sessionNotFound = () => notFound('SESSION_NOT_FOUND', 'Session not found');
const memberNotFound = () => notFound('MEMBER_NOT_FOUND', 'Member not found');
const branchNotFound = () => notFound('BRANCH_NOT_FOUND', 'Branch not found');

const findTrainer = (id: unknown) => mine(state.trainers).find((t) => t.userId === id);
const findPackage = (id: unknown) => mine(state.packages).find((p) => p.id === id);
const findMemberPackage = (id: unknown) => mine(state.memberPackages).find((p) => p.id === id);
const findSession = (id: unknown) => mine(state.sessions).find((s) => s.id === id);
const isTenantBranch = (id: unknown) => branchesOf(currentTenantId()).some((b) => b.id === id);

// ---------------------------------------------------------------------------
// Nested calls to other features' mocks (members, billing)
// ---------------------------------------------------------------------------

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
        status: string;
      };
      const resolved: StoredMember = {
        tenantId: currentTenantId(),
        id: m.id,
        memberNumber: m.memberNumber,
        fullName: `${m.firstName} ${m.lastName}`,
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
 * Creates the invoice through billing's own mock (docs/api/training.md, "Known
 * mock-only limitations"). null when billing does not know the member.
 * TODO(contracts): send sourceType PT_PACKAGE once billing's mock accepts it.
 */
async function createInvoice(
  request: Request,
  member: StoredMember,
  pkg: StoredPackage,
  validFrom: string,
  validUntil: string,
): Promise<{ id: UUID; number: string } | null> {
  if (pkg.price <= 0) return null;
  const today = todayBusinessDate();
  try {
    const res = await fetch(nestedUrl(request, '/invoices'), {
      method: 'POST',
      headers: forwardHeaders(request),
      body: JSON.stringify({
        memberId: member.id,
        issueDate: today,
        dueDate: validFrom > today ? validFrom : today,
        notes: `PT package ${validFrom} to ${validUntil}`,
        lines: [
          {
            description: `PT package - ${pkg.name}`,
            quantity: 1,
            unitPrice: pkg.price,
            discountType: 'PERCENT',
            discountValue: 0,
            taxRate: pkg.taxRatePercent,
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

// ---------------------------------------------------------------------------
// Validation (docs/api/training.md field rules)
// ---------------------------------------------------------------------------

function validateTrainerFields(body: Record<string, unknown>): FieldError[] {
  const errors: FieldError[] = [];
  if (body.bio != null && (typeof body.bio !== 'string' || body.bio.length > 1000)) {
    errors.push(fe('bio', 'Keep the bio to 1000 characters', 'TOO_LONG'));
  }
  const year = new Date().getUTCFullYear();
  if (!Array.isArray(body.qualifications) || body.qualifications.length > 20) {
    errors.push(fe('qualifications', 'Up to 20 qualifications'));
  } else {
    body.qualifications.forEach((raw: unknown, i) => {
      const q = (raw ?? {}) as Record<string, unknown>;
      const name = text(q.name);
      if (!name)
        errors.push(fe(`qualifications[${i}].name`, 'Enter the qualification', 'REQUIRED'));
      else if (name.length > 100)
        errors.push(fe(`qualifications[${i}].name`, 'Too long', 'TOO_LONG'));
      if (q.issuer != null && (typeof q.issuer !== 'string' || q.issuer.length > 100)) {
        errors.push(fe(`qualifications[${i}].issuer`, 'Too long', 'TOO_LONG'));
      }
      if (q.year != null && (!isInt(q.year) || q.year < 1950 || q.year > year)) {
        errors.push(fe(`qualifications[${i}].year`, `Enter a year from 1950 to ${year}`));
      }
      if (q.expiryDate != null && !isBusinessDate(q.expiryDate)) {
        errors.push(fe(`qualifications[${i}].expiryDate`, 'Enter a valid date'));
      }
    });
  }
  if (!Array.isArray(body.specialisations) || body.specialisations.length > 10) {
    errors.push(fe('specialisations', 'Up to 10 specialisations'));
  } else {
    const seen = new Set<string>();
    body.specialisations.forEach((raw: unknown, i) => {
      const s = text(raw);
      if (!s || s.length > 40) errors.push(fe(`specialisations[${i}]`, 'Use 1 to 40 characters'));
      else if (seen.has(s.toLowerCase()))
        errors.push(fe(`specialisations[${i}]`, 'Listed twice', 'DUPLICATE'));
      seen.add(s.toLowerCase());
    });
  }
  if (!Array.isArray(body.branchIds) || body.branchIds.length === 0) {
    errors.push(fe('branchIds', 'Choose at least one branch', 'REQUIRED'));
  } else if (
    body.branchIds.some((id) => !isTenantBranch(id)) ||
    new Set(body.branchIds).size !== body.branchIds.length
  ) {
    errors.push(fe('branchIds', 'Choose branches of this gym', 'UNKNOWN_BRANCH'));
  }
  if (body.active !== undefined && typeof body.active !== 'boolean') {
    errors.push(fe('active', 'Must be true or false', 'INVALID_FORMAT'));
  }
  return errors;
}

function applyTrainerFields(t: StoredTrainer, body: Record<string, unknown>) {
  t.bio = optionalText(body.bio);
  t.qualifications = (body.qualifications as Record<string, unknown>[]).map((q) => ({
    name: text(q.name),
    issuer: optionalText(q.issuer),
    year: isInt(q.year) ? q.year : null,
    expiryDate: isBusinessDate(q.expiryDate) ? q.expiryDate : null,
  }));
  t.specialisations = (body.specialisations as unknown[]).map(text);
  t.branchIds = [...(body.branchIds as UUID[])];
  t.availability = t.availability.filter((s) => t.branchIds.includes(s.branchId));
  if (typeof body.active === 'boolean') t.active = body.active;
  t.updatedAt = new Date().toISOString();
}

const onGrid = (time: string) => toMinutes(time) % SLOT_STEP_MINUTES === 0;

function validateSlots(raw: unknown): { slots: AvailabilitySlot[] } | { errors: FieldError[] } {
  if (!Array.isArray(raw)) return { errors: [fe('slots', 'Send the weekly slots', 'REQUIRED')] };
  if (raw.length > 50) return { errors: [fe('slots', 'Up to 50 slots')] };
  const errors: FieldError[] = [];
  const slots = raw.map((item: unknown, i): AvailabilitySlot => {
    const s = (item ?? {}) as Record<string, unknown>;
    if (!isOneOf(DAYS_OF_WEEK, s.dayOfWeek))
      errors.push(fe(`slots[${i}].dayOfWeek`, 'Choose a day', 'REQUIRED'));
    if (!isTime(s.start) || !onGrid(s.start)) {
      errors.push(fe(`slots[${i}].start`, 'Use HH:mm on a 15-minute step'));
    }
    if (!isTime(s.end) || !onGrid(s.end)) {
      errors.push(fe(`slots[${i}].end`, 'Use HH:mm on a 15-minute step'));
    } else if (isTime(s.start) && toMinutes(s.end) <= toMinutes(s.start)) {
      errors.push(fe(`slots[${i}].end`, 'End after the start', 'END_BEFORE_START'));
    }
    if (typeof s.branchId !== 'string' || !s.branchId) {
      errors.push(fe(`slots[${i}].branchId`, 'Choose a branch', 'REQUIRED'));
    }
    return {
      dayOfWeek: s.dayOfWeek as DayOfWeek,
      start: s.start as string,
      end: s.end as string,
      branchId: s.branchId as UUID,
    };
  });
  return errors.length ? { errors } : { slots };
}

function validatePackage(body: Record<string, unknown>, selfId?: UUID): FieldError[] | Response {
  const errors: FieldError[] = [];
  const name = text(body.name);
  if (!name) errors.push(fe('name', 'Enter a name', 'REQUIRED'));
  else if (name.length > 100) errors.push(fe('name', 'Keep it to 100 characters', 'TOO_LONG'));
  if (
    body.description != null &&
    (typeof body.description !== 'string' || body.description.length > 500)
  ) {
    errors.push(fe('description', 'Keep it to 500 characters', 'TOO_LONG'));
  }
  if (!isInt(body.sessionCount) || body.sessionCount < 1 || body.sessionCount > 200) {
    errors.push(fe('sessionCount', 'Enter 1 to 200 sessions'));
  }
  if (!isInt(body.validityDays) || body.validityDays < 1 || body.validityDays > 730) {
    errors.push(fe('validityDays', 'Enter 1 to 730 days'));
  }
  const d = body.sessionDurationMinutes;
  if (!isInt(d) || d < 15 || d > 180 || d % SLOT_STEP_MINUTES !== 0) {
    errors.push(fe('sessionDurationMinutes', 'Use 15 to 180 minutes in 15-minute steps'));
  }
  if (!isNumber(body.price) || body.price < 0 || !hasTwoDecimals(body.price)) {
    errors.push(fe('price', 'Enter a price of 0 or more with up to 2 decimals'));
  }
  const tax = body.taxRatePercent;
  if (!isNumber(tax) || tax < 0 || tax > 100 || !hasTwoDecimals(tax)) {
    errors.push(fe('taxRatePercent', 'Enter 0 to 100 with up to 2 decimals'));
  }
  if (errors.length) return errors;
  const taken = mine(state.packages).some(
    (p) => p.id !== selfId && p.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) {
    return rule(409, 'PACKAGE_NAME_TAKEN', 'A package with this name already exists', [
      fe('name', 'Name already used', 'PACKAGE_NAME_TAKEN'),
    ]);
  }
  return [];
}

function packageFromBody(body: Record<string, unknown>) {
  return {
    name: text(body.name),
    description: optionalText(body.description),
    sessionCount: body.sessionCount as number,
    validityDays: body.validityDays as number,
    sessionDurationMinutes: body.sessionDurationMinutes as number,
    price: body.price as number,
    taxRatePercent: body.taxRatePercent as number,
  };
}

// ---------------------------------------------------------------------------
// Booking rules
// ---------------------------------------------------------------------------

const booked = (s: StoredSession) => s.status === 'BOOKED';

/** The trainer's availability slot at the branch that holds [startAt, endAt), if any. */
function insideAvailability(t: StoredTrainer, branchId: UUID, startAt: string, endAt: string) {
  const start = localPartsOf(startAt);
  const end = localPartsOf(endAt);
  const endMinutes = end.date === start.date ? end.minutes : end.minutes + 24 * 60;
  const day = dayOfWeekOf(start.date);
  const open = openingHoursFor(openingHoursOf(branchId), branchId, day);
  if (!open || start.minutes < toMinutes(open.open) || endMinutes > toMinutes(open.close))
    return false;
  return t.availability.some(
    (s) =>
      s.branchId === branchId &&
      s.dayOfWeek === day &&
      toMinutes(s.start) <= start.minutes &&
      endMinutes <= toMinutes(s.end),
  );
}

interface BookingCheck {
  mp: StoredMemberPackage;
  trainer: StoredTrainer;
  branchId: UUID;
  startAt: string;
  /** The session being rescheduled: ignored for conflicts, and the balance is not re-checked. */
  self?: StoredSession;
}

/** Checks 3–11 of docs/api/training.md "book", in order. null when the booking is fine. */
function bookingError({ mp, trainer, branchId, startAt, self }: BookingCheck): Response | null {
  if (!trainer.active) return businessRule('TRAINER_INACTIVE', 'This trainer is not active');
  if (!trainer.branchIds.includes(branchId)) {
    return businessRule('TRAINER_NOT_AT_BRANCH', 'This trainer does not work at this branch');
  }
  if (!self) {
    const { status, balance } = balanceOf(mp);
    if (status === 'EXHAUSTED' || balance < 1) {
      return businessRule('PACKAGE_EXHAUSTED', 'No sessions left on this package');
    }
    if (status === 'EXPIRED') return businessRule('PACKAGE_EXPIRED', 'This package has expired');
  }
  const endAt = addMinutes(startAt, mp.package.sessionDurationMinutes);
  const { date } = localPartsOf(startAt);
  if (date < mp.validFrom || date > mp.validUntil) {
    return businessRule(
      'OUTSIDE_PACKAGE_VALIDITY',
      `The package is valid from ${mp.validFrom} to ${mp.validUntil}`,
    );
  }
  if (new Date(startAt).getTime() <= Date.now()) {
    return businessRule('START_IN_PAST', 'Choose a time in the future');
  }
  if (onLeave(trainer.userId, date)) {
    return businessRule('TRAINER_ON_LEAVE', 'The trainer is on leave that day');
  }
  if (!insideAvailability(trainer, branchId, startAt, endAt)) {
    return businessRule('OUTSIDE_AVAILABILITY', 'The trainer is not available then');
  }
  const others = mine(state.sessions).filter((s) => booked(s) && s.id !== self?.id);
  if (
    others.some(
      (s) => s.trainerId === trainer.userId && rangesOverlap(startAt, endAt, s.startAt, s.endAt),
    )
  ) {
    return rule(409, 'TRAINER_SLOT_TAKEN', 'The trainer already has a session then');
  }
  if (
    others.some(
      (s) => s.memberId === mp.member.id && rangesOverlap(startAt, endAt, s.startAt, s.endAt),
    )
  ) {
    return rule(409, 'MEMBER_SLOT_TAKEN', 'The member already has a session then');
  }
  return null;
}

/** A valid instant on the 15-minute grid, normalised to toISOString(). */
function gridInstant(value: unknown): string | null {
  if (!isInstant(value)) return null;
  const iso = new Date(value).toISOString();
  return localPartsOf(iso).minutes % SLOT_STEP_MINUTES === 0 && iso.endsWith(':00.000Z')
    ? iso
    : null;
}

function startedOrNotBooked(s: StoredSession): boolean {
  return s.status !== 'BOOKED' || new Date(s.startAt).getTime() <= Date.now();
}

function memberPackagesSorted(rows: StoredMemberPackage[]): StoredMemberPackage[] {
  const today = todayBusinessDate();
  return [...rows].sort((a, b) => {
    const aActive = balanceOf(a, today).status === 'ACTIVE';
    const bActive = balanceOf(b, today).status === 'ACTIVE';
    if (aActive !== bActive) return aActive ? -1 : 1;
    return aActive
      ? a.validUntil.localeCompare(b.validUntil)
      : b.validFrom.localeCompare(a.validFrom);
  });
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

type IdParams = { id: string };
type LeaveParams = { id: string; leaveId: string };
type MemberParams = { memberId: string };

function createHandlers(): HttpHandler[] {
  /** Loads a trainer the caller may see; TRAINER callers only their own. */
  function loadTrainer(caller: Caller, id: string): StoredTrainer | Response {
    if (notOwn(caller, id)) return forbidden('Trainers can only see their own profile');
    return findTrainer(id) ?? trainerNotFound();
  }

  function loadSession(caller: Caller, id: string): StoredSession | Response {
    const s = findSession(id);
    if (!s) return sessionNotFound();
    if (notOwn(caller, s.trainerId))
      return forbidden('Trainers can only act on their own sessions');
    return s;
  }

  return [
    // --- Trainers ------------------------------------------------------------
    http.get(apiUrl('/trainers/candidates'), ({ request }) => {
      const caller = authorize(request, FRONT_DESK);
      if (caller instanceof Response) return caller;
      const withProfile = new Set(mine(state.trainers).map((t) => t.userId));
      const candidates: TrainerCandidate[] = mine(state.staff)
        .filter((s) => !withProfile.has(s.userId))
        .map(({ userId, name, email, phone }) => ({ userId, name, email, phone }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return HttpResponse.json(candidates);
    }),

    http.get(apiUrl('/trainers'), ({ request }) => {
      const caller = authorize(request, FRONT_DESK);
      if (caller instanceof Response) return caller;
      const params = query(request);
      const branchId = params.get('branchId');
      const active = params.get('active');
      const rows = mine(state.trainers)
        .map(toSummary)
        .filter(
          (t) =>
            matches(params.get('search'), t.name, t.phone, ...t.specialisations) &&
            (!branchId || t.branchIds.includes(branchId)) &&
            (active === null || active === '' || String(t.active) === active),
        )
        .sort((a, b) => a.name.localeCompare(b.name));
      return HttpResponse.json(paginate(rows, request));
    }),

    http.get<IdParams>(apiUrl('/trainers/:id'), ({ request, params }) => {
      const caller = authorize(request, WITH_TRAINER);
      if (caller instanceof Response) return caller;
      const t = loadTrainer(caller, params.id);
      return t instanceof Response ? t : HttpResponse.json(toTrainer(t));
    }),

    http.post(apiUrl('/trainers'), async ({ request }) => {
      const caller = authorize(request, MANAGE);
      if (caller instanceof Response) return caller;
      const body = await readBody(request);
      const errors = validateTrainerFields(body);
      if (!text(body.userId)) errors.unshift(fe('userId', 'Choose a staff user', 'REQUIRED'));
      if (errors.length) return validationError(errors);
      if (!staffOf(body.userId as UUID)) {
        return businessRule(
          'TRAINER_USER_NOT_ELIGIBLE',
          'Choose an active staff user with the Trainer role',
        );
      }
      if (findTrainer(body.userId)) {
        return rule(409, 'TRAINER_PROFILE_EXISTS', 'This user already has a trainer profile');
      }
      const now = new Date().toISOString();
      const t: StoredTrainer = {
        tenantId: currentTenantId(),
        userId: body.userId as UUID,
        bio: null,
        photoUrl: null,
        qualifications: [],
        specialisations: [],
        branchIds: [],
        active: true,
        availability: [],
        createdAt: now,
        updatedAt: now,
      };
      applyTrainerFields(t, body);
      state.trainers.push(t);
      return HttpResponse.json(toTrainer(t), { status: 201 });
    }),

    http.put<IdParams>(apiUrl('/trainers/:id'), async ({ request, params }) => {
      const caller = authorize(request, SELF_SERVICE);
      if (caller instanceof Response) return caller;
      const t = loadTrainer(caller, params.id);
      if (t instanceof Response) return t;
      const body = await readBody(request);
      const errors = validateTrainerFields(body);
      if (typeof body.active !== 'boolean') errors.push(fe('active', 'Required', 'REQUIRED'));
      if (errors.length) return validationError(errors);
      const branchIds = body.branchIds as UUID[];
      if (
        caller.role === 'TRAINER' &&
        (body.active !== t.active ||
          branchIds.length !== t.branchIds.length ||
          branchIds.some((b) => !t.branchIds.includes(b)))
      ) {
        return forbidden('Only the owner can change branches or deactivate a trainer');
      }
      const now = new Date().toISOString();
      const future = mine(state.sessions).filter(
        (s) => s.trainerId === t.userId && booked(s) && s.startAt > now,
      );
      if (
        (body.active === false && future.length > 0) ||
        future.some((s) => !branchIds.includes(s.branchId))
      ) {
        return rule(409, 'TRAINER_HAS_BOOKINGS', 'Reschedule or cancel the future sessions first');
      }
      applyTrainerFields(t, body);
      return HttpResponse.json(toTrainer(t));
    }),

    http.put<IdParams>(apiUrl('/trainers/:id/photo'), async ({ request, params }) => {
      const caller = authorize(request, SELF_SERVICE);
      if (caller instanceof Response) return caller;
      const t = loadTrainer(caller, params.id);
      if (t instanceof Response) return t;
      const form = await request.formData();
      const file = form.get('file');
      if (!(file instanceof File))
        return validationError([fe('file', 'Choose a photo', 'REQUIRED')]);
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        return problem({
          status: 400,
          code: 'UNSUPPORTED_FILE_TYPE',
          message: 'Use a JPEG, PNG or WebP image',
        });
      }
      if (file.size > 2 * 1024 * 1024) {
        return problem({
          status: 413,
          code: 'FILE_TOO_LARGE',
          message: 'The photo is larger than 2 MB',
        });
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      t.photoUrl = `data:${file.type};base64,${btoa(binary)}`;
      t.updatedAt = new Date().toISOString();
      return HttpResponse.json({ photoUrl: t.photoUrl });
    }),

    http.delete<IdParams>(apiUrl('/trainers/:id/photo'), ({ request, params }) => {
      const caller = authorize(request, SELF_SERVICE);
      if (caller instanceof Response) return caller;
      const t = loadTrainer(caller, params.id);
      if (t instanceof Response) return t;
      t.photoUrl = null;
      t.updatedAt = new Date().toISOString();
      return new HttpResponse(null, { status: 204 });
    }),

    http.delete<IdParams>(apiUrl('/trainers/:id'), ({ request, params }) => {
      const caller = authorize(request, MANAGE);
      if (caller instanceof Response) return caller;
      const t = findTrainer(params.id);
      if (!t) return trainerNotFound();
      if (mine(state.sessions).some((s) => s.trainerId === t.userId)) {
        return rule(409, 'TRAINER_IN_USE', 'This trainer has sessions; deactivate them instead');
      }
      state.trainers = state.trainers.filter((x) => x !== t);
      state.leave = state.leave.filter(
        (l) => !(l.tenantId === t.tenantId && l.trainerId === t.userId),
      );
      return new HttpResponse(null, { status: 204 });
    }),

    // --- Availability --------------------------------------------------------
    http.get<IdParams>(apiUrl('/trainers/:id/availability'), ({ request, params }) => {
      const caller = authorize(request, WITH_TRAINER);
      if (caller instanceof Response) return caller;
      const t = loadTrainer(caller, params.id);
      return t instanceof Response ? t : HttpResponse.json(toAvailability(t));
    }),

    http.put<IdParams>(apiUrl('/trainers/:id/availability'), async ({ request, params }) => {
      const caller = authorize(request, SELF_SERVICE);
      if (caller instanceof Response) return caller;
      const t = loadTrainer(caller, params.id);
      if (t instanceof Response) return t;
      const body = await readBody(request);
      const parsed = validateSlots(body.slots);
      if ('errors' in parsed) return validationError(parsed.errors);
      const { slots } = parsed;

      const notAtBranch = slots.flatMap((s, i) =>
        t.branchIds.includes(s.branchId)
          ? []
          : [fe(`slots[${i}].branchId`, 'The trainer does not work here', 'TRAINER_NOT_AT_BRANCH')],
      );
      if (notAtBranch.length) {
        return rule(
          422,
          'TRAINER_NOT_AT_BRANCH',
          'A slot is at a branch the trainer does not work at',
          notAtBranch,
        );
      }
      const overlaps = findAvailabilityOverlaps(slots);
      if (overlaps.length) {
        return rule(
          422,
          'AVAILABILITY_OVERLAP',
          'Two slots on the same day overlap',
          overlaps.map((i) =>
            fe(`slots[${i}]`, 'Overlaps another slot that day', 'AVAILABILITY_OVERLAP'),
          ),
        );
      }
      const hours = t.branchIds.flatMap(openingHoursOf);
      const outside = slots.flatMap((s, i) =>
        insideOpeningHours(s, hours)
          ? []
          : [fe(`slots[${i}]`, 'Outside the branch opening hours', 'OUTSIDE_OPENING_HOURS')],
      );
      if (outside.length) {
        return rule(
          422,
          'OUTSIDE_OPENING_HOURS',
          'A slot is outside the branch opening hours',
          outside,
        );
      }
      t.availability = slots;
      t.updatedAt = new Date().toISOString();
      return HttpResponse.json(toAvailability(t));
    }),

    // --- Leave ---------------------------------------------------------------
    http.get<IdParams>(apiUrl('/trainers/:id/leave'), ({ request, params }) => {
      const caller = authorize(request, WITH_TRAINER);
      if (caller instanceof Response) return caller;
      const t = loadTrainer(caller, params.id);
      if (t instanceof Response) return t;
      const from = query(request).get('from');
      const to = query(request).get('to');
      const rows = mine(state.leave)
        .filter(
          (l) =>
            l.trainerId === t.userId &&
            (!isBusinessDate(from) || l.toDate >= from) &&
            (!isBusinessDate(to) || l.fromDate <= to),
        )
        .sort((a, b) => a.fromDate.localeCompare(b.fromDate))
        .map(toLeave);
      return HttpResponse.json(rows);
    }),

    http.post<IdParams>(apiUrl('/trainers/:id/leave'), async ({ request, params }) => {
      const caller = authorize(request, SELF_SERVICE);
      if (caller instanceof Response) return caller;
      const t = loadTrainer(caller, params.id);
      if (t instanceof Response) return t;
      const body = await readBody(request);
      const today = todayBusinessDate();
      const errors: FieldError[] = [];
      const { fromDate, toDate } = body;
      if (!isBusinessDate(fromDate)) errors.push(fe('fromDate', 'Enter a start date', 'REQUIRED'));
      else if (fromDate < today)
        errors.push(fe('fromDate', 'Leave cannot start in the past', 'IN_PAST'));
      if (!isBusinessDate(toDate)) errors.push(fe('toDate', 'Enter an end date', 'REQUIRED'));
      else if (isBusinessDate(fromDate) && toDate < fromDate) {
        errors.push(fe('toDate', 'End on or after the start', 'END_BEFORE_START'));
      } else if (isBusinessDate(fromDate) && daysBetween(fromDate, toDate) + 1 > 90) {
        errors.push(fe('toDate', 'Leave can be up to 90 days', 'TOO_LONG'));
      }
      const reason = text(body.reason);
      if (!reason) errors.push(fe('reason', 'Enter a reason', 'REQUIRED'));
      else if (reason.length > 200)
        errors.push(fe('reason', 'Keep it to 200 characters', 'TOO_LONG'));
      if (errors.length) return validationError(errors);
      const from = fromDate as string;
      const to = toDate as string;

      const own = mine(state.leave).filter((l) => l.trainerId === t.userId);
      if (own.some((l) => l.fromDate <= to && from <= l.toDate)) {
        return rule(409, 'LEAVE_OVERLAP', 'This overlaps other leave');
      }
      const clashes = mine(state.sessions).filter((s) => {
        const { date } = localPartsOf(s.startAt);
        return s.trainerId === t.userId && booked(s) && from <= date && date <= to;
      });
      if (clashes.length) {
        return rule(
          409,
          'LEAVE_HAS_BOOKINGS',
          `${clashes.length} booked session(s) fall on these days; reschedule them first`,
        );
      }
      const leave: StoredLeave = {
        tenantId: currentTenantId(),
        id: crypto.randomUUID(),
        trainerId: t.userId,
        fromDate: from,
        toDate: to,
        reason,
        createdAt: new Date().toISOString(),
      };
      state.leave.push(leave);
      return HttpResponse.json(toLeave(leave), { status: 201 });
    }),

    http.delete<LeaveParams>(apiUrl('/trainers/:id/leave/:leaveId'), ({ request, params }) => {
      const caller = authorize(request, SELF_SERVICE);
      if (caller instanceof Response) return caller;
      const t = loadTrainer(caller, params.id);
      if (t instanceof Response) return t;
      const leave = mine(state.leave).find(
        (l) => l.id === params.leaveId && l.trainerId === t.userId,
      );
      if (!leave) return notFound('LEAVE_NOT_FOUND', 'Leave not found');
      state.leave = state.leave.filter((l) => l !== leave);
      return new HttpResponse(null, { status: 204 });
    }),

    // --- Free slots and calendar ---------------------------------------------
    http.get<IdParams>(apiUrl('/trainers/:id/free-slots'), ({ request, params }) => {
      const caller = authorize(request, WITH_TRAINER);
      if (caller instanceof Response) return caller;
      const t = loadTrainer(caller, params.id);
      if (t instanceof Response) return t;
      const q = query(request);
      const date = q.get('date');
      const duration = Number(q.get('duration'));
      const branchId = q.get('branchId');
      const memberId = q.get('memberId');
      const errors: FieldError[] = [];
      if (!isBusinessDate(date)) errors.push(fe('date', 'Enter a date', 'REQUIRED'));
      if (
        !isInt(duration) ||
        duration < 15 ||
        duration > 180 ||
        duration % SLOT_STEP_MINUTES !== 0
      ) {
        errors.push(fe('duration', 'Use 15 to 180 minutes in 15-minute steps'));
      }
      if (!branchId) errors.push(fe('branchId', 'Choose a branch', 'REQUIRED'));
      if (errors.length) return validationError(errors);
      if (!isTenantBranch(branchId)) return branchNotFound();
      const day = date as string;

      let reason: FreeSlotsReason | null = null;
      if (!t.active) reason = 'TRAINER_INACTIVE';
      else if (onLeave(t.userId, day)) reason = 'ON_LEAVE';
      else if (
        !t.availability.some((s) => s.branchId === branchId && s.dayOfWeek === dayOfWeekOf(day))
      ) {
        reason = 'NO_AVAILABILITY';
      }
      // Rescheduling: the session being moved is not busy (only a BOOKED one of this trainer).
      const moving = findSession(q.get('excludeSessionId'));
      const excluded = moving && booked(moving) && moving.trainerId === t.userId ? moving.id : null;
      const busy = mine(state.sessions).filter(
        (s) =>
          booked(s) &&
          s.id !== excluded &&
          (s.trainerId === t.userId || (!!memberId && s.memberId === memberId)),
      );
      const body: FreeSlots = {
        trainerId: t.userId,
        date: day,
        branchId: branchId as UUID,
        durationMinutes: duration,
        slots: reason
          ? []
          : computeFreeSlots({
              date: day,
              durationMinutes: duration,
              branchId: branchId as UUID,
              availability: t.availability,
              openingHours: openingHoursOf(branchId as UUID),
              busy,
            }),
        reason,
      };
      return HttpResponse.json(body);
    }),

    http.get<IdParams>(apiUrl('/trainers/:id/calendar'), ({ request, params }) => {
      const caller = authorize(request, WITH_TRAINER);
      if (caller instanceof Response) return caller;
      const t = loadTrainer(caller, params.id);
      if (t instanceof Response) return t;
      const from = query(request).get('from');
      const to = query(request).get('to');
      const errors: FieldError[] = [];
      if (!isBusinessDate(from)) errors.push(fe('from', 'Enter a start date', 'REQUIRED'));
      if (!isBusinessDate(to)) errors.push(fe('to', 'Enter an end date', 'REQUIRED'));
      else if (isBusinessDate(from) && (to < from || daysBetween(from, to) > 41)) {
        errors.push(fe('to', 'Up to 42 days, ending on or after the start', 'OUT_OF_RANGE'));
      }
      if (errors.length) return validationError(errors);
      const f = from as string;
      const e = to as string;
      const body: TrainerCalendar = {
        trainerId: t.userId,
        from: f,
        to: e,
        sessions: mine(state.sessions)
          .filter((s) => {
            const { date } = localPartsOf(s.startAt);
            return s.trainerId === t.userId && f <= date && date <= e;
          })
          .sort(byStartAt)
          .map(toSession),
        availability: sortSlots(t.availability),
        leave: mine(state.leave)
          .filter((l) => l.trainerId === t.userId && l.fromDate <= e && f <= l.toDate)
          .sort((a, b) => a.fromDate.localeCompare(b.fromDate))
          .map(toLeave),
      };
      return HttpResponse.json(body);
    }),

    // --- Packages ------------------------------------------------------------
    http.get(apiUrl('/pt-packages'), ({ request }) => {
      const caller = authorize(request, PACKAGE_READ);
      if (caller instanceof Response) return caller;
      const q = query(request);
      const active = q.get('active') ?? 'true';
      const rows = mine(state.packages)
        .filter(
          (p) =>
            (active === 'ALL' || String(p.active) === active) &&
            matches(q.get('search'), p.name, p.description),
        )
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(toPackage);
      return HttpResponse.json(paginate(rows, request));
    }),

    http.get<IdParams>(apiUrl('/pt-packages/:id'), ({ request, params }) => {
      const caller = authorize(request, PACKAGE_READ);
      if (caller instanceof Response) return caller;
      const p = findPackage(params.id);
      return p ? HttpResponse.json(toPackage(p)) : packageNotFound();
    }),

    http.post(apiUrl('/pt-packages'), async ({ request }) => {
      const caller = authorize(request, MANAGE);
      if (caller instanceof Response) return caller;
      const body = await readBody(request);
      const errors = validatePackage(body);
      if (errors instanceof Response) return errors;
      if (errors.length) return validationError(errors);
      const now = new Date().toISOString();
      const p: StoredPackage = {
        tenantId: currentTenantId(),
        id: crypto.randomUUID(),
        ...packageFromBody(body),
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      state.packages.push(p);
      return HttpResponse.json(toPackage(p), { status: 201 });
    }),

    http.put<IdParams>(apiUrl('/pt-packages/:id'), async ({ request, params }) => {
      const caller = authorize(request, MANAGE);
      if (caller instanceof Response) return caller;
      const p = findPackage(params.id);
      if (!p) return packageNotFound();
      const body = await readBody(request);
      const errors = validatePackage(body, p.id);
      if (errors instanceof Response) return errors;
      if (errors.length) return validationError(errors);
      if (!p.active)
        return businessRule('PACKAGE_ARCHIVED', 'Restore the package before editing it');
      Object.assign(p, packageFromBody(body), { updatedAt: new Date().toISOString() });
      return HttpResponse.json(toPackage(p));
    }),

    http.post<IdParams>(apiUrl('/pt-packages/:id/archive'), ({ request, params }) => {
      const caller = authorize(request, MANAGE);
      if (caller instanceof Response) return caller;
      const p = findPackage(params.id);
      if (!p) return packageNotFound();
      p.active = false;
      p.updatedAt = new Date().toISOString();
      return HttpResponse.json(toPackage(p));
    }),

    http.post<IdParams>(apiUrl('/pt-packages/:id/restore'), ({ request, params }) => {
      const caller = authorize(request, MANAGE);
      if (caller instanceof Response) return caller;
      const p = findPackage(params.id);
      if (!p) return packageNotFound();
      p.active = true;
      p.updatedAt = new Date().toISOString();
      return HttpResponse.json(toPackage(p));
    }),

    http.delete<IdParams>(apiUrl('/pt-packages/:id'), ({ request, params }) => {
      const caller = authorize(request, MANAGE);
      if (caller instanceof Response) return caller;
      const p = findPackage(params.id);
      if (!p) return packageNotFound();
      if (soldCount(p.id) > 0) {
        return rule(409, 'PACKAGE_IN_USE', 'This package has been sold; archive it instead');
      }
      state.packages = state.packages.filter((x) => x !== p);
      return new HttpResponse(null, { status: 204 });
    }),

    // --- Member packages -----------------------------------------------------
    http.post(apiUrl('/member-pt-packages'), async ({ request }) => {
      const caller = authorize(request, FRONT_DESK);
      if (caller instanceof Response) return caller;
      const body = await readBody(request);
      const today = todayBusinessDate();
      const errors: FieldError[] = [];
      if (!text(body.memberId)) errors.push(fe('memberId', 'Choose a member', 'REQUIRED'));
      if (!text(body.packageId)) errors.push(fe('packageId', 'Choose a package', 'REQUIRED'));
      if (!isBusinessDate(body.validFrom))
        errors.push(fe('validFrom', 'Enter a start date', 'REQUIRED'));
      else if (body.validFrom > addDays(today, 90)) {
        errors.push(fe('validFrom', 'Start within 90 days', 'TOO_FAR'));
      }
      if (errors.length) return validationError(errors);
      const branch = branchFromRequest(request);
      if (!branch)
        return problem({ status: 400, code: 'BRANCH_REQUIRED', message: 'Choose a branch first' });

      const member = await resolveMember(request, body.memberId);
      if (!member) return memberNotFound();
      if (member.archived) {
        return businessRule('MEMBER_ARCHIVED', 'Restore this member before selling a package');
      }
      const pkg = findPackage(body.packageId);
      if (!pkg) return packageNotFound();
      if (!pkg.active) return businessRule('PACKAGE_ARCHIVED', 'This package is archived');
      const validFrom = body.validFrom as string;
      if (validFrom < today) return businessRule('START_DATE_IN_PAST', 'Start today or later');

      const validUntil = validUntilOf(validFrom, pkg.validityDays);
      const invoice = await createInvoice(request, member, pkg, validFrom, validUntil);
      const mp: StoredMemberPackage = {
        tenantId: currentTenantId(),
        id: crypto.randomUUID(),
        member,
        package: snapshotOf(pkg),
        branchId: branch.id,
        validFrom,
        validUntil,
        ...packagePricing(pkg.price, pkg.taxRatePercent),
        invoiceId: invoice?.id ?? null,
        invoiceNumber: invoice?.number ?? null,
        soldAt: new Date().toISOString(),
        soldByName: actorName(caller),
      };
      state.memberPackages.push(mp);
      return HttpResponse.json(toMemberPackage(mp), { status: 201 });
    }),

    http.get<IdParams>(apiUrl('/member-pt-packages/:id'), ({ request, params }) => {
      const caller = authorize(request, PACKAGE_READ);
      if (caller instanceof Response) return caller;
      const mp = findMemberPackage(params.id);
      return mp ? HttpResponse.json(toMemberPackage(mp)) : memberPackageNotFound();
    }),

    http.get<MemberParams>(
      apiUrl('/members/:memberId/pt-packages'),
      async ({ request, params }) => {
        const caller = authorize(request, PACKAGE_READ);
        if (caller instanceof Response) return caller;
        const member = await resolveMember(request, params.memberId);
        if (!member) return memberNotFound();
        const status = query(request).get('status');
        const rows = memberPackagesSorted(
          mine(state.memberPackages).filter((mp) => mp.member.id === member.id),
        )
          .map(toMemberPackage)
          .filter((mp) => !isOneOf(MEMBER_PT_PACKAGE_STATUSES, status) || mp.status === status);
        return HttpResponse.json(rows);
      },
    ),

    // --- Sessions ------------------------------------------------------------
    http.get(apiUrl('/pt-sessions'), ({ request }) => {
      const caller = authorize(request, WITH_TRAINER);
      if (caller instanceof Response) return caller;
      const q = query(request);
      const trainerId = caller.role === 'TRAINER' ? caller.id : q.get('trainerId');
      const memberId = q.get('memberId');
      const branchId = q.get('branchId');
      const status = q.get('status');
      const from = q.get('from');
      const to = q.get('to');
      const rows = mine(state.sessions)
        .filter((s) => {
          const { date } = localPartsOf(s.startAt);
          return (
            (!trainerId || s.trainerId === trainerId) &&
            (!memberId || s.memberId === memberId) &&
            (!branchId || s.branchId === branchId) &&
            (!isOneOf(PT_SESSION_STATUSES, status) || s.status === status) &&
            (!isBusinessDate(from) || date >= from) &&
            (!isBusinessDate(to) || date <= to)
          );
        })
        .sort(byStartAt)
        .map(toSession);
      return HttpResponse.json(paginate(rows, request));
    }),

    http.get<IdParams>(apiUrl('/pt-sessions/:id'), ({ request, params }) => {
      const caller = authorize(request, WITH_TRAINER);
      if (caller instanceof Response) return caller;
      const s = loadSession(caller, params.id);
      return s instanceof Response ? s : HttpResponse.json(toSession(s));
    }),

    http.post(apiUrl('/pt-sessions'), async ({ request }) => {
      const caller = authorize(request, FRONT_DESK);
      if (caller instanceof Response) return caller;
      const body = await readBody(request);
      const errors: FieldError[] = [];
      if (!text(body.memberPtPackageId)) {
        errors.push(fe('memberPtPackageId', 'Choose a package', 'REQUIRED'));
      }
      if (!text(body.trainerId)) errors.push(fe('trainerId', 'Choose a trainer', 'REQUIRED'));
      if (!text(body.branchId)) errors.push(fe('branchId', 'Choose a branch', 'REQUIRED'));
      const startAt = gridInstant(body.startAt);
      if (!startAt) errors.push(fe('startAt', 'Choose a start time on a 15-minute step'));
      if (errors.length || !startAt) return validationError(errors);

      const mp = findMemberPackage(body.memberPtPackageId);
      if (!mp) return memberPackageNotFound();
      const trainer = findTrainer(body.trainerId);
      if (!trainer) return trainerNotFound();
      if (!isTenantBranch(body.branchId)) return branchNotFound();
      const branchId = body.branchId as UUID;
      const error = bookingError({ mp, trainer, branchId, startAt });
      if (error) return error;

      const now = new Date().toISOString();
      const s: StoredSession = {
        tenantId: currentTenantId(),
        id: crypto.randomUUID(),
        trainerId: trainer.userId,
        memberId: mp.member.id,
        memberPtPackageId: mp.id,
        branchId,
        startAt,
        endAt: addMinutes(startAt, mp.package.sessionDurationMinutes),
        status: 'BOOKED',
        cancelReason: null,
        cancelledAt: null,
        trainerNotes: null,
        createdAt: now,
        updatedAt: now,
      };
      state.sessions.push(s);
      return HttpResponse.json(toSession(s), { status: 201 });
    }),

    http.post<IdParams>(apiUrl('/pt-sessions/:id/reschedule'), async ({ request, params }) => {
      const caller = authorize(request, FRONT_DESK);
      if (caller instanceof Response) return caller;
      const s = findSession(params.id);
      if (!s) return sessionNotFound();
      const body = await readBody(request);
      const startAt = gridInstant(body.startAt);
      if (!startAt) {
        return validationError([fe('startAt', 'Choose a start time on a 15-minute step')]);
      }
      if (startedOrNotBooked(s)) {
        return transitionError('Only booked sessions that have not started can be rescheduled');
      }
      const mp = findMemberPackage(s.memberPtPackageId);
      if (!mp) return memberPackageNotFound();
      const trainer = findTrainer(body.trainerId ?? s.trainerId);
      if (!trainer) return trainerNotFound();
      const branchId = (body.branchId ?? s.branchId) as UUID;
      if (!isTenantBranch(branchId)) return branchNotFound();
      const error = bookingError({ mp, trainer, branchId, startAt, self: s });
      if (error) return error;

      Object.assign(s, {
        trainerId: trainer.userId,
        branchId,
        startAt,
        endAt: addMinutes(startAt, mp.package.sessionDurationMinutes),
        updatedAt: new Date().toISOString(),
      });
      return HttpResponse.json(toSession(s));
    }),

    http.post<IdParams>(apiUrl('/pt-sessions/:id/cancel'), async ({ request, params }) => {
      const caller = authorize(request, FRONT_DESK);
      if (caller instanceof Response) return caller;
      const s = findSession(params.id);
      if (!s) return sessionNotFound();
      const body = await readBody(request);
      const reason = text(body.reason);
      if (!reason) return validationError([fe('reason', 'Enter a reason', 'REQUIRED')]);
      if (reason.length > 200)
        return validationError([fe('reason', 'Keep it to 200 characters', 'TOO_LONG')]);
      if (startedOrNotBooked(s)) {
        return transitionError('Only booked sessions that have not started can be cancelled');
      }
      const now = new Date();
      s.status = isLateCancel(s.startAt, lateCancelHoursOf(s.branchId), now)
        ? 'LATE_CANCELLED'
        : 'CANCELLED';
      s.cancelReason = reason;
      s.cancelledAt = now.toISOString();
      s.updatedAt = s.cancelledAt;
      return HttpResponse.json(toSession(s));
    }),

    http.post<IdParams>(apiUrl('/pt-sessions/:id/complete'), async ({ request, params }) => {
      const caller = authorize(request, WITH_TRAINER);
      if (caller instanceof Response) return caller;
      const s = loadSession(caller, params.id);
      if (s instanceof Response) return s;
      const body = await readBody(request);
      if (
        body.trainerNotes != null &&
        (typeof body.trainerNotes !== 'string' || body.trainerNotes.length > 2000)
      ) {
        return validationError([fe('trainerNotes', 'Keep notes to 2000 characters', 'TOO_LONG')]);
      }
      if (s.status !== 'BOOKED' || new Date(s.startAt).getTime() > Date.now()) {
        return transitionError('Only booked sessions that have started can be completed');
      }
      s.status = 'COMPLETED';
      if (body.trainerNotes !== undefined) s.trainerNotes = optionalText(body.trainerNotes);
      s.updatedAt = new Date().toISOString();
      return HttpResponse.json(toSession(s));
    }),

    http.post<IdParams>(apiUrl('/pt-sessions/:id/no-show'), ({ request, params }) => {
      const caller = authorize(request, WITH_TRAINER);
      if (caller instanceof Response) return caller;
      const s = loadSession(caller, params.id);
      if (s instanceof Response) return s;
      if (s.status !== 'BOOKED' || new Date(s.startAt).getTime() > Date.now()) {
        return transitionError('Only booked sessions that have started can be marked as a no-show');
      }
      s.status = 'NO_SHOW';
      s.updatedAt = new Date().toISOString();
      return HttpResponse.json(toSession(s));
    }),

    http.put<IdParams>(apiUrl('/pt-sessions/:id/notes'), async ({ request, params }) => {
      const caller = authorize(request, WITH_TRAINER);
      if (caller instanceof Response) return caller;
      const s = loadSession(caller, params.id);
      if (s instanceof Response) return s;
      const body = await readBody(request);
      if (
        body.trainerNotes !== null &&
        (typeof body.trainerNotes !== 'string' || body.trainerNotes.length > 2000)
      ) {
        return validationError([fe('trainerNotes', 'Keep notes to 2000 characters', 'TOO_LONG')]);
      }
      if (s.status === 'CANCELLED' || s.status === 'LATE_CANCELLED') {
        return transitionError('Cancelled sessions cannot have notes');
      }
      s.trainerNotes = optionalText(body.trainerNotes);
      s.updatedAt = new Date().toISOString();
      return HttpResponse.json(toSession(s));
    }),

    http.get<MemberParams>(
      apiUrl('/members/:memberId/pt-sessions'),
      async ({ request, params }) => {
        const caller = authorize(request, WITH_TRAINER);
        if (caller instanceof Response) return caller;
        const member = await resolveMember(request, params.memberId);
        if (!member) return memberNotFound();
        const status = query(request).get('status');
        const rows = mine(state.sessions)
          .filter(
            (s) =>
              s.memberId === member.id &&
              (caller.role !== 'TRAINER' || s.trainerId === caller.id) &&
              (!isOneOf(PT_SESSION_STATUSES, status) || s.status === status),
          )
          .sort((a, b) => byStartAt(b, a))
          .map(toSession);
        return HttpResponse.json(paginate(rows, request));
      },
    ),
  ];
}

export const handlers: HttpHandler[] = import.meta.env.DEV ? createHandlers() : [];
