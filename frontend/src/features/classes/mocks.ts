import { http, HttpResponse, type HttpHandler } from 'msw';

import type { FieldError, UUID } from '@/lib/api/types';
import {
  ATLAS_COLOMBO_BRANCH_ID,
  ATLAS_NUGEGODA_BRANCH_ID,
  ATLAS_TENANT_ID,
  PULSE_KANDY_BRANCH_ID,
  PULSE_TENANT_ID,
  apiUrl,
  branchFromRequest,
  businessRule,
  currentTenantId,
  db,
  notFound,
  onMockDbReset,
  paginate,
  problem,
  validationError,
  type MockBranch,
} from '@/mocks/db';

import {
  addDays,
  addMinutes,
  colomboInstant,
  daysBetween,
  endsByMidnight,
  isBusinessDate,
  isoWeekday,
  isTime,
  startOfWeek,
  todayBusinessDate,
} from './lib/dates';
import {
  ATTENDANCE_STATUSES,
  CLASS_COLORS,
  RECURRENCES,
  SESSION_STATUSES,
  type BookingStatus,
  type ClassBooking,
  type ClassColor,
  type ClassSchedule,
  type ClassSession,
  type ClassType,
  type EligibilityCode,
  type Instructor,
  type IsoWeekday,
  type MemberRef,
  type Recurrence,
  type Room,
  type SessionStatus,
} from './types';

/**
 * MSW handlers for the Group Classes API, picked up by src/mocks/registry.ts.
 * CONTRACT: keep paths, shapes, status codes and error codes matching docs/api/classes.md.
 *
 * Seed dates are relative to the current week, so the timetable always has past,
 * today's and upcoming classes. GET /members is NOT mocked here (members feature).
 */

// ---------------------------------------------------------------------------
// Members (mirror the members feature's seed in src/features/members/mocks.ts)
// ---------------------------------------------------------------------------

interface StoredMember extends MemberRef {
  tenantId: UUID;
}

const atlasId = (i: number) => `33333333-0000-0000-0001-${String(i).padStart(12, '0')}`;
const pulseId = (i: number) => `33333333-0000-0000-0002-${String(i).padStart(12, '0')}`;

/** Seeded member ids (same as the members mocks), for tests. */
export const MOCK_MEMBERS = {
  dinesh: '22222222-0000-0000-0000-000000000001',
  piumi: atlasId(1),
  chathura: atlasId(2),
  sanduni: atlasId(3),
  sameeraAtlas: atlasId(4),
  lahiru: atlasId(6),
  nadeesha: atlasId(7),
  isuru: atlasId(8),
  /** ARCHIVED in the members mocks. */
  hiruniJ: atlasId(9),
  nuwan: atlasId(10),
  ishara: atlasId(11),
  ruwan: atlasId(12),
  kavindi: atlasId(13),
  kasun: atlasId(14),
  malsha: atlasId(15),
  tharindu: atlasId(16),
  dineshW: atlasId(18),
  piumiF: atlasId(19),
  sameera: pulseId(40),
  dilhani: pulseId(41),
} as const;

function seedMembers(): StoredMember[] {
  const atlas = (id: UUID, memberNumber: string, fullName: string): StoredMember => ({
    tenantId: ATLAS_TENANT_ID,
    id,
    memberNumber,
    fullName,
  });
  const pulse = (id: UUID, memberNumber: string, fullName: string): StoredMember => ({
    ...atlas(id, memberNumber, fullName),
    tenantId: PULSE_TENANT_ID,
  });
  const m = MOCK_MEMBERS;
  return [
    atlas(m.dinesh, 'MEM-000036', 'Dinesh Perera'),
    atlas(m.piumi, 'MEM-000035', 'Piumi Herath'),
    atlas(m.chathura, 'MEM-000034', 'Chathura Silva'),
    atlas(m.sanduni, 'MEM-000033', 'Sanduni Ekanayake'),
    atlas(m.sameeraAtlas, 'MEM-000032', 'Sameera Gunawardena'),
    atlas(m.lahiru, 'MEM-000030', 'Lahiru Wijesinghe'),
    atlas(m.nadeesha, 'MEM-000029', 'Nadeesha Fernando'),
    atlas(m.isuru, 'MEM-000028', 'Isuru Dissanayake'),
    atlas(m.hiruniJ, 'MEM-000027', 'Hiruni Jayawardena'),
    atlas(m.nuwan, 'MEM-000026', 'Nuwan Senanayake'),
    atlas(m.ishara, 'MEM-000025', 'Ishara Rajapaksha'),
    atlas(m.ruwan, 'MEM-000024', 'Ruwan Perera'),
    atlas(m.kavindi, 'MEM-000023', 'Kavindi Herath'),
    atlas(m.kasun, 'MEM-000022', 'Kasun Silva'),
    atlas(m.malsha, 'MEM-000021', 'Malsha Ekanayake'),
    atlas(m.tharindu, 'MEM-000020', 'Tharindu Gunawardena'),
    atlas(m.dineshW, 'MEM-000018', 'Dinesh Wijesinghe'),
    atlas(m.piumiF, 'MEM-000017', 'Piumi Fernando'),
    pulse(m.sameera, 'MEM-000004', 'Sameera Gunawardena'),
    pulse(m.dilhani, 'MEM-000003', 'Dilhani Bandara'),
  ];
}

const memberRef = ({ id, memberNumber, fullName }: StoredMember): MemberRef => ({
  id,
  memberNumber,
  fullName,
});

/** Classes' seeded members as MemberRefs per tenant, for the drift test. */
export const MOCK_MEMBER_REFS = {
  atlas: seedMembers()
    .filter((m) => m.tenantId === ATLAS_TENANT_ID)
    .map(memberRef),
  pulse: seedMembers()
    .filter((m) => m.tenantId === PULSE_TENANT_ID)
    .map(memberRef),
};

/**
 * What Module 5's MembershipValidationApi.checkAccess (at the session start) and the
 * plan's includesClasses flag would answer.
 * TODO(classes): replace with Member 3's MembershipValidationApi when it exists.
 * `onlyBranch`: the plan covers that branch only (else BRANCH_NOT_ALLOWED).
 * `allowedUntil`: off-peak plan; sessions starting at or after it → OUTSIDE_ALLOWED_TIME.
 */
