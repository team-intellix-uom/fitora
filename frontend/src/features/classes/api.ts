/**
 * Classes API: plain request functions + TanStack Query hooks.
 * Pattern: see docs/decisions/002-frontend-architecture.md and @/lib/api/health.ts.
 * CONTRACT: docs/api/classes.md.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import type { PageResponse, UUID } from '@/lib/api/types';
import { qk } from '@/lib/query/queryKeys';

import type {
  ClassType,
  Room,
  SaveClassTypeRequest,
  SaveRoomRequest,
  SettingsListParams,
} from './types';

export const classesKeys = {
  rooms: (params: SettingsListParams) => [...qk.classes.all, 'rooms', { ...params }] as const,
  types: (params: SettingsListParams) => [...qk.classes.all, 'types', { ...params }] as const,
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
