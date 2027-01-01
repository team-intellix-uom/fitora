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
  BookSessionRequest,
  CancelSessionRequest,
  CreateLeaveRequest,
  CreateTrainerRequest,
  FreeSlots,
  FreeSlotsParams,
  MemberPtPackage,
  MemberPtPackageStatus,
  MemberRef,
  PtPackage,
  PtPackageListParams,
  PtPackageRequest,
  PtSession,
  PtSessionListParams,
  RescheduleSessionRequest,
  SellPtPackageRequest,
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
  packages: () => [...qk.training.all, 'packages'] as const,
  packageList: (params: PtPackageListParams) =>
    [...qk.training.all, 'packages', 'list', params] as const,
  /** Every member's PT packages (a sale changes them). */
  allMemberPackages: () => [...qk.training.all, 'member-packages'] as const,
  memberPackages: (memberId: UUID, status?: MemberPtPackageStatus) =>
    [...qk.training.all, 'member-packages', memberId, status] as const,
  memberSearch: (term: string) => [...qk.training.all, 'member-search', term] as const,
  memberRef: (id: UUID) => [...qk.training.all, 'member-ref', id] as const,
  memberPackage: (id: UUID) => [...qk.training.all, 'member-packages', 'detail', id] as const,
  sessions: () => [...qk.training.all, 'sessions'] as const,
  sessionList: (params: PtSessionListParams) =>
    [...qk.training.all, 'sessions', 'list', params] as const,
  /** Every cached free-slot query (a booking changes them all). */
  allFreeSlots: () => [...qk.training.all, 'free-slots'] as const,
  freeSlots: (trainerId: UUID, params: FreeSlotsParams) =>
    [...qk.training.all, 'free-slots', trainerId, params] as const,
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

// ---------------------------------------------------------------------------
// PT packages
// ---------------------------------------------------------------------------

/** Active packages offered on the sell page (the API caps `size` at 100). */
export const PACKAGES_FOR_SALE_SIZE = 100;

export async function getPtPackages(params: PtPackageListParams): Promise<PageResponse<PtPackage>> {
  const { data } = await apiClient.get<PageResponse<PtPackage>>('/pt-packages', { params });
  return data;
}

/** Silent: the page renders its own error state. Keeps the old page while paging. */
export function usePtPackagesQuery(params: PtPackageListParams) {
  return useQuery({
    queryKey: trainingKeys.packageList(params),
    queryFn: () => getPtPackages(params),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

/** Silent: the sell page renders its own error state. */
export function usePtPackagesForSaleQuery() {
  const params: PtPackageListParams = { active: true, size: PACKAGES_FOR_SALE_SIZE };
  return useQuery({
    queryKey: trainingKeys.packageList(params),
    queryFn: async () => (await getPtPackages(params)).content,
    meta: { silent: true },
  });
}

export async function createPtPackage(body: PtPackageRequest): Promise<PtPackage> {
  const { data } = await apiClient.post<PtPackage>('/pt-packages', body);
  return data;
}

export async function updatePtPackage(id: UUID, body: PtPackageRequest): Promise<PtPackage> {
  const { data } = await apiClient.put<PtPackage>(`/pt-packages/${id}`, body);
  return data;
}

export async function archivePtPackage(id: UUID): Promise<PtPackage> {
  const { data } = await apiClient.post<PtPackage>(`/pt-packages/${id}/archive`);
  return data;
}

export async function restorePtPackage(id: UUID): Promise<PtPackage> {
  const { data } = await apiClient.post<PtPackage>(`/pt-packages/${id}/restore`);
  return data;
}

export async function deletePtPackage(id: UUID): Promise<void> {
  await apiClient.delete(`/pt-packages/${id}`);
}

function useInvalidatePackages() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: trainingKeys.packages() });
}

