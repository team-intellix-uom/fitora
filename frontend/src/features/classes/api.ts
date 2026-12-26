/**
 * Classes API: plain request functions + TanStack Query hooks.
 * Pattern: see docs/decisions/002-frontend-architecture.md and @/lib/api/health.ts.
 * CONTRACT: docs/api/classes.md.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { MemberSummary } from '@/features/members';
import { apiClient } from '@/lib/api/client';
import type { PageResponse, UUID } from '@/lib/api/types';
import { useBranch } from '@/lib/branch';
import { qk } from '@/lib/query/queryKeys';

import type {
  CancelBookingResult,
  CancelSessionRequest,
  ClassBooking,
  ClassSchedule,
  ClassSession,
  ClassType,
  CreateScheduleRequest,
  Instructor,
  MarkAttendanceRequest,
  MemberRef,
  Room,
  SaveClassTypeRequest,
  SaveRoomRequest,
  SessionListParams,
  SettingsListParams,
} from './types';

/** Largest page the API allows (docs/api/classes.md#conventions). */
export const MAX_PAGE_SIZE = 500;
const MEMBER_SEARCH_SIZE = 10;

export const classesKeys = {
  rooms: (params: SettingsListParams) => [...qk.classes.all, 'rooms', { ...params }] as const,
  types: (params: SettingsListParams) => [...qk.classes.all, 'types', { ...params }] as const,
  instructors: () => [...qk.classes.all, 'instructors'] as const,
  sessions: (branchId: UUID | null, params: SessionListParams) =>
    [...qk.classes.all, 'sessions', branchId, { ...params }] as const,
  session: (id: UUID) => [...qk.classes.all, 'session', id] as const,
  bookings: (sessionId: UUID) => [...qk.classes.all, 'bookings', sessionId] as const,
  memberSearch: (branchId: UUID | null, search: string) =>
    [...qk.classes.all, 'member-search', branchId, search] as const,
};

// ---------------------------------------------------------------------------
// Rooms (current branch)
// ---------------------------------------------------------------------------

export async function getRooms(params: SettingsListParams): Promise<PageResponse<Room>> {
  const { data } = await apiClient.get<PageResponse<Room>>('/classes/rooms', { params });
  return data;
}

/** Silent: the list renders its own error state. Keeps the old page while paging. */
export function useRoomsQuery(params: SettingsListParams) {
  return useQuery({
    queryKey: classesKeys.rooms(params),
    queryFn: () => getRooms(params),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

export async function saveRoom({ id, body }: { id?: UUID; body: SaveRoomRequest }): Promise<Room> {
  const { data } = id
    ? await apiClient.put<Room>(`/classes/rooms/${id}`, body)
    : await apiClient.post<Room>('/classes/rooms', body);
  return data;
}

/** Silent: the form maps field errors and shows the rest itself. */
export function useSaveRoomMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveRoom,
    meta: { silent: true },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.classes.all }),
  });
}

// ---------------------------------------------------------------------------
// Class types (tenant-wide)
// ---------------------------------------------------------------------------

export async function getClassTypes(params: SettingsListParams): Promise<PageResponse<ClassType>> {
  const { data } = await apiClient.get<PageResponse<ClassType>>('/classes/types', { params });
  return data;
}

/** Silent: the list renders its own error state. Keeps the old page while paging. */
export function useClassTypesQuery(params: SettingsListParams) {
  return useQuery({
    queryKey: classesKeys.types(params),
    queryFn: () => getClassTypes(params),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

export async function saveClassType({
  id,
  body,
}: {
  id?: UUID;
  body: SaveClassTypeRequest;
}): Promise<ClassType> {
  const { data } = id
    ? await apiClient.put<ClassType>(`/classes/types/${id}`, body)
    : await apiClient.post<ClassType>('/classes/types', body);
  return data;
}

/** Silent: the form maps field errors and shows the rest itself. */
export function useSaveClassTypeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveClassType,
    meta: { silent: true },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.classes.all }),
  });
}

// ---------------------------------------------------------------------------
// Instructors
// ---------------------------------------------------------------------------

export async function getInstructors(): Promise<Instructor[]> {
  const { data } = await apiClient.get<Instructor[]>('/classes/instructors');
  return data;
}

/** Silent: callers show their own error state. */
export function useInstructorsQuery() {
  return useQuery({
    queryKey: classesKeys.instructors(),
    queryFn: getInstructors,
    meta: { silent: true },
  });
}

// ---------------------------------------------------------------------------
// Sessions and schedules (current branch)
// ---------------------------------------------------------------------------

export async function getSessions(params: SessionListParams): Promise<PageResponse<ClassSession>> {
  const { data } = await apiClient.get<PageResponse<ClassSession>>('/classes/sessions', { params });
  return data;
}

