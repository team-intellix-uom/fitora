import { apiClient } from '@/lib/api/client';
import { isApiError, type ApiError } from '@/lib/api/errors';
import type { PageResponse } from '@/lib/api/types';
import { tokenStore, type Role } from '@/lib/auth';
import { createMockUser } from '@/lib/auth/mockAuth';
import { branchStore } from '@/lib/branch/branchStore';
import {
  ATLAS_COLOMBO_BRANCH_ID,
  ATLAS_NUGEGODA_BRANCH_ID,
  PULSE_KANDY_BRANCH_ID,
  PULSE_TENANT_ID,
  setMockTenant,
} from '@/mocks/db';

import { addDays, instantAt, localPartsOf, nextDateOn, todayBusinessDate } from './lib/time';
import {
  MOCK_MEMBERS,
  MOCK_MEMBER_PT_PACKAGES,
  MOCK_PT_PACKAGES,
  MOCK_PT_SESSIONS,
  MOCK_TRAINERS,
} from './mocks';
import type {
  AvailabilitySlot,
  BookSessionRequest,
  FreeSlots,
  MemberPtPackage,
  PtPackage,
  PtPackageRequest,
  PtSession,
  Trainer,
  TrainerAvailability,
  TrainerCalendar,
  TrainerCandidate,
  TrainerLeave,
  TrainerSummary,
} from './types';

/** Contract tests: the mocks must behave as docs/api/training.md says. */

const M = MOCK_MEMBERS;
const T = MOCK_TRAINERS;
const P = MOCK_PT_PACKAGES;
const MP = MOCK_MEMBER_PT_PACKAGES;
const S = MOCK_PT_SESSIONS;
const C = ATLAS_COLOMBO_BRANCH_ID;
const N = ATLAS_NUGEGODA_BRANCH_ID;

const today = () => todayBusinessDate();
/** The seed's Piumi sessions: 07:00 on the first Mon/Wed/Fri ≥ today + 7 (Kasun free 06–12). */
const nextMwf = () => nextDateOn(['MONDAY', 'WEDNESDAY', 'FRIDAY'], addDays(today(), 7));
const at = (date: string, time: string) => {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return instantAt(date, h * 60 + m);
};

async function get<T>(url: string, params?: Record<string, unknown>) {
  const { data } = await apiClient.get<T>(url, { params });
  return data;
}

async function post<T>(url: string, body?: unknown) {
  const { data, status } = await apiClient.post<T>(url, body);
  return { data, status };
}