/** Create (no `id`) or edit. Silent: the drawer shows field errors and a banner. */
export function useSavePtPackageMutation() {
  const invalidate = useInvalidatePackages();
  return useMutation({
    mutationFn: ({ id, body }: { id?: UUID; body: PtPackageRequest }) =>
      id ? updatePtPackage(id, body) : createPtPackage(body),
    meta: { silent: true },
    onSuccess: invalidate,
  });
}

/** Archive or restore. Errors use the global toast. */
export function useSetPtPackageArchivedMutation() {
  const invalidate = useInvalidatePackages();
  return useMutation({
    mutationFn: ({ id, archived }: { id: UUID; archived: boolean }) =>
      archived ? archivePtPackage(id) : restorePtPackage(id),
    onSuccess: invalidate,
  });
}

/** Silent: the page explains PACKAGE_IN_USE. */
export function useDeletePtPackageMutation() {
  const invalidate = useInvalidatePackages();
  return useMutation({
    mutationFn: deletePtPackage,
    meta: { silent: true },
    onSuccess: invalidate,
  });
}

// ---------------------------------------------------------------------------
// Members (Module 4, docs/api/members.md) — for the sell flow's member step
// ---------------------------------------------------------------------------

const MEMBER_SEARCH_SIZE = 10;

const toMemberRef = (m: MemberSummary): MemberRef => ({
  id: m.id,
  memberNumber: m.memberNumber,
  fullName: `${m.firstName} ${m.lastName}`,
});

export async function searchMembers(search: string): Promise<MemberRef[]> {
  const { data } = await apiClient.get<PageResponse<MemberSummary>>('/members', {
    params: { search, size: MEMBER_SEARCH_SIZE },
  });
  return data.content.map(toMemberRef);
}

/** Silent: the picker shows its own error line. */
export function useMemberSearchQuery(search: string) {
  const term = search.trim();
  return useQuery({
    queryKey: trainingKeys.memberSearch(term),
    queryFn: () => searchMembers(term),
    enabled: term.length > 0,
    meta: { silent: true },
  });
}

export async function getMemberRef(id: UUID): Promise<MemberRef> {
  const { data } = await apiClient.get<MemberSummary>(`/members/${id}`);
  return toMemberRef(data);
}

/** Prefills `?memberId=` on the sell page. Silent: the page falls back to the picker. */
export function useMemberRefQuery(id: UUID | null) {
  return useQuery({
    queryKey: trainingKeys.memberRef(id ?? ''),
    queryFn: () => getMemberRef(id as UUID),
    enabled: !!id,
    meta: { silent: true },
  });
}

// ---------------------------------------------------------------------------
// Member packages
// ---------------------------------------------------------------------------

export async function getMemberPtPackages(
  memberId: UUID,
  status?: MemberPtPackageStatus,
): Promise<MemberPtPackage[]> {
  const { data } = await apiClient.get<MemberPtPackage[]>(`/members/${memberId}/pt-packages`, {
    params: { status },
  });
  return data;
}

/** Silent: callers show their own state (the sell page just leaves the hint out). */
export function useMemberPtPackagesQuery(memberId: UUID | null, status?: MemberPtPackageStatus) {
  return useQuery({
    queryKey: trainingKeys.memberPackages(memberId ?? '', status),
    queryFn: () => getMemberPtPackages(memberId as UUID, status),
    enabled: !!memberId,
    meta: { silent: true },
  });
}

/** Selling branch: the X-Branch-Id header (the selected branch). */
export async function sellPtPackage(body: SellPtPackageRequest): Promise<MemberPtPackage> {
  const { data } = await apiClient.post<MemberPtPackage>('/member-pt-packages', body);
  return data;
}

/** Silent: the sell page puts errors on fields or in a banner. */
export function useSellPtPackageMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sellPtPackage,
    meta: { silent: true },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: trainingKeys.allMemberPackages() }),
        // soldCount changes.
        queryClient.invalidateQueries({ queryKey: trainingKeys.packages() }),
        // The sale created an invoice.
        queryClient.invalidateQueries({ queryKey: qk.billing.all }),
      ]),
  });
}