/**
 * Silent: the page renders its own error state. The branch is part of the key and old
 * data is not kept, so another week's or branch's classes never show under a new heading.
 */
export function useSessionsQuery(params: SessionListParams) {
  const { selectedBranchId } = useBranch();
  return useQuery({
    queryKey: classesKeys.sessions(selectedBranchId, params),
    queryFn: () => getSessions(params),
    meta: { silent: true },
  });
}

export async function createSchedule(body: CreateScheduleRequest): Promise<ClassSchedule> {
  const { data } = await apiClient.post<ClassSchedule>('/classes/schedules', body);
  return data;
}

/** Silent: the form maps field errors and shows the rest itself. */
export function useCreateScheduleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createSchedule,
    meta: { silent: true },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.classes.all }),
  });
}

export async function getSession(id: UUID): Promise<ClassSession> {
  const { data } = await apiClient.get<ClassSession>(`/classes/sessions/${id}`);
  return data;
}

/** Silent: the page renders its own not-found and error states. */
export function useSessionQuery(id: UUID) {
  return useQuery({
    queryKey: classesKeys.session(id),
    queryFn: () => getSession(id),
    meta: { silent: true },
  });
}

/**
 * Booking changes also refetch after a failure: most failures (class cancelled, started,
 * already booked) mean the page is out of date.
 */
function useRefreshClasses() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: qk.classes.all });
}

export async function cancelSession({
  id,
  body,
}: {
  id: UUID;
  body: CancelSessionRequest;
}): Promise<ClassSession> {
  const { data } = await apiClient.post<ClassSession>(`/classes/sessions/${id}/cancel`, body);
  return data;
}

/** Silent: the caller shows the error. */
export function useCancelSessionMutation() {
  const refresh = useRefreshClasses();
  return useMutation({ mutationFn: cancelSession, meta: { silent: true }, onSettled: refresh });
}

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

export async function getSessionBookings(sessionId: UUID): Promise<ClassBooking[]> {
  const { data } = await apiClient.get<ClassBooking[]>(`/classes/sessions/${sessionId}/bookings`);
  return data;
}

/** Silent: the tables render their own error state. */
export function useSessionBookingsQuery(sessionId: UUID) {
  return useQuery({
    queryKey: classesKeys.bookings(sessionId),
    queryFn: () => getSessionBookings(sessionId),
    meta: { silent: true },
  });
}

export async function bookMember({
  sessionId,
  memberId,
}: {
  sessionId: UUID;
  memberId: UUID;
}): Promise<ClassBooking> {
  const { data } = await apiClient.post<ClassBooking>(`/classes/sessions/${sessionId}/bookings`, {
    memberId,
  });
  return data;
}

/** Silent: the dialog explains eligibility and other errors itself. */
export function useBookMemberMutation() {
  const refresh = useRefreshClasses();
  return useMutation({ mutationFn: bookMember, meta: { silent: true }, onSettled: refresh });
}

export async function cancelBooking(id: UUID): Promise<CancelBookingResult> {
  const { data } = await apiClient.post<CancelBookingResult>(`/classes/bookings/${id}/cancel`);
  return data;
}

/** Silent: the caller shows the error. */
export function useCancelBookingMutation() {
  const refresh = useRefreshClasses();
  return useMutation({ mutationFn: cancelBooking, meta: { silent: true }, onSettled: refresh });
}

export async function markAttendance({
  id,
  body,
}: {
  id: UUID;
  body: MarkAttendanceRequest;
}): Promise<ClassBooking> {
  const { data } = await apiClient.post<ClassBooking>(`/classes/bookings/${id}/attendance`, body);
  return data;
}

/** Silent: the caller shows the error. */
export function useMarkAttendanceMutation() {
  const refresh = useRefreshClasses();
  return useMutation({ mutationFn: markAttendance, meta: { silent: true }, onSettled: refresh });
}

// ---------------------------------------------------------------------------
// Members (Module 4)
// ---------------------------------------------------------------------------

/**
 * CONTRACT(Module 4): GET /members?search&size (docs/api/members.md), scoped to the
 * X-Branch-Id branch; archived members are left out.
 */
export async function searchMembers(search: string): Promise<MemberRef[]> {
  const { data } = await apiClient.get<PageResponse<MemberSummary>>('/members', {
    params: { search, size: MEMBER_SEARCH_SIZE },
  });
  return data.content.map((m) => ({
    id: m.id,
    memberNumber: m.memberNumber,
    fullName: `${m.firstName} ${m.lastName}`,
  }));
}

/** Silent: the picker shows search errors in its result list. */
export function useMemberSearchQuery(search: string) {
  const { selectedBranchId } = useBranch();
  const term = search.trim();
  return useQuery({
    queryKey: classesKeys.memberSearch(selectedBranchId, term),
    queryFn: () => searchMembers(term),
    enabled: term.length > 0,
    meta: { silent: true },
  });
}