type MockEligibility = { code: EligibilityCode } | { onlyBranch: UUID } | { allowedUntil: string };

export const MOCK_ELIGIBILITY: Readonly<Record<UUID, MockEligibility>> = {
  [MOCK_MEMBERS.sameeraAtlas]: { code: 'NO_MEMBERSHIP' },
  [MOCK_MEMBERS.lahiru]: { code: 'NOT_STARTED' },
  [MOCK_MEMBERS.sanduni]: { code: 'EXPIRED' },
  [MOCK_MEMBERS.nadeesha]: { code: 'FROZEN' },
  [MOCK_MEMBERS.dineshW]: { code: 'CANCELLED' },
  [MOCK_MEMBERS.chathura]: { onlyBranch: ATLAS_NUGEGODA_BRANCH_ID },
  [MOCK_MEMBERS.piumiF]: { allowedUntil: '16:00' },
  [MOCK_MEMBERS.hiruniJ]: { code: 'MEMBER_ARCHIVED' },
  [MOCK_MEMBERS.isuru]: { code: 'CLASSES_NOT_INCLUDED' },
};

const ELIGIBILITY_DETAIL: Record<EligibilityCode, string> = {
  NO_MEMBERSHIP: 'Member has no membership',
  NOT_STARTED: 'Membership starts after the class date',
  EXPIRED: 'Membership expired before the class date',
  FROZEN: 'Membership is frozen on the class date',
  CANCELLED: 'Membership has been cancelled',
  BRANCH_NOT_ALLOWED: 'Membership does not cover this branch',
  OUTSIDE_ALLOWED_TIME: 'Membership does not allow access at the class time',
  MEMBER_ARCHIVED: 'Member is archived',
  CLASSES_NOT_INCLUDED: 'Membership plan does not include group classes',
};

function eligibilityFailure(
  memberId: UUID,
  session: Pick<StoredSession, 'branchId' | 'startTime'>,
): EligibilityCode | null {
  const rule = MOCK_ELIGIBILITY[memberId];
  if (!rule) return null;
  if ('code' in rule) return rule.code;
  if ('onlyBranch' in rule)
    return rule.onlyBranch === session.branchId ? null : 'BRANCH_NOT_ALLOWED';
  return session.startTime < rule.allowedUntil ? null : 'OUTSIDE_ALLOWED_TIME';
}

// ---------------------------------------------------------------------------
// Instructors
// ---------------------------------------------------------------------------

/**
 * TODO(classes): replace with Member 3's TrainerApi (Module 6).
 * The first Atlas instructor is the mock-auth TRAINER account.
 */
export const MOCK_INSTRUCTORS: Record<'atlas' | 'pulse', Instructor[]> = {
  atlas: [
    { id: '00000000-0000-0000-0000-000000000004', fullName: 'Kasun Jayasuriya' },
    { id: '77777777-0000-0000-0001-000000000002', fullName: 'Hiruni Wickramasinghe' },
    { id: '77777777-0000-0000-0001-000000000003', fullName: 'Ravindu Peiris' },
  ],
  pulse: [{ id: '77777777-0000-0000-0002-000000000001', fullName: 'Amaya Ratnayake' }],
};

function instructorsOf(tenantId: UUID): Instructor[] {
  return tenantId === ATLAS_TENANT_ID
    ? MOCK_INSTRUCTORS.atlas
    : tenantId === PULSE_TENANT_ID
      ? MOCK_INSTRUCTORS.pulse
      : [];
}

// ---------------------------------------------------------------------------
// Stored records (tenantId is internal; it never goes over the wire)
// ---------------------------------------------------------------------------

interface StoredRoom {
  tenantId: UUID;
  id: UUID;
  branchId: UUID;
  name: string;
  capacity: number;
  active: boolean;
}

interface StoredType extends ClassType {
  tenantId: UUID;
}

interface StoredSchedule {
  tenantId: UUID;
  id: UUID;
  branchId: UUID;
  classTypeId: UUID;
  roomId: UUID;
  instructorId: UUID;
  recurrence: Recurrence;
  daysOfWeek: IsoWeekday[];
  startDate: string;
  endDate: string | null;
  startTime: string;
  durationMinutes: number;
  capacity: number;
}

interface StoredSession {
  tenantId: UUID;
  id: UUID;
  scheduleId: UUID;
  branchId: UUID;
  classTypeId: UUID;
  roomId: UUID;
  instructorId: UUID;
  date: string;
  startTime: string;
  durationMinutes: number;
  capacity: number;
  cancelReason: string | null;
}

interface StoredBooking {
  tenantId: UUID;
  id: UUID;
  sessionId: UUID;
  memberId: UUID;
  status: BookingStatus;
  waitlistPosition: number | null;
  bookedAt: string;
  cancelledAt: string | null;
}

interface ClassesState {
  members: StoredMember[];
  rooms: StoredRoom[];
  types: StoredType[];
  schedules: StoredSchedule[];
  sessions: StoredSession[];
  bookings: StoredBooking[];
  nextId: number;
}

function newId(state: ClassesState, kind: string): UUID {
  state.nextId += 1;
  return `${kind}0000000-0000-4000-8000-${String(state.nextId).padStart(12, '0')}`;
}

// Fixed ids for tests.
export const MOCK_ROOMS = {
  studioA: 'c1000000-0000-0000-0000-000000000001',
  spinRoom: 'c1000000-0000-0000-0000-000000000002',
  oldStudio: 'c1000000-0000-0000-0000-000000000003',
  studioB: 'c1000000-0000-0000-0000-000000000004',
  mainHall: 'c1000000-0000-0000-0000-000000000005',
} as const;

export const MOCK_TYPES = {
  yoga: 'c2000000-0000-0000-0000-000000000001',
  hiit: 'c2000000-0000-0000-0000-000000000002',
  spin: 'c2000000-0000-0000-0000-000000000003',
  zumba: 'c2000000-0000-0000-0000-000000000004',
  pilates: 'c2000000-0000-0000-0000-000000000005',
  boxercise: 'c2000000-0000-0000-0000-000000000006',
  pulseYoga: 'c2000000-0000-0000-0000-000000000007',
} as const;

