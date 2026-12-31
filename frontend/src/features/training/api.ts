/**
 * Training API: plain request functions + TanStack Query hooks.
 * Pattern: see docs/decisions/002-frontend-architecture.md and @/lib/api/health.ts.
 * CONTRACT: docs/api/training.md.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { MemberSummary } from '@/features/members';
import { apiClient } from '@/lib/api/client';
import type { PageResponse, UUID } from '@/lib/api/types';
import { qk } from '@/lib/query/queryKeys';

import type {
  CreateLeaveRequest,
  CreateTrainerRequest,
  Trainer,
  TrainerAvailability,
  TrainerCandidate,
  TrainerLeave,
  TrainerListParams,
  TrainerSummary,
  UpdateAvailabilityRequest,
  UpdateTrainerRequest,
} from './types';

export const ASSIGNED_MEMBERS_PAGE_SIZE = 10;

export const trainingKeys = {
  trainers: () => [...qk.training.all, 'trainers'] as const,
  trainerList: (params: TrainerListParams) =>
    [...qk.training.all, 'trainers', 'list', params] as const,
  trainerLists: () => [...qk.training.all, 'trainers', 'list'] as const,
  candidates: () => [...qk.training.all, 'trainers', 'candidates'] as const,
  trainer: (id: UUID) => [...qk.training.all, 'trainers', 'detail', id] as const,
  /** Every cached leave query of one trainer. */
  allLeave: (id: UUID) => [...qk.training.all, 'trainers', id, 'leave'] as const,
  availability: (id: UUID) => [...qk.training.all, 'trainers', id, 'availability'] as const,
  leave: (id: UUID, from?: string) => [...qk.training.all, 'trainers', id, 'leave', from] as const,
  assignedMembers: (id: UUID, page: number) =>
    [...qk.training.all, 'trainers', id, 'assigned-members', page] as const,
};

// ---------------------------------------------------------------------------
// Trainers
// ---------------------------------------------------------------------------

export async function getTrainers(
  params: TrainerListParams,
): Promise<PageResponse<TrainerSummary>> {
  const { data } = await apiClient.get<PageResponse<TrainerSummary>>('/trainers', { params });
  return data;
}

/** Silent: the list renders its own error state. Keeps the old page while paging. */
export function useTrainersQuery(params: TrainerListParams) {
  return useQuery({
    queryKey: trainingKeys.trainerList(params),
    queryFn: () => getTrainers(params),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

export async function getTrainer(id: UUID): Promise<Trainer> {
  const { data } = await apiClient.get<Trainer>(`/trainers/${id}`);
  return data;
}

/** Silent: the profile renders its own not-found and error states. */
export function useTrainerQuery(id: UUID | undefined) {
  return useQuery({
    queryKey: trainingKeys.trainer(id ?? ''),
    queryFn: () => getTrainer(id as UUID),
    enabled: !!id,
    meta: { silent: true },
  });
}

export async function getTrainerCandidates(): Promise<TrainerCandidate[]> {
  const { data } = await apiClient.get<TrainerCandidate[]>('/trainers/candidates');
  return data;
}

/** Staff users with the TRAINER role and no profile yet (OWNER adds them). */
export function useTrainerCandidatesQuery(enabled: boolean) {
  return useQuery({
    queryKey: trainingKeys.candidates(),
    queryFn: getTrainerCandidates,
    enabled,
    meta: { silent: true },
  });
}

export async function createTrainer(body: CreateTrainerRequest): Promise<Trainer> {
  const { data } = await apiClient.post<Trainer>('/trainers', body);
  return data;
}

export async function updateTrainer(id: UUID, body: UpdateTrainerRequest): Promise<Trainer> {
  const { data } = await apiClient.put<Trainer>(`/trainers/${id}`, body);
  return data;
}

export async function uploadTrainerPhoto(id: UUID, file: File): Promise<{ photoUrl: string }> {
  const form = new FormData();
  form.append('file', file);
  const { data } = await apiClient.put<{ photoUrl: string }>(`/trainers/${id}/photo`, form);
  return data;
}

export async function removeTrainerPhoto(id: UUID): Promise<void> {
  await apiClient.delete(`/trainers/${id}/photo`);
}

/** Silent: the drawer shows field errors and a banner. */
export function useCreateTrainerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createTrainer,
    meta: { silent: true },
    onSuccess: (trainer) => {
      queryClient.setQueryData(trainingKeys.trainer(trainer.userId), trainer);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: trainingKeys.trainerLists() }),
        queryClient.invalidateQueries({ queryKey: trainingKeys.candidates() }),
      ]);
    },
  });
}

/** Silent: callers show the error (drawer banner, deactivate dialog). */
export function useUpdateTrainerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: UUID; body: UpdateTrainerRequest }) => updateTrainer(id, body),
    meta: { silent: true },
    onSuccess: (trainer) => {
      queryClient.setQueryData(trainingKeys.trainer(trainer.userId), trainer);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: trainingKeys.trainerLists() }),
        // Removing a branch drops its availability slots.
        queryClient.invalidateQueries({ queryKey: trainingKeys.availability(trainer.userId) }),
      ]);
    },
  });
}

