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

import { addDays, startOfWeek, todayBusinessDate } from './lib/dates';
import { MOCK_MEMBERS, MOCK_MEMBER_REFS, MOCK_ROOMS, MOCK_SESSIONS, MOCK_TYPES } from './mocks';
import type {
  CancelBookingResult,
  ClassBooking,
  ClassSchedule,
  ClassSession,
  ClassType,
  CreateScheduleRequest,
  EligibilityCode,
  Room,
} from './types';

async function get<T>(url: string, params?: Record<string, unknown>) {
  const { data } = await apiClient.get<T>(url, { params });
  return data;
}

async function post<T>(url: string, body?: unknown) {
  const { data } = await apiClient.post<T>(url, body);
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

const session = (id: string) => get<ClassSession>(`/classes/sessions/${id}`);
const bookingsOf = (id: string) => get<ClassBooking[]>(`/classes/sessions/${id}/bookings`);
const book = (sessionId: string, memberId: string) =>
  post<ClassBooking>(`/classes/sessions/${sessionId}/bookings`, { memberId });

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('classes mocks: seed', () => {
  it('seeds a full session with a waitlist, an open one and a cancelled one', async () => {
    expect(await session(MOCK_SESSIONS.full)).toMatchObject({
      capacity: 4,
      bookedCount: 4,
      spotsLeft: 0,
      waitlistCount: 2,
      status: 'SCHEDULED',
    });
    expect((await session(MOCK_SESSIONS.open)).spotsLeft).toBeGreaterThan(0);
    expect(await session(MOCK_SESSIONS.cancelled)).toMatchObject({
      status: 'CANCELLED',
      cancelReason: 'Instructor on leave',
    });
  });

  it("lists this week's sessions of the current branch, filtered and sorted", async () => {
    const monday = startOfWeek(todayBusinessDate());
    const week = { from: monday, to: addDays(monday, 6), size: 200 };
    const all = await get<PageResponse<ClassSession>>('/classes/sessions', week);
    expect(all.content.length).toBeGreaterThan(5);
    expect(all.content.every((s) => s.branchId === ATLAS_COLOMBO_BRANCH_ID)).toBe(true);
    const keys = all.content.map((s) => `${s.date} ${s.startTime}`);
    expect(keys).toEqual([...keys].sort());

    const yoga = await get<PageResponse<ClassSession>>('/classes/sessions', {
      ...week,
      classTypeId: MOCK_TYPES.yoga,
    });
    expect(yoga.content).toHaveLength(3);
    expect(yoga.content.every((s) => s.classType.name === 'Yoga')).toBe(true);
  });

  it("books the members feature's seeded members (GET /members comes from there)", async () => {
    tokenStore.set(`mock.${createMockUser('OWNER').id}`);
    type Row = { id: string; memberNumber: string; firstName: string; lastName: string };
    const membersOf = async () =>
      (await get<PageResponse<Row>>('/members', { branchId: 'ALL', size: 100 })).content.map(
        (m) => ({
          id: m.id,
          memberNumber: m.memberNumber,
          fullName: `${m.firstName} ${m.lastName}`,
        }),
      );

    // GET /members leaves archived members out unless asked for them.
    const archived = (
      await get<PageResponse<Row>>('/members', { branchId: 'ALL', status: 'ARCHIVED', size: 100 })
    ).content.map((m) => ({
      id: m.id,
      memberNumber: m.memberNumber,
      fullName: `${m.firstName} ${m.lastName}`,
    }));
    expect([...(await membersOf()), ...archived]).toEqual(
      expect.arrayContaining(MOCK_MEMBER_REFS.atlas),
    );

    setMockTenant(PULSE_TENANT_ID);
    branchStore.set(PULSE_KANDY_BRANCH_ID);
    expect(await membersOf()).toEqual(expect.arrayContaining(MOCK_MEMBER_REFS.pulse));
  });
});

describe('classes mocks: booking and waitlist', () => {
  it('books into a session with spots left', async () => {
    const booking = await book(MOCK_SESSIONS.open, MOCK_MEMBERS.dinesh);
    expect(booking).toMatchObject({ status: 'BOOKED', waitlistPosition: null });
    expect((await session(MOCK_SESSIONS.open)).bookedCount).toBe(2);
  });

  it('puts the member on the waitlist when the session is full', async () => {
    const booking = await book(MOCK_SESSIONS.full, MOCK_MEMBERS.tharindu);
    expect(booking).toMatchObject({ status: 'WAITLISTED', waitlistPosition: 3 });
    expect(await session(MOCK_SESSIONS.full)).toMatchObject({ bookedCount: 4, waitlistCount: 3 });
  });

  it('promotes waitlist #1 when a booked member cancels and moves the rest up', async () => {
    const before = await bookingsOf(MOCK_SESSIONS.full);
    const booked = before.find((b) => b.status === 'BOOKED');
    if (!booked) throw new Error('seed has no booked member');

    const result = await post<CancelBookingResult>(`/classes/bookings/${booked.id}/cancel`);
    expect(result.cancelled.status).toBe('CANCELLED');
    expect(result.promoted).toMatchObject({
      member: { id: MOCK_MEMBERS.kavindi },
      status: 'BOOKED',
      waitlistPosition: null,
    });

    const after = await bookingsOf(MOCK_SESSIONS.full);
    expect(after.find((b) => b.member.id === MOCK_MEMBERS.malsha)).toMatchObject({
      status: 'WAITLISTED',
      waitlistPosition: 1,
    });
    expect(await session(MOCK_SESSIONS.full)).toMatchObject({ bookedCount: 4, waitlistCount: 1 });
  });

  it('closes the gap when a waitlisted member cancels', async () => {
    await book(MOCK_SESSIONS.full, MOCK_MEMBERS.tharindu); // #3
    const kavindi = (await bookingsOf(MOCK_SESSIONS.full)).find(
      (b) => b.member.id === MOCK_MEMBERS.kavindi,
    );
    const result = await post<CancelBookingResult>(`/classes/bookings/${kavindi?.id}/cancel`);
    expect(result.promoted).toBeNull();
    const positions = (await bookingsOf(MOCK_SESSIONS.full))
      .filter((b) => b.status === 'WAITLISTED')
      .map((b) => [b.member.id, b.waitlistPosition]);
    expect(positions).toEqual([
      [MOCK_MEMBERS.malsha, 1],
      [MOCK_MEMBERS.tharindu, 2],
    ]);
  });

  it('rejects a second booking of the same member', async () => {
    expect(await apiErrorOf(book(MOCK_SESSIONS.full, MOCK_MEMBERS.dinesh))).toMatchObject({
      status: 409,
      code: 'ALREADY_BOOKED',
    });
  });

  it('rejects bookings for a cancelled class', async () => {
    expect(await apiErrorOf(book(MOCK_SESSIONS.cancelled, MOCK_MEMBERS.dinesh))).toMatchObject({
      status: 422,
      code: 'SESSION_CANCELLED',
    });
  });

  it.each<[EligibilityCode, string]>([
    ['NO_MEMBERSHIP', MOCK_MEMBERS.sameeraAtlas],
    ['NOT_STARTED', MOCK_MEMBERS.lahiru],
    ['EXPIRED', MOCK_MEMBERS.sanduni],
    ['FROZEN', MOCK_MEMBERS.nadeesha],
    ['CANCELLED', MOCK_MEMBERS.dineshW],
    ['BRANCH_NOT_ALLOWED', MOCK_MEMBERS.chathura],
    ['MEMBER_ARCHIVED', MOCK_MEMBERS.hiruniJ],
    ['CLASSES_NOT_INCLUDED', MOCK_MEMBERS.isuru],
  ])('returns 422 %s for an ineligible member', async (code, memberId) => {
    expect(await apiErrorOf(book(MOCK_SESSIONS.open, memberId))).toMatchObject({
      status: 422,
      code,
    });
  });

  it('returns 422 OUTSIDE_ALLOWED_TIME for an off-peak member in an evening class', async () => {
    const today = todayBusinessDate();
    const { content } = await get<PageResponse<ClassSession>>('/classes/sessions', {
      from: addDays(today, 1),
      to: addDays(today, 7),
      classTypeId: MOCK_TYPES.hiit,
      status: 'SCHEDULED',
      size: 50,
    });
    const evening = content.find((s) => s.startTime >= '16:00');
    if (!evening) throw new Error('seed has no upcoming evening HIIT class');

    expect(await apiErrorOf(book(evening.id, MOCK_MEMBERS.piumiF))).toMatchObject({
      status: 422,
      code: 'OUTSIDE_ALLOWED_TIME',
    });
    // The 09:00 Zumba is inside the off-peak window.
    expect((await book(MOCK_SESSIONS.open, MOCK_MEMBERS.piumiF)).status).toBe('BOOKED');
  });

  it('cancelling a class cancels every active booking', async () => {
    const cancelled = await post<ClassSession>(`/classes/sessions/${MOCK_SESSIONS.full}/cancel`, {
      reason: 'Air conditioning broken',
    });
    expect(cancelled).toMatchObject({ status: 'CANCELLED', bookedCount: 0, waitlistCount: 0 });
    const bookings = await bookingsOf(MOCK_SESSIONS.full);
    expect(bookings.every((b) => b.status === 'CANCELLED')).toBe(true);
  });

  it('requires a reason to cancel a class', async () => {
    expect(
      await apiErrorOf(post(`/classes/sessions/${MOCK_SESSIONS.open}/cancel`, { reason: ' ' })),
    ).toMatchObject({ status: 400, fieldErrors: [expect.objectContaining({ field: 'reason' })] });
  });

  it('does not mark attendance before the class day', async () => {
    const [booking] = await bookingsOf(MOCK_SESSIONS.full);
    expect(
      await apiErrorOf(post(`/classes/bookings/${booking?.id}/attendance`, { status: 'ATTENDED' })),
    ).toMatchObject({ status: 422, code: 'ATTENDANCE_TOO_EARLY' });
  });

  it("lists a member's bookings across sessions", async () => {
    const page = await get<PageResponse<ClassBooking>>(
      `/members/${MOCK_MEMBERS.malsha}/class-bookings`,
    );
    expect(page.content).toEqual([
      expect.objectContaining({ status: 'WAITLISTED', waitlistPosition: 2 }),
    ]);
  });
});

describe('classes mocks: settings and schedules', () => {
  it('creates and edits a room in the current branch', async () => {
    const room = await post<Room>('/classes/rooms', { name: 'Studio C', capacity: 18 });
    expect(room).toMatchObject({ branchId: ATLAS_COLOMBO_BRANCH_ID, active: true });
    const { data } = await apiClient.put<Room>(`/classes/rooms/${room.id}`, {
      name: 'Studio C',
      capacity: 18,
      active: false,
    });
    expect(data.active).toBe(false);
    expect(
      await apiErrorOf(post('/classes/rooms', { name: 'studio a', capacity: 5 })),
    ).toMatchObject({ status: 409, code: 'ROOM_NAME_TAKEN' });
  });

  it('validates class types', async () => {
    const error = await apiErrorOf(
      post<ClassType>('/classes/types', {
        name: '',
        color: 'PINK',
        defaultDurationMinutes: 5,
        defaultCapacity: 0,
      }),
    );
    expect(error.fieldErrors.map((f) => f.field).sort()).toEqual([
      'color',
      'defaultCapacity',
      'defaultDurationMinutes',
      'name',
    ]);
  });

  const nextMonday = addDays(startOfWeek(todayBusinessDate()), 7);
  const weekly: CreateScheduleRequest = {
    classTypeId: MOCK_TYPES.pilates,
    roomId: MOCK_ROOMS.studioA,
    instructorId: '00000000-0000-0000-0000-000000000004',
    recurrence: 'WEEKLY',
    daysOfWeek: [2, 4],
    startDate: nextMonday,
    endDate: addDays(nextMonday, 13),
    startTime: '12:00',
    durationMinutes: 50,
    capacity: 15,
  };

  it('generates weekly sessions on the chosen days', async () => {
    const schedule = await post<ClassSchedule>('/classes/schedules', weekly);
    expect(schedule.sessionCount).toBe(4);
    const sessions = await get<PageResponse<ClassSession>>('/classes/sessions', {
      from: nextMonday,
      to: addDays(nextMonday, 13),
      classTypeId: MOCK_TYPES.pilates,
      size: 50,
    });
    expect(sessions.content.map((s) => s.date)).toEqual([
      addDays(nextMonday, 1),
      addDays(nextMonday, 3),
      addDays(nextMonday, 8),
      addDays(nextMonday, 10),
    ]);
  });

  it('creates one session for a one-time class', async () => {
    const schedule = await post<ClassSchedule>('/classes/schedules', {
      ...weekly,
      recurrence: 'ONCE',
      daysOfWeek: [],
      endDate: null,
    });
    expect(schedule.sessionCount).toBe(1);
  });

  it('rejects a class that runs past midnight, but not one ending at midnight', async () => {
    const date = addDays(todayBusinessDate(), 3);
    const late = {
      classTypeId: MOCK_TYPES.yoga,
      roomId: MOCK_ROOMS.studioA,
      instructorId: '00000000-0000-0000-0000-000000000004',
      recurrence: 'ONCE',
      daysOfWeek: [],
      startDate: date,
      endDate: null,
      startTime: '23:30',
      durationMinutes: 60,
      capacity: 10,
    } satisfies CreateScheduleRequest;
    const error = await apiErrorOf(post('/classes/schedules', late));
    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
    expect(error.fieldErrors.map((e) => e.field)).toEqual(['durationMinutes']);

    await post('/classes/schedules', { ...late, durationMinutes: 30 });
    const page = await get<PageResponse<ClassSession>>('/classes/sessions', {
      from: date,
      to: date,
      size: 100,
    });
    expect(page.content.find((s) => s.startTime === '23:30')).toMatchObject({
      endTime: '00:00',
      status: 'SCHEDULED',
    });
  });

  it('rejects a capacity above the room and an inactive room', async () => {
    expect(await apiErrorOf(post('/classes/schedules', { ...weekly, capacity: 25 }))).toMatchObject(
      { status: 422, code: 'CAPACITY_EXCEEDS_ROOM' },
    );
    expect(
      await apiErrorOf(
        post('/classes/schedules', { ...weekly, roomId: MOCK_ROOMS.oldStudio, capacity: 5 }),
      ),
    ).toMatchObject({ status: 422, code: 'ROOM_INACTIVE' });
  });

  it('scopes rooms to the branch', async () => {
    branchStore.set(ATLAS_NUGEGODA_BRANCH_ID);
    const rooms = await get<PageResponse<Room>>('/classes/rooms');
    expect(rooms.content.map((r) => r.name)).toEqual(['Studio B']);
  });
});

describe('classes mocks: tenant isolation', () => {
  it("returns 404 for another tenant's session and booking", async () => {
    const [booking] = await bookingsOf(MOCK_SESSIONS.full);
    setMockTenant(PULSE_TENANT_ID);
    branchStore.set(PULSE_KANDY_BRANCH_ID);
    expect(await apiErrorOf(session(MOCK_SESSIONS.full))).toMatchObject({
      status: 404,
      code: 'SESSION_NOT_FOUND',
    });
    expect(await apiErrorOf(post(`/classes/bookings/${booking?.id}/cancel`))).toMatchObject({
      status: 404,
    });
    expect(await apiErrorOf(book(MOCK_SESSIONS.pulse, MOCK_MEMBERS.dinesh))).toMatchObject({
      status: 404,
      code: 'MEMBER_NOT_FOUND',
    });
    expect((await session(MOCK_SESSIONS.pulse)).classType.name).toBe('Yoga');
  });
});
