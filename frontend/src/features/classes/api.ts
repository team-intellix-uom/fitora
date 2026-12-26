/**
 * Classes API: plain request functions + TanStack Query hooks.
 * Pattern: see docs/decisions/002-frontend-architecture.md and @/lib/api/health.ts.
 * CONTRACT: docs/api/classes.md.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import type { PageResponse, UUID } from '@/lib/api/types';
import { useBranch } from '@/lib/branch';
import { qk } from '@/lib/query/queryKeys';

import type {
  ClassSchedule,
  ClassSession,
  ClassType,
  CreateScheduleRequest,
  Instructor,
  Room,
  SaveClassTypeRequest,
  SaveRoomRequest,
  SessionListParams,
  SettingsListParams,
} from './types';

/** Largest page the API allows (docs/api/classes.md#conventions). */
export const MAX_PAGE_SIZE = 500;

export const classesKeys = {
  rooms: (params: SettingsListParams) => [...qk.classes.all, 'rooms', { ...params }] as const,
  types: (params: SettingsListParams) => [...qk.classes.all, 'types', { ...params }] as const,
  instructors: () => [...qk.classes.all, 'instructors'] as const,
  sessions: (branchId: UUID | null, params: SessionListParams) =>
    [...qk.classes.all, 'sessions', branchId, { ...params }] as const,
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