/** Upload (`file`) or remove (`null`) the photo. Silent: the photo control shows the error. */
export function useTrainerPhotoMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, file }: { id: UUID; file: File | null }) => {
      if (file) await uploadTrainerPhoto(id, file);
      else await removeTrainerPhoto(id);
    },
    meta: { silent: true },
    onSuccess: (_data, { id }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: trainingKeys.trainer(id) }),
        queryClient.invalidateQueries({ queryKey: trainingKeys.trainerLists() }),
      ]),
  });
}

// ---------------------------------------------------------------------------
// Availability and leave
// ---------------------------------------------------------------------------

export async function getTrainerAvailability(id: UUID): Promise<TrainerAvailability> {
  const { data } = await apiClient.get<TrainerAvailability>(`/trainers/${id}/availability`);
  return data;
}

export function useTrainerAvailabilityQuery(id: UUID | undefined) {
  return useQuery({
    queryKey: trainingKeys.availability(id ?? ''),
    queryFn: () => getTrainerAvailability(id as UUID),
    enabled: !!id,
    meta: { silent: true },
  });
}

/** `from`: only leave ending on or after this date. */
export async function getTrainerLeave(id: UUID, from?: string): Promise<TrainerLeave[]> {
  const { data } = await apiClient.get<TrainerLeave[]>(`/trainers/${id}/leave`, {
    params: { from },
  });
  return data;
}

export function useTrainerLeaveQuery(id: UUID | undefined, from?: string) {
  return useQuery({
    queryKey: trainingKeys.leave(id ?? '', from),
    queryFn: () => getTrainerLeave(id as UUID, from),
    enabled: !!id,
    meta: { silent: true },
  });
}

export async function saveTrainerAvailability(
  id: UUID,
  body: UpdateAvailabilityRequest,
): Promise<TrainerAvailability> {
  const { data } = await apiClient.put<TrainerAvailability>(`/trainers/${id}/availability`, body);
  return data;
}

/** Silent: the editor maps the 422 field errors onto its rows. */
export function useSaveAvailabilityMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: UUID; body: UpdateAvailabilityRequest }) =>
      saveTrainerAvailability(id, body),
    meta: { silent: true },
    onSuccess: (availability) =>
      queryClient.setQueryData(trainingKeys.availability(availability.trainerId), availability),
  });
}

export async function createTrainerLeave(
  id: UUID,
  body: CreateLeaveRequest,
): Promise<TrainerLeave> {
  const { data } = await apiClient.post<TrainerLeave>(`/trainers/${id}/leave`, body);
  return data;
}

export async function deleteTrainerLeave(id: UUID, leaveId: UUID): Promise<void> {
  await apiClient.delete(`/trainers/${id}/leave/${leaveId}`);
}

/** Leave also changes "On leave" in the list. */
function useInvalidateLeave() {
  const queryClient = useQueryClient();
  return (id: UUID) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: trainingKeys.allLeave(id) }),
      queryClient.invalidateQueries({ queryKey: trainingKeys.trainerLists() }),
    ]);
}

/** Silent: the form shows overlap and booking conflicts in a banner. */
export function useCreateLeaveMutation() {
  const invalidate = useInvalidateLeave();
  return useMutation({
    mutationFn: ({ id, body }: { id: UUID; body: CreateLeaveRequest }) =>
      createTrainerLeave(id, body),
    meta: { silent: true },
    onSuccess: (_leave, { id }) => invalidate(id),
  });
}

/** Silent: the confirm dialog shows the error. */
export function useDeleteLeaveMutation() {
  const invalidate = useInvalidateLeave();
  return useMutation({
    mutationFn: ({ id, leaveId }: { id: UUID; leaveId: UUID }) => deleteTrainerLeave(id, leaveId),
    meta: { silent: true },
    onSuccess: (_data, { id }) => invalidate(id),
  });
}

// ---------------------------------------------------------------------------
// Assigned members (members API, docs/api/members.md)
// ---------------------------------------------------------------------------

export async function getAssignedMembers(
  trainerId: UUID,
  page: number,
): Promise<PageResponse<MemberSummary>> {
  const { data } = await apiClient.get<PageResponse<MemberSummary>>('/members', {
    params: { trainerId, page, size: ASSIGNED_MEMBERS_PAGE_SIZE, sort: 'lastName,asc' },
  });
  return data;
}

export function useAssignedMembersQuery(trainerId: UUID | undefined, page: number) {
  return useQuery({
    queryKey: trainingKeys.assignedMembers(trainerId ?? '', page),
    queryFn: () => getAssignedMembers(trainerId as UUID, page),
    enabled: !!trainerId,
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}
