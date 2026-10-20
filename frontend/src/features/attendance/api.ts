import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AxiosError } from 'axios';

import { apiClient } from '@/lib/api/client';
import { ApiError, toApiError } from '@/lib/api/errors';
import type { PageParams, PageResponse, UUID } from '@/lib/api/types';
import { qk, type ListParams } from '@/lib/query/queryKeys';

import {
  ALREADY_CHECKED_IN,
  type CheckInRequest,
  type CheckInResult,
  type DailySummary,
  type MemberSummary,
  type Occupancy,
  type Visit,
  type VisitFilters,
  type VisitListParams,
  type VisitStatus,
} from './types';

// CONTRACT: paths and shapes follow docs/api/attendance.md.

// 1. plain request functions (no React)

/** 409 ALREADY_CHECKED_IN with its ProblemDetail extensions (docs/api/attendance.md). */
export class AlreadyCheckedInError extends ApiError {
  readonly visitId: UUID;
  readonly checkedInAt: string;
  readonly member: MemberSummary;

  constructor(
    base: ApiError,
    extra: { visitId: UUID; checkedInAt: string; member: MemberSummary },
  ) {
    super(base);
    this.visitId = extra.visitId;
    this.checkedInAt = extra.checkedInAt;
    this.member = extra.member;
  }
}

export function isAlreadyCheckedInError(error: unknown): error is AlreadyCheckedInError {
  return error instanceof AlreadyCheckedInError;
}

interface AlreadyCheckedInBody {
  visitId?: UUID;
  checkedInAt?: string;
  member?: MemberSummary;
}

/**
 * The 409's extensions (visitId, checkedInAt, member) don't survive the
 * client's error normalising, so that one status is resolved here.
 */
export async function checkIn(body: CheckInRequest): Promise<CheckInResult> {
  const response = await apiClient.post<CheckInResult>('/attendance/check-in', body, {
    validateStatus: (status) => (status >= 200 && status < 300) || status === 409,
  });
  if (response.status !== 409) return response.data;

  const base = toApiError(
    new AxiosError('Request failed', undefined, response.config, response.request, response),
  );
  const data = response.data as AlreadyCheckedInBody | null;
  if (base.code !== ALREADY_CHECKED_IN || !data?.visitId || !data.checkedInAt || !data.member) {
    throw base;
  }
  throw new AlreadyCheckedInError(base, {
    visitId: data.visitId,
    checkedInAt: data.checkedInAt,
    member: data.member,
  });
}

export async function checkOut(visitId: UUID): Promise<Visit> {
  const { data } = await apiClient.post<Visit>(`/attendance/${visitId}/check-out`);
  return data;
}

export async function getOccupancy(): Promise<Occupancy> {
  const { data } = await apiClient.get<Occupancy>('/attendance/occupancy');
  return data;
}

export type TodayParams = PageParams & { status?: VisitStatus };

export async function listToday(params: TodayParams): Promise<PageResponse<Visit>> {
  const { data } = await apiClient.get<PageResponse<Visit>>('/attendance/today', { params });
  return data;
}

export async function listVisits(params: VisitListParams): Promise<PageResponse<Visit>> {
  const { data } = await apiClient.get<PageResponse<Visit>>('/attendance/visits', { params });
  return data;
}

/** The CSV as a Blob; the caller starts the download. */
export async function exportVisits(filters: VisitFilters): Promise<Blob> {
  const { data } = await apiClient.get<Blob>('/attendance/visits/export', {
    params: filters,
    responseType: 'blob',
    headers: { Accept: 'text/csv' },
  });
  return data;
}

export async function getDailySummary(date: string): Promise<DailySummary> {
  const { data } = await apiClient.get<DailySummary>('/attendance/summary/daily', {
    params: { date },
  });
  return data;
}

export async function lookupMembers(q: string): Promise<MemberSummary[]> {
  const { data } = await apiClient.get<MemberSummary[]>('/attendance/member-lookup', {
    params: { q },
  });
  return data;
}

// 2. query keys (under qk.attendance so one invalidation refreshes everything)

const keys = {
  all: qk.attendance.all,
  occupancy: [...qk.attendance.all, 'occupancy'] as const,
  today: (params: ListParams) => [...qk.attendance.all, 'today', params] as const,
  visits: (params: ListParams) => [...qk.attendance.all, 'visits', params] as const,
  summary: (date: string) => [...qk.attendance.all, 'summary', date] as const,
  lookup: (q: string) => [...qk.attendance.all, 'lookup', q] as const,
};

/** Reception screens poll so several front-desk tablets stay in step. */
const RECEPTION_REFRESH_MS = 30_000;

// 3. hooks

export function useCheckInMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: checkIn,
    // The result card renders every outcome, including errors.
    meta: { silent: true },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
}

export function useCheckOutMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: checkOut,
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
}

export function useOccupancyQuery() {
  return useQuery({
    queryKey: keys.occupancy,
    queryFn: getOccupancy,
    refetchInterval: RECEPTION_REFRESH_MS,
  });
}

export function useTodayQuery(params: TodayParams) {
  return useQuery({
    queryKey: keys.today({ ...params }),
    queryFn: () => listToday(params),
    placeholderData: keepPreviousData,
    refetchInterval: RECEPTION_REFRESH_MS,
  });
}

export function useVisitsQuery(params: VisitListParams, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: keys.visits({ ...params }),
    queryFn: () => listVisits(params),
    placeholderData: keepPreviousData,
    enabled: options.enabled,
  });
}

export function useDailySummaryQuery(date: string) {
  return useQuery({
    queryKey: keys.summary(date),
    queryFn: () => getDailySummary(date),
  });
}

export const MEMBER_LOOKUP_MIN_LENGTH = 2;

export function useMemberLookupQuery(q: string) {
  return useQuery({
    queryKey: keys.lookup(q),
    queryFn: () => lookupMembers(q),
    enabled: q.length >= MEMBER_LOOKUP_MIN_LENGTH,
    // The search list renders its own error.
    meta: { silent: true },
    placeholderData: keepPreviousData,
  });
}

export function useExportVisitsMutation() {
  return useMutation({ mutationFn: exportVisits });
}