/** Sessions with a fixed role in the seed (always in the future). */
export const MOCK_SESSIONS = {
  /** Spin, tomorrow 07:00, capacity 4: full with 2 on the waitlist. */
  full: 'c4000000-0000-0000-0000-000000000001',
  /** Zumba, the day after tomorrow 09:00, plenty of spots. */
  open: 'c4000000-0000-0000-0000-000000000002',
  /** HIIT next Tuesday, cancelled. */
  cancelled: 'c4000000-0000-0000-0000-000000000003',
  /** Pulse Studio yoga (another tenant). */
  pulse: 'c4000000-0000-0000-0000-000000000004',
} as const;

function seed(): ClassesState {
  const state: ClassesState = {
    members: seedMembers(),
    rooms: [],
    types: [],
    schedules: [],
    sessions: [],
    bookings: [],
    nextId: 0,
  };
  const A = ATLAS_TENANT_ID;
  const P = PULSE_TENANT_ID;
  const [kasun, hiruni, ravindu] = MOCK_INSTRUCTORS.atlas.map((i) => i.id) as [UUID, UUID, UUID];
  const amaya = MOCK_INSTRUCTORS.pulse[0]?.id ?? '';

  const room = (
    tenantId: UUID,
    id: UUID,
    branchId: UUID,
    name: string,
    capacity: number,
    active = true,
  ) => state.rooms.push({ tenantId, id, branchId, name, capacity, active });
  room(A, MOCK_ROOMS.studioA, ATLAS_COLOMBO_BRANCH_ID, 'Studio A', 20);
  room(A, MOCK_ROOMS.spinRoom, ATLAS_COLOMBO_BRANCH_ID, 'Spin Room', 12);
  room(A, MOCK_ROOMS.oldStudio, ATLAS_COLOMBO_BRANCH_ID, 'Old Studio', 10, false);
  room(A, MOCK_ROOMS.studioB, ATLAS_NUGEGODA_BRANCH_ID, 'Studio B', 15);
  room(P, MOCK_ROOMS.mainHall, PULSE_KANDY_BRANCH_ID, 'Main Hall', 25);

  const type = (
    tenantId: UUID,
    id: UUID,
    name: string,
    color: ClassColor,
    defaultDurationMinutes: number,
    defaultCapacity: number,
    description: string | null,
    active = true,
  ) =>
    state.types.push({
      tenantId,
      id,
      name,
      description,
      color,
      defaultDurationMinutes,
      defaultCapacity,
      active,
    });
  type(A, MOCK_TYPES.yoga, 'Yoga', 'SUCCESS', 60, 20, 'Mobility, balance and breathing');
  type(A, MOCK_TYPES.hiit, 'HIIT', 'DANGER', 45, 16, 'High-intensity interval training');
  type(A, MOCK_TYPES.spin, 'Spin', 'BRAND', 45, 12, 'Indoor cycling');
  type(A, MOCK_TYPES.zumba, 'Zumba', 'WARNING', 60, 20, null);
  type(A, MOCK_TYPES.pilates, 'Pilates', 'INFO', 50, 15, 'Core strength and posture');
  type(A, MOCK_TYPES.boxercise, 'Boxercise', 'NEUTRAL', 45, 12, null, false);
  type(P, MOCK_TYPES.pulseYoga, 'Yoga', 'SUCCESS', 60, 10, null);

  const today = todayBusinessDate();
  const monday = startOfWeek(today);

  const schedule = (s: Omit<StoredSchedule, 'id'>, fixedSessionId?: UUID) => {
    const stored: StoredSchedule = { ...s, id: newId(state, 'c3') };
    state.schedules.push(stored);
    generateSessions(state, stored, fixedSessionId);
    return stored;
  };
  const weekly = (
    branchId: UUID,
    classTypeId: UUID,
    roomId: UUID,
    instructorId: UUID,
    daysOfWeek: IsoWeekday[],
    startTime: string,
    durationMinutes: number,
    capacity: number,
    tenantId: UUID = A,
  ) =>
    schedule({
      tenantId,
      branchId,
      classTypeId,
      roomId,
      instructorId,
      recurrence: 'WEEKLY',
      daysOfWeek,
      startDate: addDays(monday, -7),
      endDate: addDays(monday, 27),
      startTime,
      durationMinutes,
      capacity,
    });
  const once = (
    sessionId: UUID,
    classTypeId: UUID,
    roomId: UUID,
    instructorId: UUID,
    date: string,
    startTime: string,
    durationMinutes: number,
    capacity: number,
  ) =>
    schedule(
      {
        tenantId: A,
        branchId: ATLAS_COLOMBO_BRANCH_ID,
        classTypeId,
        roomId,
        instructorId,
        recurrence: 'ONCE',
        daysOfWeek: [],
        startDate: date,
        endDate: null,
        startTime,
        durationMinutes,
        capacity,
      },
      sessionId,
    );

  const C = ATLAS_COLOMBO_BRANCH_ID;
  const yoga = weekly(C, MOCK_TYPES.yoga, MOCK_ROOMS.studioA, kasun, [1, 3, 5], '06:30', 60, 20);
  const hiit = weekly(C, MOCK_TYPES.hiit, MOCK_ROOMS.studioA, ravindu, [2, 4], '18:00', 45, 16);
  const spin = weekly(C, MOCK_TYPES.spin, MOCK_ROOMS.spinRoom, hiruni, [1, 3], '17:30', 45, 12);
  once(
    MOCK_SESSIONS.full,
    MOCK_TYPES.spin,
    MOCK_ROOMS.spinRoom,
    ravindu,
    addDays(today, 1),
    '07:00',
    30,
    4,
  );
  once(
    MOCK_SESSIONS.open,
    MOCK_TYPES.zumba,
    MOCK_ROOMS.studioA,
    hiruni,
    addDays(today, 2),
    '09:00',
    60,
    20,
  );
  const pilates = weekly(
    ATLAS_NUGEGODA_BRANCH_ID,
    MOCK_TYPES.pilates,
    MOCK_ROOMS.studioB,
    kasun,
    [3, 6],
    '18:00',
    50,
    15,
  );
  const pulseYoga = weekly(
    PULSE_KANDY_BRANCH_ID,
    MOCK_TYPES.pulseYoga,
    MOCK_ROOMS.mainHall,
    amaya,
    [4],
    '07:00',
    60,
    10,
    P,
  );

  // Fixed ids for the cancelled HIIT (next Tuesday) and the first Pulse session.
  const nextTuesday = addDays(monday, 8);
  const cancelled = state.sessions.find((s) => s.scheduleId === hiit.id && s.date === nextTuesday);
  if (cancelled) {
    cancelled.id = MOCK_SESSIONS.cancelled;
    cancelled.cancelReason = 'Instructor on leave';
  }
  const firstPulse = state.sessions.find((s) => s.scheduleId === pulseYoga.id && s.date >= today);
  if (firstPulse) firstPulse.id = MOCK_SESSIONS.pulse;

  const m = MOCK_MEMBERS;
  const book = (
    sessionId: UUID,
    memberId: UUID,
    status: BookingStatus,
    waitlistPosition: number | null = null,
  ) => {
    const session = state.sessions.find((s) => s.id === sessionId);
    if (!session) return;
    state.bookings.push({
      tenantId: session.tenantId,
      id: newId(state, 'c5'),
      sessionId,
      memberId,
      status,
      waitlistPosition,
      bookedAt: colomboInstant(addDays(session.date, -2), '10:00'),
      cancelledAt:
        status === 'CANCELLED' ? colomboInstant(addDays(session.date, -1), '12:00') : null,
    });
  };
  const sessionsOf = (scheduleId: UUID) =>
    state.sessions.filter((s) => s.scheduleId === scheduleId);
  const ended = (s: StoredSession) => sessionStatus(s) === 'COMPLETED';

  for (const s of sessionsOf(yoga.id)) {
    book(s.id, m.dinesh, ended(s) ? 'ATTENDED' : 'BOOKED');
    book(s.id, m.piumi, ended(s) ? 'NO_SHOW' : 'BOOKED');
    book(s.id, m.ruwan, ended(s) ? 'ATTENDED' : 'BOOKED');
  }
  for (const s of sessionsOf(spin.id)) {
    book(s.id, m.nuwan, ended(s) ? 'ATTENDED' : 'BOOKED');
    book(s.id, m.kavindi, ended(s) ? 'ATTENDED' : 'BOOKED');
  }
  for (const s of sessionsOf(hiit.id)
    .filter((s) => !ended(s) && !s.cancelReason)
    .slice(0, 2)) {
    book(s.id, m.tharindu, 'BOOKED');
  }
  book(MOCK_SESSIONS.cancelled, m.ruwan, 'CANCELLED');
  for (const memberId of [m.dinesh, m.piumi, m.nuwan, m.ruwan])
    book(MOCK_SESSIONS.full, memberId, 'BOOKED');
  book(MOCK_SESSIONS.full, m.kavindi, 'WAITLISTED', 1);
  book(MOCK_SESSIONS.full, m.malsha, 'WAITLISTED', 2);
  book(MOCK_SESSIONS.open, m.piumi, 'BOOKED');
  for (const s of sessionsOf(pilates.id)) {
    book(s.id, m.ishara, ended(s) ? 'ATTENDED' : 'BOOKED');
    book(s.id, m.kasun, ended(s) ? 'NO_SHOW' : 'BOOKED');
  }
  for (const s of sessionsOf(pulseYoga.id)) {
    book(s.id, m.sameera, ended(s) ? 'ATTENDED' : 'BOOKED');
    book(s.id, m.dilhani, ended(s) ? 'ATTENDED' : 'BOOKED');
  }
  return state;
}