async function put<T>(url: string, body?: unknown) {
  const { data } = await apiClient.put<T>(url, body);
  return data;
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

function signInAs(role: Role) {
  tokenStore.set(`mock.${createMockUser(role).id}`);
}

const memberPackage = (id: string) => get<MemberPtPackage>(`/member-pt-packages/${id}`);
const session = (id: string) => get<PtSession>(`/pt-sessions/${id}`);
const book = (body: Partial<BookSessionRequest>) =>
  post<PtSession>('/pt-sessions', { branchId: C, trainerId: T.kasun, ...body });

const validPackage = (overrides: Partial<PtPackageRequest> = {}): PtPackageRequest => ({
  name: 'PT Duo 6',
  description: null,
  sessionCount: 6,
  validityDays: 45,
  sessionDurationMinutes: 60,
  price: 15000,
  taxRatePercent: 0,
  ...overrides,
});

const trainerBody = (overrides: Record<string, unknown> = {}) => ({
  bio: null,
  qualifications: [],
  specialisations: [],
  branchIds: [C],
  active: true,
  ...overrides,
});

beforeEach(() => {
  signInAs('OWNER');
  branchStore.set(C);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('training mocks: trainers', () => {
  it('lists trainers by name with paging and leave today', async () => {
    const page = await get<PageResponse<TrainerSummary>>('/trainers', { size: 2 });
    expect(page).toMatchObject({ page: 0, size: 2, totalElements: 4, totalPages: 2 });
    expect(page.content.map((t) => t.name)).toEqual(['Chamari Atapattu', 'Kasun Jayasuriya']);

    const all = await get<PageResponse<TrainerSummary>>('/trainers');
    expect(all.content.find((t) => t.userId === T.ruwan)?.onLeaveToday).toBe(true);
    expect(all.content.find((t) => t.userId === T.kasun)).toMatchObject({
      onLeaveToday: false,
      branchNames: ['Colombo', 'Nugegoda'],
    });
  });

  it('filters by branch, active and search (name, phone, specialisation)', async () => {
    const names = async (params: Record<string, unknown>) =>
      (await get<PageResponse<TrainerSummary>>('/trainers', params)).content.map((t) => t.name);
    expect(await names({ branchId: N })).toEqual([
      'Chamari Atapattu',
      'Kasun Jayasuriya',
      'Tharushi Silva',
    ]);
    expect(await names({ active: false })).toEqual(['Chamari Atapattu']);
    expect(await names({ search: 'strength' })).toEqual(['Kasun Jayasuriya']);
    expect(await names({ search: '1500102' })).toEqual(['Ruwan Fernando']);
  });

  it('returns the full profile', async () => {
    const kasun = await get<Trainer>(`/trainers/${T.kasun}`);
    expect(kasun).toMatchObject({
      userId: T.kasun,
      name: 'Kasun Jayasuriya',
      email: 'trainer@atlasfitness.lk',
      active: true,
    });
    expect(kasun.qualifications[0]).toEqual({
      name: 'Certified Personal Trainer',
      issuer: 'NASM',
      year: 2018,
      expiryDate: '2027-06-30',
    });
    const error = await apiErrorOf(get(`/trainers/${crypto.randomUUID()}`));
    expect(error).toMatchObject({ status: 404, code: 'TRAINER_NOT_FOUND' });
  });

  it('creates a profile for a TRAINER staff user once', async () => {
    const candidates = await get<TrainerCandidate[]>('/trainers/candidates');
    expect(candidates.map((c) => c.name)).toEqual(['Amaya Gunasekara']);

    const body = trainerBody({ userId: T.amaya, specialisations: ['Boxing'] });
    const { data, status } = await post<Trainer>('/trainers', body);
    expect(status).toBe(201);
    expect(data).toMatchObject({ userId: T.amaya, name: 'Amaya Gunasekara', active: true });
    expect(await get<TrainerCandidate[]>('/trainers/candidates')).toEqual([]);

    const again = await apiErrorOf(post('/trainers', body));
    expect(again).toMatchObject({ status: 409, code: 'TRAINER_PROFILE_EXISTS' });
    const stranger = await apiErrorOf(
      post('/trainers', trainerBody({ userId: crypto.randomUUID() })),
    );
    expect(stranger).toMatchObject({ status: 422, code: 'TRAINER_USER_NOT_ELIGIBLE' });
    const noBranch = await apiErrorOf(
      post('/trainers', trainerBody({ userId: T.amaya, branchIds: [] })),
    );
    expect(noBranch.status).toBe(400);
    expect(noBranch.fieldErrors.map((f) => f.field)).toContain('branchIds');
  });

  it('keeps trainers with bookings', async () => {
    const deactivate = await apiErrorOf(
      put(`/trainers/${T.kasun}`, trainerBody({ branchIds: [C, N], active: false })),
    );
    expect(deactivate).toMatchObject({ status: 409, code: 'TRAINER_HAS_BOOKINGS' });
    const dropColombo = await apiErrorOf(
      put(`/trainers/${T.kasun}`, trainerBody({ branchIds: [N] })),
    );
    expect(dropColombo).toMatchObject({ status: 409, code: 'TRAINER_HAS_BOOKINGS' });
    const remove = await apiErrorOf(apiClient.delete(`/trainers/${T.kasun}`));
    expect(remove).toMatchObject({ status: 409, code: 'TRAINER_IN_USE' });

    await post('/trainers', trainerBody({ userId: T.amaya }));
    const { status } = await apiClient.delete(`/trainers/${T.amaya}`);
    expect(status).toBe(204);
  });
});

describe('training mocks: availability and leave', () => {
  const slot = (
    dayOfWeek: AvailabilitySlot['dayOfWeek'],
    start: string,
    end: string,
    branchId = C,
  ): AvailabilitySlot => ({ dayOfWeek, start, end, branchId });

  it('returns the weekly slots with the opening hours of the trainer’s branches', async () => {
    const kasun = await get<TrainerAvailability>(`/trainers/${T.kasun}/availability`);
    expect(kasun.slots).toHaveLength(9);
    expect(kasun.slots[0]).toEqual(slot('MONDAY', '06:00', '12:00'));
    expect(kasun.openingHours).toHaveLength(14);
    expect(kasun.openingHours).toContainEqual({
      branchId: C,
      dayOfWeek: 'SUNDAY',
      open: '07:00',
      close: '19:00',
    });
  });

  it('rejects overlapping slots on the same day, even at another branch', async () => {
    const error = await apiErrorOf(
      put(`/trainers/${T.kasun}/availability`, {
        slots: [slot('MONDAY', '06:00', '12:00'), slot('MONDAY', '11:30', '13:00', N)],
      }),
    );
    expect(error).toMatchObject({ status: 422, code: 'AVAILABILITY_OVERLAP' });
    expect(error.fieldErrors).toEqual([
      expect.objectContaining({ field: 'slots[1]', code: 'AVAILABILITY_OVERLAP' }),
    ]);
  });

  it('accepts slots that only touch and returns them sorted', async () => {
    const saved = await put<TrainerAvailability>(`/trainers/${T.kasun}/availability`, {
      slots: [
        slot('TUESDAY', '07:00', '09:00', N),
        slot('MONDAY', '12:00', '14:00'),
        slot('MONDAY', '06:00', '12:00'),
      ],
    });
    expect(saved.slots).toEqual([
      slot('MONDAY', '06:00', '12:00'),
      slot('MONDAY', '12:00', '14:00'),
      slot('TUESDAY', '07:00', '09:00', N),
    ]);
  });

  it('checks opening hours, branches and the time format', async () => {
    const early = await apiErrorOf(
      put(`/trainers/${T.kasun}/availability`, { slots: [slot('SUNDAY', '06:00', '09:00')] }),
    );
    expect(early).toMatchObject({ status: 422, code: 'OUTSIDE_OPENING_HOURS' });
    expect(early.fieldErrors[0]?.field).toBe('slots[0]');

    const elsewhere = await apiErrorOf(
      put(`/trainers/${T.ruwan}/availability`, { slots: [slot('MONDAY', '06:00', '09:00', N)] }),
    );
    expect(elsewhere).toMatchObject({ status: 422, code: 'TRAINER_NOT_AT_BRANCH' });

    const offGrid = await apiErrorOf(
      put(`/trainers/${T.kasun}/availability`, { slots: [slot('MONDAY', '06:10', '05:00')] }),
    );
    expect(offGrid.status).toBe(400);
    expect(offGrid.fieldErrors.map((f) => f.field)).toEqual(['slots[0].start', 'slots[0].end']);
  });

  it('adds and removes leave, refusing overlaps and booked days', async () => {
    const ruwan = await get<TrainerLeave[]>(`/trainers/${T.ruwan}/leave`);
    expect(ruwan).toEqual([
      expect.objectContaining({ fromDate: addDays(today(), -1), toDate: addDays(today(), 5) }),
    ]);

    const overlap = await apiErrorOf(
      post(`/trainers/${T.ruwan}/leave`, { fromDate: today(), toDate: today(), reason: 'Sick' }),
    );
    expect(overlap).toMatchObject({ status: 409, code: 'LEAVE_OVERLAP' });

    const booked = await apiErrorOf(
      post(`/trainers/${T.kasun}/leave`, {
        fromDate: nextMwf(),
        toDate: nextMwf(),
        reason: 'Exam',
      }),
    );
    expect(booked).toMatchObject({ status: 409, code: 'LEAVE_HAS_BOOKINGS' });

    const past = await apiErrorOf(
      post(`/trainers/${T.kasun}/leave`, {
        fromDate: addDays(today(), -1),
        toDate: today(),
        reason: 'Late note',
      }),
    );
    expect(past.fieldErrors.map((f) => f.field)).toEqual(['fromDate']);

    const { data, status } = await post<TrainerLeave>(`/trainers/${T.tharushi}/leave`, {
      fromDate: addDays(today(), 30),
      toDate: addDays(today(), 31),
      reason: ' Wedding ',
    });
    expect(status).toBe(201);
    expect(data).toMatchObject({ trainerId: T.tharushi, reason: 'Wedding' });
    const removed = await apiClient.delete(`/trainers/${T.tharushi}/leave/${data.id}`);
    expect(removed.status).toBe(204);
    expect(await get<TrainerLeave[]>(`/trainers/${T.tharushi}/leave`)).toEqual([]);
  });
});

describe('training mocks: free slots and booking', () => {
  const freeSlots = (trainerId: string, params: Record<string, unknown>) =>
    get<FreeSlots>(`/trainers/${trainerId}/free-slots`, { duration: 60, branchId: C, ...params });

  it('offers 15-minute starts inside availability, clear of booked sessions', async () => {
    const day = nextMwf();
    const result = await freeSlots(T.kasun, { date: day });
    expect(result).toMatchObject({
      trainerId: T.kasun,
      date: day,
      durationMinutes: 60,
      reason: null,
    });
    const starts = result.slots.map((s) => localPartsOf(s.startAt).minutes / 60);
    // 06:00 fits before Piumi's 07:00–08:00; 06:15–07:45 clash; then 08:00–11:00 and 16:00–19:00.
    expect(starts.slice(0, 2)).toEqual([6, 8]);
    expect(starts).toContain(11);
    expect(starts).not.toContain(11.25);
    expect(starts.at(-1)).toBe(19);
    expect(result.slots[0]?.endAt).toBe(at(day, '07:00'));
  });

  it('also avoids the member’s own sessions when memberId is given', async () => {
    const day = nextMwf();
    const ruwan = await freeSlots(T.ruwan, { date: day });
    expect(ruwan.slots.map((s) => s.startAt)).toContain(at(day, '07:00'));
    const forPiumi = await freeSlots(T.ruwan, { date: day, memberId: M.piumi });
    expect(forPiumi.slots.map((s) => s.startAt)).not.toContain(at(day, '07:00'));
  });

  describe('excludeSessionId', () => {
    const starts = (result: FreeSlots) => result.slots.map((s) => s.startAt);

    it("frees the trainer's own booked session for a reschedule, for trainer and member", async () => {
      const day = nextMwf();
      const moving = await freeSlots(T.kasun, {
        date: day,
        memberId: M.piumi,
        excludeSessionId: S.piumiNext,
      });
      // 07:00 is Piumi's own booking; 06:15–07:45 overlap it and are offered too.
      expect(starts(moving)).toEqual(expect.arrayContaining([at(day, '06:15'), at(day, '07:00')]));
    });

    it("has no effect for another trainer's session", async () => {
      const day = nextMwf();
      const ruwan = await freeSlots(T.ruwan, {
        date: day,
        memberId: M.piumi,
        excludeSessionId: S.piumiNext,
      });
      expect(starts(ruwan)).not.toContain(at(day, '07:00'));
    });

    it('is ignored without an error for unknown or no longer booked sessions', async () => {
      const day = nextMwf();
      const plain = starts(await freeSlots(T.kasun, { date: day }));
      expect(starts(await freeSlots(T.kasun, { date: day, excludeSessionId: 'nope' }))).toEqual(
        plain,
      );
      await post(`/pt-sessions/${S.piumiLater}/cancel`, { reason: 'Travelling' });
      expect(
        starts(await freeSlots(T.kasun, { date: day, excludeSessionId: S.piumiLater })),
      ).toEqual(plain);
    });

    it("has no effect for another tenant's session", async () => {
      setMockTenant(PULSE_TENANT_ID);
      branchStore.set(PULSE_KANDY_BRANCH_ID);
      const sameera = await session(S.sameeraNext);
      const { date } = localPartsOf(sameera.startAt);
      const slots = (excludeSessionId?: string) =>
        get<FreeSlots>(`/trainers/${T.dinuka}/free-slots`, {
          date,
          duration: 60,
          branchId: PULSE_KANDY_BRANCH_ID,
          excludeSessionId,
        }).then(starts);

      const plain = await slots();
      expect(plain).not.toContain(sameera.startAt);
      // An Atlas session id means nothing at Pulse.
      expect(await slots(S.piumiNext)).toEqual(plain);
      // Pulse's own booked session of Dinuka is freed.
      expect(await slots(S.sameeraNext)).toContain(sameera.startAt);
    });
  });

  it('explains days with nothing to offer', async () => {
    expect(await freeSlots(T.ruwan, { date: addDays(today(), 2) })).toMatchObject({
      slots: [],
      reason: 'ON_LEAVE',
    });
    const sunday = nextDateOn(['SUNDAY'], addDays(today(), 1));
    expect((await freeSlots(T.kasun, { date: sunday })).reason).toBe('NO_AVAILABILITY');
    expect((await freeSlots(T.chamari, { date: sunday, branchId: N })).reason).toBe(
      'TRAINER_INACTIVE',
    );
    const bad = await apiErrorOf(freeSlots(T.kasun, { date: 'soon', duration: 50 }));
    expect(bad.fieldErrors.map((f) => f.field)).toEqual(['date', 'duration']);
  });

  it('books a free slot and uses the package duration and late-cancel window', async () => {
    const startAt = at(nextMwf(), '08:00');
    const { data, status } = await book({ memberPtPackageId: MP.lahiru, startAt });
    expect(status).toBe(201);
    expect(data).toMatchObject({
      trainerId: T.kasun,
      trainerName: 'Kasun Jayasuriya',
      member: { id: M.lahiru, fullName: 'Lahiru Wijesinghe' },
      memberPtPackageId: MP.lahiru,
      packageName: 'PT Starter 5',
      branchName: 'Colombo',
      startAt,
      endAt: at(nextMwf(), '09:00'),
      status: 'BOOKED',
      lateCancelAt: new Date(new Date(startAt).getTime() - 12 * 3_600_000).toISOString(),
      cancelReason: null,
      trainerNotes: null,
    });
  });

  it('refuses double bookings of the trainer and of the member', async () => {
    const day = nextMwf();
    const trainerTaken = await apiErrorOf(
      book({ memberPtPackageId: MP.lahiru, startAt: at(day, '07:30') }),
    );
    expect(trainerTaken).toMatchObject({ status: 409, code: 'TRAINER_SLOT_TAKEN' });

    const memberTaken = await apiErrorOf(
      book({ memberPtPackageId: MP.piumi, trainerId: T.ruwan, startAt: at(day, '07:00') }),
    );
    expect(memberTaken).toMatchObject({ status: 409, code: 'MEMBER_SLOT_TAKEN' });
  });

  it('checks leave, availability, branch and time', async () => {
    const day = nextMwf();
    const onLeave = await apiErrorOf(
      book({
        memberPtPackageId: MP.piumi,
        trainerId: T.ruwan,
        startAt: at(addDays(today(), 2), '08:00'),
      }),
    );
    expect(onLeave).toMatchObject({ status: 422, code: 'TRAINER_ON_LEAVE' });

    for (const time of ['23:00', '11:30', '13:00']) {
      const outside = await apiErrorOf(
        book({ memberPtPackageId: MP.piumi, startAt: at(day, time) }),
      );
      expect(outside).toMatchObject({ status: 422, code: 'OUTSIDE_AVAILABILITY' });
    }

    const wrongBranch = await apiErrorOf(
      book({ memberPtPackageId: MP.piumi, trainerId: T.tharushi, startAt: at(day, '16:00') }),
    );
    expect(wrongBranch).toMatchObject({ status: 422, code: 'TRAINER_NOT_AT_BRANCH' });

    const inactive = await apiErrorOf(
      book({
        memberPtPackageId: MP.piumi,
        trainerId: T.chamari,
        branchId: N,
        startAt: at(day, '08:00'),
      }),
    );
    expect(inactive).toMatchObject({ status: 422, code: 'TRAINER_INACTIVE' });

    const past = await apiErrorOf(
      book({ memberPtPackageId: MP.piumi, startAt: at(today(), '00:00') }),
    );
    expect(past).toMatchObject({ status: 422, code: 'START_IN_PAST' });

    const offGrid = await apiErrorOf(
      book({ memberPtPackageId: MP.piumi, startAt: at(day, '08:10') }),
    );
    expect(offGrid.fieldErrors.map((f) => f.field)).toEqual(['startAt']);

    const unknown = await apiErrorOf(
      book({ memberPtPackageId: crypto.randomUUID(), startAt: at(day, '08:00') }),
    );
    expect(unknown).toMatchObject({ status: 404, code: 'MEMBER_PT_PACKAGE_NOT_FOUND' });
  });

  it('checks the package: exhausted, expired and validity dates', async () => {
    const day = nextMwf();
    const exhausted = await apiErrorOf(
      book({ memberPtPackageId: MP.chathura, startAt: at(day, '09:00') }),
    );
    expect(exhausted).toMatchObject({ status: 422, code: 'PACKAGE_EXHAUSTED' });

    const expired = await apiErrorOf(
      book({ memberPtPackageId: MP.sanduni, startAt: at(day, '09:00') }),
    );
    expect(expired).toMatchObject({ status: 422, code: 'PACKAGE_EXPIRED' });

    const early = await apiErrorOf(
      book({
        memberPtPackageId: MP.nadeesha,
        trainerId: T.tharushi,
        branchId: N,
        startAt: at(addDays(today(), 1), '16:00'),
      }),
    );
    expect(early).toMatchObject({ status: 422, code: 'OUTSIDE_PACKAGE_VALIDITY' });

    // Lahiru has one session left: the second booking finds the balance at 0.
    await book({ memberPtPackageId: MP.lahiru, startAt: at(day, '09:00') });
    const used = await apiErrorOf(
      book({ memberPtPackageId: MP.lahiru, startAt: at(day, '10:00') }),
    );
    expect(used).toMatchObject({ status: 422, code: 'PACKAGE_EXHAUSTED' });
  });
});

describe('training mocks: package balance', () => {
  const counts = async (id: string) => {
    const { sessionsTotal, sessionsUsed, upcomingBooked, balance, status } =
      await memberPackage(id);
    return { sessionsTotal, sessionsUsed, upcomingBooked, balance, status };
  };

  it('seeds packages in every status', async () => {
    expect(await counts(MP.piumi)).toEqual({
      sessionsTotal: 10,
      sessionsUsed: 5,
      upcomingBooked: 3,
      balance: 2,
      status: 'ACTIVE',
    });
    expect(await counts(MP.lahiru)).toMatchObject({ balance: 1, status: 'ACTIVE' });
    expect(await counts(MP.chathura)).toMatchObject({
      sessionsUsed: 5,
      balance: 0,
      status: 'EXHAUSTED',
    });
    expect(await counts(MP.sanduni)).toMatchObject({
      sessionsUsed: 6,
      balance: 4,
      status: 'EXPIRED',
    });
    expect(await counts(MP.nadeesha)).toMatchObject({
      upcomingBooked: 1,
      balance: 19,
      status: 'ACTIVE',
    });
  });

  it('moves sessions between upcoming, used and balance', async () => {
    await book({ memberPtPackageId: MP.piumi, startAt: at(nextMwf(), '09:00') });
    expect(await counts(MP.piumi)).toMatchObject({
      sessionsUsed: 5,
      upcomingBooked: 4,
      balance: 1,
    });

    const completed = await post<PtSession>(`/pt-sessions/${S.piumiAwaiting}/complete`, {
      trainerNotes: 'Squats 3x8',
    });
    expect(completed.data).toMatchObject({ status: 'COMPLETED', trainerNotes: 'Squats 3x8' });
    expect(await counts(MP.piumi)).toMatchObject({
      sessionsUsed: 6,
      upcomingBooked: 3,
      balance: 1,
    });

    const cancelled = await post<PtSession>(`/pt-sessions/${S.piumiLater}/cancel`, {
      reason: 'Travelling',
    });
    expect(cancelled.data).toMatchObject({ status: 'CANCELLED', cancelReason: 'Travelling' });
    expect(await counts(MP.piumi)).toMatchObject({
      sessionsUsed: 6,
      upcomingBooked: 2,
      balance: 2,
    });
  });

  it('lists a member’s packages, active ones first', async () => {
    const piumi = await get<MemberPtPackage[]>(`/members/${M.piumi}/pt-packages`);
    expect(piumi.map((p) => p.id)).toEqual([MP.piumi]);
    expect(piumi[0]).toMatchObject({
      member: { id: M.piumi, memberNumber: 'MEM-000035', fullName: 'Piumi Herath' },
      package: { packageId: P.standard10, name: 'PT Standard 10', sessionCount: 10, price: 23000 },
      branchName: 'Colombo',
      validFrom: addDays(today(), -20),
      validUntil: addDays(today(), 39),
      subtotal: 23000,
      taxAmount: 0,
      total: 23000,
    });
    const none = await get<MemberPtPackage[]>(`/members/${M.piumi}/pt-packages`, {
      status: 'EXPIRED',
    });
    expect(none).toEqual([]);
  });
});

describe('training mocks: session actions', () => {
  it('cancels as LATE_CANCELLED from exactly startAt − 12 h, CANCELLED 1 ms before', async () => {
    const next = await session(S.piumiNext);
    const later = await session(S.piumiLater);
    vi.useFakeTimers({ toFake: ['Date'] });

    vi.setSystemTime(new Date(next.lateCancelAt));
    const late = await post<PtSession>(`/pt-sessions/${S.piumiNext}/cancel`, { reason: 'Sick' });
    expect(late.data.status).toBe('LATE_CANCELLED');

    vi.setSystemTime(new Date(new Date(later.lateCancelAt).getTime() - 1));
    const inTime = await post<PtSession>(`/pt-sessions/${S.piumiLater}/cancel`, { reason: 'Sick' });
    expect(inTime.data.status).toBe('CANCELLED');

    vi.useRealTimers();
    expect(await memberPackage(MP.piumi)).toMatchObject({
      sessionsUsed: 6,
      upcomingBooked: 1,
      balance: 3,
    });
  });

  it('only completes or marks no-show once the session has started', async () => {
    const early = await apiErrorOf(post(`/pt-sessions/${S.piumiNext}/complete`, {}));
    expect(early).toMatchObject({ status: 422, code: 'INVALID_STATUS_TRANSITION' });
    const earlyNoShow = await apiErrorOf(post(`/pt-sessions/${S.piumiNext}/no-show`));
    expect(earlyNoShow).toMatchObject({ status: 422, code: 'INVALID_STATUS_TRANSITION' });

    const noShow = await post<PtSession>(`/pt-sessions/${S.piumiAwaiting}/no-show`);
    expect(noShow.data.status).toBe('NO_SHOW');
    const twice = await apiErrorOf(post(`/pt-sessions/${S.piumiAwaiting}/complete`, {}));
    expect(twice).toMatchObject({ status: 422, code: 'INVALID_STATUS_TRANSITION' });
    const cancelDone = await apiErrorOf(
      post(`/pt-sessions/${S.piumiAwaiting}/cancel`, { reason: 'x' }),
    );
    expect(cancelDone).toMatchObject({ status: 422, code: 'INVALID_STATUS_TRANSITION' });
  });

  it('reschedules a booked session, ignoring itself for clashes', async () => {
    const day = nextMwf();
    const same = await post<PtSession>(`/pt-sessions/${S.piumiNext}/reschedule`, {
      startAt: at(day, '07:30'),
    });
    expect(same.data).toMatchObject({ startAt: at(day, '07:30'), endAt: at(day, '08:30') });

    const moved = await post<PtSession>(`/pt-sessions/${S.piumiNext}/reschedule`, {
      startAt: at(day, '09:00'),
      trainerId: T.ruwan,
    });
    expect(moved.data).toMatchObject({ trainerId: T.ruwan, trainerName: 'Ruwan Fernando' });

    const clash = await apiErrorOf(
      post(`/pt-sessions/${S.piumiLater}/reschedule`, {
        startAt: at(day, '09:30'),
        trainerId: T.ruwan,
      }),
    );
    expect(clash).toMatchObject({ status: 409, code: 'TRAINER_SLOT_TAKEN' });

    const started = await apiErrorOf(
      post(`/pt-sessions/${S.piumiAwaiting}/reschedule`, { startAt: at(day, '10:00') }),
    );
    expect(started).toMatchObject({ status: 422, code: 'INVALID_STATUS_TRANSITION' });
  });

  it('saves trainer notes, but not on cancelled sessions', async () => {
    const saved = await put<PtSession>(`/pt-sessions/${S.piumiNext}/notes`, {
      trainerNotes: 'Focus on hips',
    });
    expect(saved.trainerNotes).toBe('Focus on hips');
    const cleared = await put<PtSession>(`/pt-sessions/${S.piumiNext}/notes`, {
      trainerNotes: null,
    });
    expect(cleared.trainerNotes).toBeNull();

    await post(`/pt-sessions/${S.piumiLater}/cancel`, { reason: 'Away' });
    const error = await apiErrorOf(
      put(`/pt-sessions/${S.piumiLater}/notes`, { trainerNotes: 'x' }),
    );
    expect(error).toMatchObject({ status: 422, code: 'INVALID_STATUS_TRANSITION' });
  });

  it('shows a trainer calendar with sessions, availability and leave', async () => {
    const calendar = await get<TrainerCalendar>(`/trainers/${T.kasun}/calendar`, {
      from: today(),
      to: addDays(today(), 41),
    });
    expect(calendar.sessions.map((s) => s.id)).toEqual(
      expect.arrayContaining([S.piumiNext, S.piumiLater]),
    );
    expect(
      calendar.sessions.every((s, i, all) => i === 0 || all[i - 1]!.startAt <= s.startAt),
    ).toBe(true);
    expect(calendar.availability).toHaveLength(9);
    expect(calendar.leave.map((l) => l.reason)).toEqual(['Coaching course']);

    const tooLong = await apiErrorOf(
      get(`/trainers/${T.kasun}/calendar`, { from: today(), to: addDays(today(), 42) }),
    );
    expect(tooLong.fieldErrors.map((f) => f.field)).toEqual(['to']);
  });

  it('lists a member’s PT history, newest first', async () => {
    const history = await get<PageResponse<PtSession>>(`/members/${M.piumi}/pt-sessions`);
    expect(history.totalElements).toBe(9);
    expect(history.content[0]?.id).toBe(S.piumiLater);
    const statuses = new Set(history.content.map((s) => s.status));
    expect([...statuses].sort()).toEqual([
      'BOOKED',
      'CANCELLED',
      'COMPLETED',
      'LATE_CANCELLED',
      'NO_SHOW',
    ]);
  });

  it('filters the session list', async () => {
    const booked = await get<PageResponse<PtSession>>('/pt-sessions', {
      trainerId: T.kasun,
      status: 'BOOKED',
      from: addDays(today(), 1),
    });
    expect(booked.content.map((s) => s.id)).toEqual([S.piumiNext, S.piumiLater]);
  });
});

describe('training mocks: packages and selling', () => {
  it('lists active packages by default, all on request', async () => {
    const active = await get<PageResponse<PtPackage>>('/pt-packages');
    expect(active.content.map((p) => p.name)).toEqual([
      'PT Intensive 20',
      'PT Standard 10',
      'PT Starter 5',
    ]);
    expect(active.content.find((p) => p.id === P.standard10)?.soldCount).toBe(2);
    const all = await get<PageResponse<PtPackage>>('/pt-packages', { active: 'ALL' });
    expect(all.content.map((p) => p.id)).toContain(P.summerShred8);
  });

  it('creates, validates, archives and deletes packages', async () => {
    const { data, status } = await post<PtPackage>('/pt-packages', validPackage());
    expect(status).toBe(201);
    expect(data).toMatchObject({ name: 'PT Duo 6', active: true, soldCount: 0 });

    const dup = await apiErrorOf(post('/pt-packages', validPackage({ name: 'pt duo 6' })));
    expect(dup).toMatchObject({ status: 409, code: 'PACKAGE_NAME_TAKEN' });

    const invalid = await apiErrorOf(
      post(
        '/pt-packages',
        validPackage({ sessionDurationMinutes: 50, price: 1.234, sessionCount: 0 }),
      ),
    );
    expect(invalid.fieldErrors.map((f) => f.field)).toEqual([
      'sessionCount',
      'sessionDurationMinutes',
      'price',
    ]);

    const archivedEdit = await apiErrorOf(
      put(`/pt-packages/${P.summerShred8}`, validPackage({ name: 'Summer Shred PT 8' })),
    );
    expect(archivedEdit).toMatchObject({ status: 422, code: 'PACKAGE_ARCHIVED' });
    const restored = await post<PtPackage>(`/pt-packages/${P.summerShred8}/restore`);
    expect(restored.data.active).toBe(true);

    const sold = await apiErrorOf(apiClient.delete(`/pt-packages/${P.starter5}`));
    expect(sold).toMatchObject({ status: 409, code: 'PACKAGE_IN_USE' });
    expect((await apiClient.delete(`/pt-packages/${data.id}`)).status).toBe(204);
  });

  it('sells a package with an invoice and snapshot pricing', async () => {
    const { data, status } = await post<MemberPtPackage>('/member-pt-packages', {
      memberId: M.isuru,
      packageId: P.intensive20,
      validFrom: today(),
    });
    expect(status).toBe(201);
    expect(data).toMatchObject({
      member: { id: M.isuru },
      sessionsTotal: 20,
      sessionsUsed: 0,
      upcomingBooked: 0,
      balance: 20,
      validFrom: today(),
      validUntil: addDays(today(), 89),
      status: 'ACTIVE',
      subtotal: 42000,
      taxAmount: 1050,
      total: 43050,
      branchId: C,
      soldByName: 'Nimal Perera',
    });
    expect(data.invoiceId).toEqual(expect.any(String));
    expect(data.invoiceNumber).toEqual(expect.any(String));
  });

  it('refuses invalid sales', async () => {
    const sell = (body: Record<string, unknown>) =>
      apiErrorOf(
        post('/member-pt-packages', {
          memberId: M.isuru,
          packageId: P.starter5,
          validFrom: today(),
          ...body,
        }),
      );
    expect(await sell({ memberId: M.hiruni })).toMatchObject({
      status: 422,
      code: 'MEMBER_ARCHIVED',
    });
    expect(await sell({ packageId: P.summerShred8 })).toMatchObject({
      status: 422,
      code: 'PACKAGE_ARCHIVED',
    });
    expect(await sell({ validFrom: addDays(today(), -1) })).toMatchObject({
      status: 422,
      code: 'START_DATE_IN_PAST',
    });
    expect((await sell({ validFrom: addDays(today(), 91) })).fieldErrors[0]?.field).toBe(
      'validFrom',
    );
    expect(await sell({ memberId: crypto.randomUUID() })).toMatchObject({
      status: 404,
      code: 'MEMBER_NOT_FOUND',
    });
    branchStore.set(null);
    expect(await sell({})).toMatchObject({ status: 400, code: 'BRANCH_REQUIRED' });
  });
});

describe('training mocks: roles', () => {
  it('lets RECEPTIONIST read trainers and book, but not manage packages', async () => {
    signInAs('RECEPTIONIST');
    expect((await get<PageResponse<TrainerSummary>>('/trainers')).totalElements).toBe(4);
    const created = await apiErrorOf(post('/pt-packages', validPackage()));
    expect(created).toMatchObject({ status: 403, code: 'FORBIDDEN' });
    const availability = await apiErrorOf(put(`/trainers/${T.kasun}/availability`, { slots: [] }));
    expect(availability.status).toBe(403);
    const { status } = await book({
      memberPtPackageId: MP.lahiru,
      startAt: at(nextMwf(), '08:00'),
    });
    expect(status).toBe(201);
  });

  it('lets TRAINER manage only their own profile, availability, leave and sessions', async () => {
    signInAs('TRAINER'); // Kasun
    expect((await get<Trainer>(`/trainers/${T.kasun}`)).name).toBe('Kasun Jayasuriya');
    expect((await apiErrorOf(get(`/trainers/${T.ruwan}`))).status).toBe(403);
    expect((await apiErrorOf(get('/trainers'))).status).toBe(403);

    const own = await put<TrainerAvailability>(`/trainers/${T.kasun}/availability`, {
      slots: [{ dayOfWeek: 'MONDAY', start: '06:00', end: '10:00', branchId: C }],
    });
    expect(own.slots).toHaveLength(1);
    const other = await apiErrorOf(put(`/trainers/${T.ruwan}/availability`, { slots: [] }));
    expect(other.status).toBe(403);

    const deactivate = await apiErrorOf(
      put(`/trainers/${T.kasun}`, trainerBody({ branchIds: [C, N], active: false })),
    );
    expect(deactivate.status).toBe(403);
    const bio = await put<Trainer>(
      `/trainers/${T.kasun}`,
      trainerBody({ branchIds: [C, N], bio: 'New bio' }),
    );
    expect(bio.bio).toBe('New bio');

    const leave = await post(`/trainers/${T.kasun}/leave`, {
      fromDate: addDays(today(), 30),
      toDate: addDays(today(), 30),
      reason: 'Family',
    });
    expect(leave.status).toBe(201);

    expect(
      (await post<PtSession>(`/pt-sessions/${S.piumiAwaiting}/complete`, {})).data.status,
    ).toBe('COMPLETED');
    const bookError = await apiErrorOf(
      book({ memberPtPackageId: MP.lahiru, startAt: at(nextMwf(), '08:00') }),
    );
    expect(bookError.status).toBe(403);
    const cancel = await apiErrorOf(post(`/pt-sessions/${S.piumiNext}/cancel`, { reason: 'x' }));
    expect(cancel.status).toBe(403);

    const list = await get<PageResponse<PtSession>>('/pt-sessions', { trainerId: T.ruwan });
    expect(list.content.every((s) => s.trainerId === T.kasun)).toBe(true);
  });

  it('keeps TRAINER away from other trainers’ sessions', async () => {
    signInAs('OWNER');
    const { data } = await book({
      memberPtPackageId: MP.lahiru,
      trainerId: T.ruwan,
      startAt: at(nextMwf(), '10:00'),
    });
    signInAs('TRAINER');
    expect((await apiErrorOf(session(data.id))).status).toBe(403);
    expect(
      (await apiErrorOf(put(`/pt-sessions/${data.id}/notes`, { trainerNotes: 'x' }))).status,
    ).toBe(403);
  });

  it('lets FINANCE read packages only, and needs a signed-in user', async () => {
    signInAs('FINANCE');
    expect((await get<PageResponse<PtPackage>>('/pt-packages')).totalElements).toBe(3);
    expect((await apiErrorOf(get('/pt-sessions'))).status).toBe(403);

    tokenStore.clear();
    expect((await apiErrorOf(get('/pt-packages'))).status).toBe(401);
  });
});

describe('training mocks: tenant isolation', () => {
  it("never shows or books another tenant's trainers, packages or sessions", async () => {
    setMockTenant(PULSE_TENANT_ID);
    branchStore.set(PULSE_KANDY_BRANCH_ID);

    const trainers = await get<PageResponse<TrainerSummary>>('/trainers');
    expect(trainers.content.map((t) => t.name)).toEqual([
      'Dinuka Rathnayake',
      'Sachini Wickramasinghe',
    ]);
    expect(await apiErrorOf(get(`/trainers/${T.kasun}`))).toMatchObject({
      status: 404,
      code: 'TRAINER_NOT_FOUND',
    });
    expect(
      (
        await apiErrorOf(
          get(`/trainers/${T.kasun}/free-slots`, {
            date: today(),
            duration: 60,
            branchId: PULSE_KANDY_BRANCH_ID,
          }),
        )
      ).status,
    ).toBe(404);

    const packages = await get<PageResponse<PtPackage>>('/pt-packages');
    expect(packages.content.map((p) => p.name)).toEqual(['Studio PT 12', 'Studio PT 4']);
    expect(await apiErrorOf(get(`/pt-packages/${P.standard10}`))).toMatchObject({ status: 404 });
    expect(await apiErrorOf(memberPackage(MP.piumi))).toMatchObject({
      status: 404,
      code: 'MEMBER_PT_PACKAGE_NOT_FOUND',
    });
    expect(await apiErrorOf(session(S.piumiNext))).toMatchObject({
      status: 404,
      code: 'SESSION_NOT_FOUND',
    });
    const foreign = await apiErrorOf(
      book({
        memberPtPackageId: MP.piumi,
        trainerId: T.dinuka,
        branchId: PULSE_KANDY_BRANCH_ID,
        startAt: at(nextMwf(), '08:00'),
      }),
    );
    expect(foreign).toMatchObject({ status: 404, code: 'MEMBER_PT_PACKAGE_NOT_FOUND' });
    const atlasBranch = await apiErrorOf(
      book({
        memberPtPackageId: MP.sameera,
        trainerId: T.dinuka,
        branchId: C,
        startAt: at(nextMwf(), '08:00'),
      }),
    );
    expect(atlasBranch).toMatchObject({ status: 404, code: 'BRANCH_NOT_FOUND' });

    const sessions = await get<PageResponse<PtSession>>('/pt-sessions');
    expect(sessions.content.every((s) => s.branchId === PULSE_KANDY_BRANCH_ID)).toBe(true);
    expect(sessions.content.map((s) => s.id)).toContain(S.sameeraNext);
    expect(await get<MemberPtPackage>(`/member-pt-packages/${MP.sameera}`)).toMatchObject({
      member: { fullName: 'Sameera Gunawardena' },
      status: 'ACTIVE',
    });
  });
});