export async function getMemberPtPackage(id: UUID): Promise<MemberPtPackage> {
  const { data } = await apiClient.get<MemberPtPackage>(`/member-pt-packages/${id}`);
  return data;
}

/** The package behind a session (validity for rescheduling). Silent: callers fall back. */
export function useMemberPtPackageQuery(id: UUID | null) {
  return useQuery({
    queryKey: trainingKeys.memberPackage(id ?? ''),
    queryFn: () => getMemberPtPackage(id as UUID),
    enabled: !!id,
    meta: { silent: true },
  });
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export async function getPtSessions(params: PtSessionListParams): Promise<PageResponse<PtSession>> {
  const { data } = await apiClient.get<PageResponse<PtSession>>('/pt-sessions', { params });
  return data;
}

/**
 * Silent: the page renders its own error state. `enabled` waits for the branch
 * (the list is branch-scoped). Keeps the old page while paging.
 */
export function usePtSessionsQuery(params: PtSessionListParams, enabled = true) {
  return useQuery({
    queryKey: trainingKeys.sessionList(params),
    queryFn: () => getPtSessions(params),
    enabled,
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

export async function getFreeSlots(trainerId: UUID, params: FreeSlotsParams): Promise<FreeSlots> {
  const { data } = await apiClient.get<FreeSlots>(`/trainers/${trainerId}/free-slots`, {
    params,
  });
  return data;
}

/** `params` null until trainer, date, duration and branch are known. Silent. */
export function useFreeSlotsQuery(trainerId: UUID | null, params: FreeSlotsParams | null) {
  return useQuery({
    queryKey: trainingKeys.freeSlots(trainerId ?? '', params ?? ({} as FreeSlotsParams)),
    queryFn: () => getFreeSlots(trainerId as UUID, params as FreeSlotsParams),
    enabled: !!trainerId && !!params,
    meta: { silent: true },
  });
}

export async function bookSession(body: BookSessionRequest): Promise<PtSession> {
  const { data } = await apiClient.post<PtSession>('/pt-sessions', body);
  return data;
}

export async function rescheduleSession(
  id: UUID,
  body: RescheduleSessionRequest,
): Promise<PtSession> {
  const { data } = await apiClient.post<PtSession>(`/pt-sessions/${id}/reschedule`, body);
  return data;
}

export async function cancelSession(id: UUID, body: CancelSessionRequest): Promise<PtSession> {
  const { data } = await apiClient.post<PtSession>(`/pt-sessions/${id}/cancel`, body);
  return data;
}

/** A session change moves free slots, package balances and the session lists. */
function useInvalidateSessions() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: trainingKeys.sessions() }),
      queryClient.invalidateQueries({ queryKey: trainingKeys.allFreeSlots() }),
      queryClient.invalidateQueries({ queryKey: trainingKeys.allMemberPackages() }),
    ]);
}

/** Silent: the modal shows double bookings and other conflicts in a banner. */
export function useBookSessionMutation() {
  const invalidate = useInvalidateSessions();
  return useMutation({ mutationFn: bookSession, meta: { silent: true }, onSuccess: invalidate });
}

/** Silent: the dialog shows the error. */
export function useRescheduleSessionMutation() {
  const invalidate = useInvalidateSessions();
  return useMutation({
    mutationFn: ({ id, body }: { id: UUID; body: RescheduleSessionRequest }) =>
      rescheduleSession(id, body),
    meta: { silent: true },
    onSuccess: invalidate,
  });
}

/** Silent: the dialog shows the error. */
export function useCancelSessionMutation() {
  const invalidate = useInvalidateSessions();
  return useMutation({
    mutationFn: ({ id, body }: { id: UUID; body: CancelSessionRequest }) => cancelSession(id, body),
    meta: { silent: true },
    onSuccess: invalidate,
  });
}