/** Dates a schedule produces: every matching weekday (WEEKLY) or the single date (ONCE). */
function scheduleDates(
  s: Pick<StoredSchedule, 'recurrence' | 'daysOfWeek' | 'startDate' | 'endDate'>,
): string[] {
  if (s.recurrence === 'ONCE') return [s.startDate];
  const dates: string[] = [];
  const end = s.endDate ?? s.startDate;
  for (let d = s.startDate; d <= end; d = addDays(d, 1)) {
    if (s.daysOfWeek.includes(isoWeekday(d))) dates.push(d);
  }
  return dates;
}

function generateSessions(state: ClassesState, s: StoredSchedule, fixedId?: UUID): number {
  const dates = scheduleDates(s);
  dates.forEach((date, i) =>
    state.sessions.push({
      tenantId: s.tenantId,
      id: i === 0 && fixedId ? fixedId : newId(state, 'c4'),
      scheduleId: s.id,
      branchId: s.branchId,
      classTypeId: s.classTypeId,
      roomId: s.roomId,
      instructorId: s.instructorId,
      date,
      startTime: s.startTime,
      durationMinutes: s.durationMinutes,
      capacity: s.capacity,
      cancelReason: null,
    }),
  );
  return dates.length;
}

let state = seed();
onMockDbReset(() => {
  state = seed();
});

// ---------------------------------------------------------------------------
// Derived values and DTOs
// ---------------------------------------------------------------------------

const ACTIVE_BOOKING: readonly BookingStatus[] = ['BOOKED', 'ATTENDED', 'NO_SHOW'];

// Function declarations: the seed (above) already needs them.
function endsAt(s: StoredSession): string {
  const start = Date.parse(colomboInstant(s.date, s.startTime));
  return new Date(start + s.durationMinutes * 60_000).toISOString();
}

function hasStarted(s: StoredSession): boolean {
  return Date.parse(colomboInstant(s.date, s.startTime)) <= Date.now();
}

function sessionStatus(s: StoredSession): SessionStatus {
  if (s.cancelReason !== null) return 'CANCELLED';
  return Date.parse(endsAt(s)) <= Date.now() ? 'COMPLETED' : 'SCHEDULED';
}

const branchName = (id: UUID) => db.branches.find((b) => b.id === id)?.name ?? '';

function roomDto({ tenantId: _t, ...room }: StoredRoom): Room {
  return { ...room, branchName: branchName(room.branchId) };
}

