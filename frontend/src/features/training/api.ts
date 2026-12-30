/**
 * Training API: plain request functions + TanStack Query hooks.
 * Pattern: see docs/decisions/002-frontend-architecture.md and @/lib/api/health.ts.
 * CONTRACT: docs/api/training.md.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import type { MemberSummary } from '@/features/members';
import { apiClient } from '@/lib/api/client';
import type { PageResponse, UUID } from '@/lib/api/types';
import { qk } from '@/lib/query/queryKeys';

import type {
  Trainer,
  TrainerAvailability,
  TrainerLeave,
  TrainerListParams,
  TrainerSummary,
} from './types';

export const ASSIGNED_MEMBERS_PAGE_SIZE = 10;

export const trainingKeys = {
  trainers: () => [...qk.training.all, 'trainers'] as const,
  trainerList: (params: TrainerListParams) =>
    [...qk.training.all, 'trainers', 'list', params] as const,
  trainer: (id: UUID) => [...qk.training.all, 'trainers', 'detail', id] as const,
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