function typeDto({ tenantId: _t, ...type }: StoredType): ClassType {
  return type;
}

function typeRef(id: UUID) {
  const t = state.types.find((x) => x.id === id);
  return { id, name: t?.name ?? '', color: t?.color ?? 'NEUTRAL' };
}

function roomRef(id: UUID) {
  return { id, name: state.rooms.find((r) => r.id === id)?.name ?? '' };
}

function instructor(tenantId: UUID, id: UUID): Instructor {
  return instructorsOf(tenantId).find((i) => i.id === id) ?? { id, fullName: 'Unknown instructor' };
}

function bookingsOf(sessionId: UUID) {
  return state.bookings.filter((b) => b.sessionId === sessionId);
}

function sessionDto(s: StoredSession): ClassSession {
  const bookings = bookingsOf(s.id);
  const bookedCount = bookings.filter((b) => ACTIVE_BOOKING.includes(b.status)).length;
  return {
    id: s.id,
    scheduleId: s.scheduleId,
    branchId: s.branchId,
    branchName: branchName(s.branchId),
    classType: typeRef(s.classTypeId),
    room: roomRef(s.roomId),
    instructor: instructor(s.tenantId, s.instructorId),
    date: s.date,
    startTime: s.startTime,
    endTime: addMinutes(s.startTime, s.durationMinutes),
    startsAt: colomboInstant(s.date, s.startTime),
    capacity: s.capacity,
    bookedCount,
    spotsLeft: Math.max(s.capacity - bookedCount, 0),
    waitlistCount: bookings.filter((b) => b.status === 'WAITLISTED').length,
    status: sessionStatus(s),
    cancelReason: s.cancelReason,
  };
}

function scheduleDto(s: StoredSchedule): ClassSchedule {
  return {
    id: s.id,
    branchId: s.branchId,
    classType: typeRef(s.classTypeId),
    room: roomRef(s.roomId),
    instructor: instructor(s.tenantId, s.instructorId),
    recurrence: s.recurrence,
    daysOfWeek: s.daysOfWeek,
    startDate: s.startDate,
    endDate: s.endDate,
    startTime: s.startTime,
    durationMinutes: s.durationMinutes,
    capacity: s.capacity,
    sessionCount: state.sessions.filter((x) => x.scheduleId === s.id).length,
  };
}

function bookingDto(b: StoredBooking): ClassBooking {
  const session = state.sessions.find((s) => s.id === b.sessionId);
  const member = state.members.find((m) => m.id === b.memberId);
  return {
    id: b.id,
    session: {
      id: b.sessionId,
      classTypeName: session ? typeRef(session.classTypeId).name : '',
      date: session?.date ?? '',
      startTime: session?.startTime ?? '',
      branchName: session ? branchName(session.branchId) : '',
      status: session ? sessionStatus(session) : 'CANCELLED',
    },
    member: member ? memberRef(member) : { id: b.memberId, memberNumber: '', fullName: '' },
    status: b.status,
    waitlistPosition: b.waitlistPosition,
    bookedAt: b.bookedAt,
    cancelledAt: b.cancelledAt,
  };
}

const BOOKING_ORDER: Record<BookingStatus, number> = {
  BOOKED: 0,
  ATTENDED: 0,
  NO_SHOW: 0,
  WAITLISTED: 1,
  CANCELLED: 2,
};

function sortBookings(bookings: StoredBooking[]): StoredBooking[] {
  return [...bookings].sort(
    (a, b) =>
      BOOKING_ORDER[a.status] - BOOKING_ORDER[b.status] ||
      (a.waitlistPosition ?? 0) - (b.waitlistPosition ?? 0) ||
      a.bookedAt.localeCompare(b.bookedAt),
  );
}

// ---------------------------------------------------------------------------
// Request helpers
// ---------------------------------------------------------------------------

const inTenant = <T extends { tenantId: UUID }>(items: T[]) =>
  items.filter((x) => x.tenantId === currentTenantId());

const branchRequired = () =>
  problem({ status: 400, code: 'BRANCH_REQUIRED', message: 'Select a branch first' });

async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function searchParams(request: Request) {
  return new URL(request.url).searchParams;
}

function activeFilter(request: Request): boolean | null {
  const v = searchParams(request).get('active');
  return v === 'true' ? true : v === 'false' ? false : null;
}

const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);

// ---------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------

function validateRoom(body: Record<string, unknown>): FieldError[] {
  const errors: FieldError[] = [];
  const name = str(body.name);
  if (!name) errors.push({ field: 'name', message: 'Name is required' });
  else if (name.length > 60) errors.push({ field: 'name', message: 'At most 60 characters' });
  if (!isInt(body.capacity, 1, 500))
    errors.push({ field: 'capacity', message: 'Capacity must be a whole number from 1 to 500' });
  return errors;
}

function saveRoom(branch: MockBranch, body: Record<string, unknown>, existing?: StoredRoom) {
  const errors = validateRoom(body);
  if (errors.length) return validationError(errors);
  const name = str(body.name);
  const taken = inTenant(state.rooms).some(
    (r) =>
      r.branchId === branch.id &&
      r.id !== existing?.id &&
      r.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken)
    return problem({
      status: 409,
      code: 'ROOM_NAME_TAKEN',
      message: `A room called ${name} already exists`,
    });
  const values = {
    name,
    capacity: body.capacity as number,
    active: typeof body.active === 'boolean' ? body.active : true,
  };
  if (existing) {
    Object.assign(existing, values);
    return HttpResponse.json(roomDto(existing));
  }
  const room: StoredRoom = {
    tenantId: currentTenantId(),
    id: newId(state, 'c1'),
    branchId: branch.id,
    ...values,
  };
  state.rooms.push(room);
  return HttpResponse.json(roomDto(room), { status: 201 });
}

// ---------------------------------------------------------------------------
// Class types
// ---------------------------------------------------------------------------

function validateType(body: Record<string, unknown>): FieldError[] {
  const errors: FieldError[] = [];
  const name = str(body.name);
  if (!name) errors.push({ field: 'name', message: 'Name is required' });
  else if (name.length > 60) errors.push({ field: 'name', message: 'At most 60 characters' });
  if (str(body.description).length > 500)
    errors.push({ field: 'description', message: 'At most 500 characters' });
  if (!(CLASS_COLORS as readonly unknown[]).includes(body.color))
    errors.push({ field: 'color', message: 'Choose a colour' });
  if (!isInt(body.defaultDurationMinutes, 15, 240))
    errors.push({ field: 'defaultDurationMinutes', message: 'Duration must be 15 to 240 minutes' });
  if (!isInt(body.defaultCapacity, 1, 500))
    errors.push({
      field: 'defaultCapacity',
      message: 'Capacity must be a whole number from 1 to 500',
    });
  return errors;
}

function saveType(body: Record<string, unknown>, existing?: StoredType) {
  const errors = validateType(body);
  if (errors.length) return validationError(errors);
  const name = str(body.name);
  const taken = inTenant(state.types).some(
    (t) => t.id !== existing?.id && t.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken)
    return problem({
      status: 409,
      code: 'CLASS_TYPE_NAME_TAKEN',
      message: `A class type called ${name} already exists`,
    });
  const values = {
    name,
    description: str(body.description) || null,
    color: body.color as ClassColor,
    defaultDurationMinutes: body.defaultDurationMinutes as number,
    defaultCapacity: body.defaultCapacity as number,
    active: typeof body.active === 'boolean' ? body.active : true,
  };
  if (existing) {
    Object.assign(existing, values);
    return HttpResponse.json(typeDto(existing));
  }
  const type: StoredType = { tenantId: currentTenantId(), id: newId(state, 'c2'), ...values };
  state.types.push(type);
  return HttpResponse.json(typeDto(type), { status: 201 });
}

// ---------------------------------------------------------------------------
// Schedules
// ---------------------------------------------------------------------------

const MAX_SCHEDULE_DAYS = 12 * 7;

function createSchedule(branch: MockBranch, body: Record<string, unknown>) {
  const errors: FieldError[] = [];
  const today = todayBusinessDate();
  const recurrence = body.recurrence as Recurrence;
  if (!(RECURRENCES as readonly unknown[]).includes(recurrence))
    errors.push({ field: 'recurrence', message: 'Choose weekly or one-time' });
  if (!str(body.classTypeId)) errors.push({ field: 'classTypeId', message: 'Choose a class type' });
  if (!str(body.roomId)) errors.push({ field: 'roomId', message: 'Choose a room' });
  if (!str(body.instructorId))
    errors.push({ field: 'instructorId', message: 'Choose an instructor' });
  const days = Array.isArray(body.daysOfWeek) ? (body.daysOfWeek as unknown[]) : [];
  if (
    recurrence === 'WEEKLY' &&
    (days.length === 0 || new Set(days).size !== days.length || !days.every((d) => isInt(d, 1, 7)))
  )
    errors.push({ field: 'daysOfWeek', message: 'Choose at least one day' });
  if (!isBusinessDate(body.startDate)) errors.push({ field: 'startDate', message: 'Enter a date' });
  else if (body.startDate < today)
    errors.push({ field: 'startDate', message: 'Date cannot be in the past' });
  if (recurrence === 'WEEKLY') {
    if (!isBusinessDate(body.endDate))
      errors.push({ field: 'endDate', message: 'Enter an end date' });
    else if (isBusinessDate(body.startDate)) {
      if (body.endDate < body.startDate)
        errors.push({ field: 'endDate', message: 'End date must be on or after the start date' });
      else if (daysBetween(body.startDate, body.endDate) > MAX_SCHEDULE_DAYS)
        errors.push({ field: 'endDate', message: 'At most 12 weeks after the start date' });
    }
  }
  if (!isTime(body.startTime)) errors.push({ field: 'startTime', message: 'Enter a time' });
  if (!isInt(body.durationMinutes, 15, 240))
    errors.push({ field: 'durationMinutes', message: 'Duration must be 15 to 240 minutes' });
  else if (isTime(body.startTime) && !endsByMidnight(body.startTime, body.durationMinutes))
    errors.push({ field: 'durationMinutes', message: 'Class must end by midnight' });
  if (!isInt(body.capacity, 1, 500))
    errors.push({ field: 'capacity', message: 'Capacity must be a whole number of at least 1' });
  if (errors.length) return validationError(errors);

  const type = inTenant(state.types).find((t) => t.id === body.classTypeId);
  if (!type) return notFound('CLASS_TYPE_NOT_FOUND', 'Class type not found');
  const room = inTenant(state.rooms).find((r) => r.id === body.roomId && r.branchId === branch.id);
  if (!room) return notFound('ROOM_NOT_FOUND', 'Room not found');
  const teacher = instructorsOf(currentTenantId()).find((i) => i.id === body.instructorId);
  if (!teacher) return notFound('INSTRUCTOR_NOT_FOUND', 'Instructor not found');
  if (!type.active) return businessRule('TYPE_INACTIVE', `${type.name} is inactive`);
  if (!room.active) return businessRule('ROOM_INACTIVE', `${room.name} is inactive`);
  if ((body.capacity as number) > room.capacity)
    return businessRule(
      'CAPACITY_EXCEEDS_ROOM',
      `${room.name} holds at most ${room.capacity} people`,
    );

  const schedule: StoredSchedule = {
    tenantId: currentTenantId(),
    id: newId(state, 'c3'),
    branchId: branch.id,
    classTypeId: type.id,
    roomId: room.id,
    instructorId: teacher.id,
    recurrence,
    daysOfWeek: recurrence === 'WEEKLY' ? ([...days].sort() as IsoWeekday[]) : [],
    startDate: body.startDate as string,
    endDate: recurrence === 'WEEKLY' ? (body.endDate as string) : null,
    startTime: body.startTime as string,
    durationMinutes: body.durationMinutes as number,
    capacity: body.capacity as number,
  };
  if (scheduleDates(schedule).length === 0)
    return businessRule(
      'NO_SESSIONS',
      'None of the chosen days fall between the start and end date',
    );
  state.schedules.push(schedule);
  generateSessions(state, schedule);
  return HttpResponse.json(scheduleDto(schedule), { status: 201 });
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

const MAX_PAGE_SIZE = 500;

function listSessions(request: Request, branch: MockBranch) {
  const p = searchParams(request);
  const from = p.get('from');
  const to = p.get('to');
  const errors: FieldError[] = [];
  if (!isBusinessDate(from)) errors.push({ field: 'from', message: 'from is required' });
  if (!isBusinessDate(to)) errors.push({ field: 'to', message: 'to is required' });
  if (errors.length || !from || !to) return validationError(errors);
  const size = Number(p.get('size') ?? 20);
  if (size > MAX_PAGE_SIZE)
    return validationError([{ field: 'size', message: `At most ${MAX_PAGE_SIZE}` }]);

  const typeId = p.get('classTypeId');
  const instructorId = p.get('instructorId');
  const roomId = p.get('roomId');
  const status = p.get('status');
  const search = (p.get('search') ?? '').trim().toLowerCase();

  const rows = inTenant(state.sessions)
    .filter((s) => s.branchId === branch.id && s.date >= from && s.date <= to)
    .filter((s) => !typeId || s.classTypeId === typeId)
    .filter((s) => !instructorId || s.instructorId === instructorId)
    .filter((s) => !roomId || s.roomId === roomId)
    .map(sessionDto)
    .filter(
      (s) =>
        !status || !(SESSION_STATUSES as readonly string[]).includes(status) || s.status === status,
    )
    .filter(
      (s) =>
        !search ||
        s.classType.name.toLowerCase().includes(search) ||
        s.instructor.fullName.toLowerCase().includes(search),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  return HttpResponse.json(paginate(rows, request));
}

const findSession = (id: unknown) => inTenant(state.sessions).find((s) => s.id === id);
const sessionNotFound = () => notFound('SESSION_NOT_FOUND', 'Class not found');

function cancelSession(session: StoredSession, body: Record<string, unknown>) {
  const reason = str(body.reason);
  if (!reason) return validationError([{ field: 'reason', message: 'Give a reason' }]);
  if (reason.length > 200)
    return validationError([{ field: 'reason', message: 'At most 200 characters' }]);
  if (sessionStatus(session) !== 'SCHEDULED' || hasStarted(session))
    return businessRule('SESSION_NOT_OPEN', 'Only upcoming classes can be cancelled');
  const now = new Date().toISOString();
  session.cancelReason = reason;
  for (const b of bookingsOf(session.id)) {
    if (b.status === 'BOOKED' || b.status === 'WAITLISTED') {
      b.status = 'CANCELLED';
      b.waitlistPosition = null;
      b.cancelledAt = now;
    }
  }
  return HttpResponse.json(sessionDto(session));
}

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

function bookMember(session: StoredSession, body: Record<string, unknown>) {
  const memberId = str(body.memberId);
  if (!memberId) return validationError([{ field: 'memberId', message: 'Choose a member' }]);
  const member = inTenant(state.members).find((m) => m.id === memberId);
  if (!member) return notFound('MEMBER_NOT_FOUND', 'Member not found');
  const status = sessionStatus(session);
  if (status === 'CANCELLED')
    return businessRule('SESSION_CANCELLED', 'This class has been cancelled');
  if (status === 'COMPLETED' || hasStarted(session))
    return businessRule('SESSION_NOT_OPEN', 'This class has already started');
  const bookings = bookingsOf(session.id);
  if (
    bookings.some(
      (b) => b.memberId === memberId && b.status !== 'CANCELLED' && b.status !== 'NO_SHOW',
    )
  )
    return problem({
      status: 409,
      code: 'ALREADY_BOOKED',
      message: `${member.fullName} is already booked for this class`,
    });
  const failure = eligibilityFailure(memberId, session);
  if (failure) return businessRule(failure, ELIGIBILITY_DETAIL[failure]);

  const dto = sessionDto(session);
  const full = dto.spotsLeft === 0;
  const booking: StoredBooking = {
    tenantId: session.tenantId,
    id: newId(state, 'c5'),
    sessionId: session.id,
    memberId,
    status: full ? 'WAITLISTED' : 'BOOKED',
    waitlistPosition: full ? dto.waitlistCount + 1 : null,
    bookedAt: new Date().toISOString(),
    cancelledAt: null,
  };
  state.bookings.push(booking);
  return HttpResponse.json(bookingDto(booking), { status: 201 });
}

/** Close the gap a waitlist entry leaves: everyone behind `position` moves up one. */
function shiftWaitlist(sessionId: UUID, position: number) {
  for (const b of bookingsOf(sessionId)) {
    if (b.status === 'WAITLISTED' && b.waitlistPosition !== null && b.waitlistPosition > position)
      b.waitlistPosition -= 1;
  }
}

function cancelBooking(booking: StoredBooking) {
  const session = findSession(booking.sessionId);
  if (!session) return notFound('BOOKING_NOT_FOUND', 'Booking not found');
  if (booking.status !== 'BOOKED' && booking.status !== 'WAITLISTED')
    return businessRule(
      'BOOKING_NOT_CANCELLABLE',
      'Only booked or waitlisted places can be cancelled',
    );
  if (sessionStatus(session) !== 'SCHEDULED' || hasStarted(session))
    return businessRule('SESSION_NOT_OPEN', 'This class has already started');

  const wasBooked = booking.status === 'BOOKED';
  const position = booking.waitlistPosition;
  booking.status = 'CANCELLED';
  booking.waitlistPosition = null;
  booking.cancelledAt = new Date().toISOString();

  let promoted: StoredBooking | null = null;
  if (wasBooked) {
    promoted =
      bookingsOf(session.id).find((b) => b.status === 'WAITLISTED' && b.waitlistPosition === 1) ??
      null;
    if (promoted) {
      promoted.status = 'BOOKED';
      promoted.waitlistPosition = null;
      shiftWaitlist(session.id, 1);
    }
  } else if (position !== null) {
    shiftWaitlist(session.id, position);
  }
  return HttpResponse.json({
    cancelled: bookingDto(booking),
    promoted: promoted ? bookingDto(promoted) : null,
  });
}

function markAttendance(booking: StoredBooking, body: Record<string, unknown>) {
  const status = body.status;
  if (!(ATTENDANCE_STATUSES as readonly unknown[]).includes(status))
    return validationError([{ field: 'status', message: 'Choose attended or no-show' }]);
  const session = findSession(booking.sessionId);
  if (!session) return notFound('BOOKING_NOT_FOUND', 'Booking not found');
  if (session.cancelReason !== null)
    return businessRule('SESSION_CANCELLED', 'This class has been cancelled');
  if (!ACTIVE_BOOKING.includes(booking.status))
    return businessRule('BOOKING_NOT_ACTIVE', 'Only booked members can be marked');
  if (session.date > todayBusinessDate())
    return businessRule(
      'ATTENDANCE_TOO_EARLY',
      'Attendance can be marked from the day of the class',
    );
  booking.status = status as BookingStatus;
  return HttpResponse.json(bookingDto(booking));
}

const findBooking = (id: unknown) => inTenant(state.bookings).find((b) => b.id === id);
const bookingNotFound = () => notFound('BOOKING_NOT_FOUND', 'Booking not found');

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

export const handlers: HttpHandler[] = [
  // Rooms
  http.get(apiUrl('/classes/rooms'), ({ request }) => {
    const branch = branchFromRequest(request);
    if (!branch) return branchRequired();
    const search = (searchParams(request).get('search') ?? '').trim().toLowerCase();
    const active = activeFilter(request);
    const rows = inTenant(state.rooms)
      .filter((r) => r.branchId === branch.id)
      .filter((r) => !search || r.name.toLowerCase().includes(search))
      .filter((r) => active === null || r.active === active)
      .sort(byName)
      .map(roomDto);
    return HttpResponse.json(paginate(rows, request));
  }),
  http.post(apiUrl('/classes/rooms'), async ({ request }) => {
    const branch = branchFromRequest(request);
    if (!branch) return branchRequired();
    return saveRoom(branch, await readJson(request));
  }),
  http.put(apiUrl('/classes/rooms/:id'), async ({ request, params }) => {
    const room = inTenant(state.rooms).find((r) => r.id === params.id);
    const branch = db.branches.find((b) => b.id === room?.branchId);
    if (!room || !branch) return notFound('ROOM_NOT_FOUND', 'Room not found');
    return saveRoom(branch, await readJson(request), room);
  }),

  // Class types
  http.get(apiUrl('/classes/types'), ({ request }) => {
    const search = (searchParams(request).get('search') ?? '').trim().toLowerCase();
    const active = activeFilter(request);
    const rows = inTenant(state.types)
      .filter((t) => !search || t.name.toLowerCase().includes(search))
      .filter((t) => active === null || t.active === active)
      .sort(byName)
      .map(typeDto);
    return HttpResponse.json(paginate(rows, request));
  }),
  http.post(apiUrl('/classes/types'), async ({ request }) => saveType(await readJson(request))),
  http.put(apiUrl('/classes/types/:id'), async ({ request, params }) => {
    const type = inTenant(state.types).find((t) => t.id === params.id);
    if (!type) return notFound('CLASS_TYPE_NOT_FOUND', 'Class type not found');
    return saveType(await readJson(request), type);
  }),

  // Instructors
  http.get(apiUrl('/classes/instructors'), () =>
    HttpResponse.json(
      [...instructorsOf(currentTenantId())].sort((a, b) => a.fullName.localeCompare(b.fullName)),
    ),
  ),

  // Schedules
  http.get(apiUrl('/classes/schedules'), ({ request }) => {
    const branch = branchFromRequest(request);
    if (!branch) return branchRequired();
    const rows = inTenant(state.schedules)
      .filter((s) => s.branchId === branch.id)
      .map(scheduleDto);
    return HttpResponse.json(paginate(rows, request));
  }),
  http.post(apiUrl('/classes/schedules'), async ({ request }) => {
    const branch = branchFromRequest(request);
    if (!branch) return branchRequired();
    return createSchedule(branch, await readJson(request));
  }),

  // Sessions
  http.get(apiUrl('/classes/sessions'), ({ request }) => {
    const branch = branchFromRequest(request);
    if (!branch) return branchRequired();
    return listSessions(request, branch);
  }),
  http.get(apiUrl('/classes/sessions/:id'), ({ params }) => {
    const session = findSession(params.id);
    return session ? HttpResponse.json(sessionDto(session)) : sessionNotFound();
  }),
  http.post(apiUrl('/classes/sessions/:id/cancel'), async ({ request, params }) => {
    const session = findSession(params.id);
    return session ? cancelSession(session, await readJson(request)) : sessionNotFound();
  }),
  http.get(apiUrl('/classes/sessions/:id/bookings'), ({ params }) => {
    const session = findSession(params.id);
    if (!session) return sessionNotFound();
    return HttpResponse.json(sortBookings(bookingsOf(session.id)).map(bookingDto));
  }),
  http.post(apiUrl('/classes/sessions/:id/bookings'), async ({ request, params }) => {
    const session = findSession(params.id);
    return session ? bookMember(session, await readJson(request)) : sessionNotFound();
  }),

  // Bookings
  http.post(apiUrl('/classes/bookings/:id/cancel'), ({ params }) => {
    const booking = findBooking(params.id);
    return booking ? cancelBooking(booking) : bookingNotFound();
  }),
  http.post(apiUrl('/classes/bookings/:id/attendance'), async ({ request, params }) => {
    const booking = findBooking(params.id);
    return booking ? markAttendance(booking, await readJson(request)) : bookingNotFound();
  }),
  http.get(apiUrl('/members/:memberId/class-bookings'), ({ request, params }) => {
    const member = inTenant(state.members).find((m) => m.id === params.memberId);
    if (!member) return notFound('MEMBER_NOT_FOUND', 'Member not found');
    const rows = inTenant(state.bookings)
      .filter((b) => b.memberId === member.id)
      .map(bookingDto)
      .sort(
        (a, b) =>
          b.session.date.localeCompare(a.session.date) ||
          b.session.startTime.localeCompare(a.session.startTime),
      );
    return HttpResponse.json(paginate(rows, request));
  }),
];
