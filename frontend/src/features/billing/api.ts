/**
 * Billing API: plain request functions + TanStack Query hooks.
 * Pattern: see docs/decisions/002-frontend-architecture.md and @/lib/api/health.ts.
 * CONTRACT: docs/api/billing.md.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Member, MemberSummary } from '@/features/members';
import { apiClient } from '@/lib/api/client';
import type { PageResponse, UUID } from '@/lib/api/types';
import { qk } from '@/lib/query/queryKeys';

import { saveBlob } from './lib/download';
import type {
  CreateServiceInvoiceRequest,
  DailyCollectionReport,
  Invoice,
  InvoiceListParams,
  InvoiceSummary,
  MemberBalance,
  MemberRef,
  OutstandingReport,
  Payment,
  PaymentListParams,
  PaymentMethodReport,
  RecordPaymentRequest,
  ReportRangeParams,
  RevenueGroupBy,
  RevenueReport,
} from './types';

/** Open invoices of one member are never paged in the UI; 100 is far above real counts. */
const OPEN_INVOICES_PAGE_SIZE = 100;
const MEMBER_SEARCH_SIZE = 10;
export const MEMBER_INVOICES_PAGE_SIZE = 10;

export const billingKeys = {
  memberOpenInvoices: (memberId: UUID) =>
    [...qk.billing.all, 'member-invoices', memberId, 'open'] as const,
  memberInvoices: (memberId: UUID, page: number) =>
    [...qk.billing.all, 'member-invoices', memberId, { page }] as const,
  memberBalance: (memberId: UUID) => [...qk.billing.all, 'member-balance', memberId] as const,
  member: (memberId: UUID) => [...qk.billing.all, 'member', memberId] as const,
  memberSearch: (search: string) => [...qk.billing.all, 'member-search', search] as const,
  payments: (params: PaymentListParams) => [...qk.billing.all, 'payments', { ...params }] as const,
  payment: (id: UUID) => [...qk.billing.all, 'payment', id] as const,
  report: (name: string, params: object) =>
    [...qk.billing.all, 'report', name, { ...params }] as const,
};

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

export async function getInvoices(
  params: InvoiceListParams,
): Promise<PageResponse<InvoiceSummary>> {
  const { data } = await apiClient.get<PageResponse<InvoiceSummary>>('/invoices', { params });
  return data;
}

/** Silent: the list page renders its own error state. Keeps the old page while paging. */
export function useInvoicesQuery(params: InvoiceListParams) {
  return useQuery({
    queryKey: qk.billing.list({ ...params }),
    queryFn: () => getInvoices(params),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

export async function getInvoice(id: UUID): Promise<Invoice> {
  const { data } = await apiClient.get<Invoice>(`/invoices/${id}`);
  return data;
}

/** Silent: the detail page renders its own error and not-found states. */
export function useInvoiceQuery(id: UUID) {
  return useQuery({
    queryKey: qk.billing.detail(id),
    queryFn: () => getInvoice(id),
    meta: { silent: true },
  });
}

/** Fetch the PDF through the API client (bearer token, tenant check) and save it. */
export async function downloadInvoicePdf(invoice: Pick<Invoice, 'number' | 'pdfUrl'>) {
  const { data } = await apiClient.get<Blob>(invoice.pdfUrl, { responseType: 'blob' });
  saveBlob(data, `${invoice.number}.pdf`);
}

export async function createServiceInvoice(body: CreateServiceInvoiceRequest): Promise<Invoice> {
  const { data } = await apiClient.post<Invoice>('/invoices', body);
  return data;
}

/** Silent: the form maps field errors and shows the rest itself. */
export function useCreateServiceInvoiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createServiceInvoice,
    meta: { silent: true },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.billing.all }),
  });
}

/** ISSUED and PARTIALLY_PAID invoices of a member, oldest due date first. */
export async function getMemberOpenInvoices(memberId: UUID): Promise<InvoiceSummary[]> {
  const { data } = await apiClient.get<PageResponse<InvoiceSummary>>(
    `/members/${memberId}/invoices`,
    { params: { open: true, size: OPEN_INVOICES_PAGE_SIZE } },
  );
  return data.content;
}

/** Silent: callers render their own error state. */
export function useMemberOpenInvoicesQuery(memberId: UUID) {
  return useQuery({
    queryKey: billingKeys.memberOpenInvoices(memberId),
    queryFn: () => getMemberOpenInvoices(memberId),
    meta: { silent: true },
  });
}

/** Every invoice of a member, oldest due date first (the member profile's Billing tab). */
export async function getMemberInvoices(
  memberId: UUID,
  page: number,
): Promise<PageResponse<InvoiceSummary>> {
  const { data } = await apiClient.get<PageResponse<InvoiceSummary>>(
    `/members/${memberId}/invoices`,
    { params: { page, size: MEMBER_INVOICES_PAGE_SIZE } },
  );
  return data;
}

/** Silent: the Billing tab renders its own error state. Keeps the old page while paging. */
export function useMemberInvoicesQuery(memberId: UUID, page: number) {
  return useQuery({
    queryKey: billingKeys.memberInvoices(memberId, page),
    queryFn: () => getMemberInvoices(memberId, page),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

export async function getMemberBalance(memberId: UUID): Promise<MemberBalance> {
  const { data } = await apiClient.get<MemberBalance>(`/members/${memberId}/balance`);
  return data;
}

/** Silent: the Billing tab renders its own error state. */
export function useMemberBalanceQuery(memberId: UUID) {
  return useQuery({
    queryKey: billingKeys.memberBalance(memberId),
    queryFn: () => getMemberBalance(memberId),
    meta: { silent: true },
  });
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

/**
 * The same `idempotencyKey` must be sent on every retry of one payment attempt,
 * so a retried request is never applied twice.
 */
export async function recordPayment(
  body: RecordPaymentRequest,
  idempotencyKey: string,
): Promise<Payment> {
  const { data } = await apiClient.post<Payment>('/payments', body, {
    headers: { 'Idempotency-Key': idempotencyKey },
  });
  return data;
}

export async function getPayments(params: PaymentListParams): Promise<PageResponse<Payment>> {
  const { data } = await apiClient.get<PageResponse<Payment>>('/payments', { params });
  return data;
}

/** Silent: the list page renders its own error state. Keeps the old page while paging. */
export function usePaymentsQuery(params: PaymentListParams) {
  return useQuery({
    queryKey: billingKeys.payments(params),
    queryFn: () => getPayments(params),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

export async function getPayment(id: UUID): Promise<Payment> {
  const { data } = await apiClient.get<Payment>(`/payments/${id}`);
  return data;
}

/** Silent: the receipt page renders its own error and not-found states. */
export function usePaymentQuery(id: UUID) {
  return useQuery({
    queryKey: billingKeys.payment(id),
    queryFn: () => getPayment(id),
    meta: { silent: true },
  });
}

/** Fetch the receipt PDF through the API client (bearer token, tenant check) and save it. */
export async function downloadReceiptPdf(payment: Pick<Payment, 'number' | 'receiptPdfUrl'>) {
  const { data } = await apiClient.get<Blob>(payment.receiptPdfUrl, { responseType: 'blob' });
  saveBlob(data, `${payment.number}.pdf`);
}

/** Silent: the record-payment dialog shows its own errors. */
export function useRecordPaymentMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      body,
      idempotencyKey,
    }: {
      body: RecordPaymentRequest;
      idempotencyKey: string;
    }) => recordPayment(body, idempotencyKey),
    meta: { silent: true },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.billing.all }),
  });
}

// ---------------------------------------------------------------------------
// Members (Module 4)
// ---------------------------------------------------------------------------

/**
 * CONTRACT(Module 4): GET /members?search&size (docs/api/members.md), scoped to the
 * X-Branch-Id branch. FINANCE gets 403 until the Request in docs/contracts.md lands.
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

/**
 * CONTRACT(Module 4): GET /members/{id} (docs/api/members.md), used to pre-fill the
 * member on "New invoice" opened from a member profile.
 */
export async function getMemberRef(memberId: UUID): Promise<MemberRef> {
  const { data } = await apiClient.get<Member>(`/members/${memberId}`);
  return {
    id: data.id,
    memberNumber: data.memberNumber,
    fullName: `${data.firstName} ${data.lastName}`,
  };
}

/** Silent: without the member the form simply starts empty. */
export function useMemberRefQuery(memberId: UUID | null) {
  return useQuery({
    queryKey: billingKeys.member(memberId ?? ''),
    queryFn: () => getMemberRef(memberId ?? ''),
    enabled: !!memberId,
    retry: false,
    meta: { silent: true },
  });
}

export function useMemberSearchQuery(search: string) {
  const term = search.trim();
  return useQuery({
    queryKey: billingKeys.memberSearch(term),
    queryFn: () => searchMembers(term),
    enabled: term.length > 0,
    meta: { silent: true },
  });
}

// ---------------------------------------------------------------------------
// Reports (docs/api/billing.md#reports)
// ---------------------------------------------------------------------------

export interface DailyCollectionParams {
  date: string;
  branchId?: UUID;
}

export interface RevenueReportParams extends ReportRangeParams {
  groupBy: RevenueGroupBy;
}

export interface OutstandingParams {
  asOf: string;
  branchId?: UUID;
  page?: number;
  size?: number;
}

export async function getDailyCollection(
  params: DailyCollectionParams,
): Promise<DailyCollectionReport> {
  const { data } = await apiClient.get<DailyCollectionReport>('/billing/reports/daily-collection', {
    params,
  });
  return data;
}

/** Silent: report pages render their own error state. */
export function useDailyCollectionQuery(params: DailyCollectionParams) {
  return useQuery({
    queryKey: billingKeys.report('daily-collection', params),
    queryFn: () => getDailyCollection(params),
    meta: { silent: true },
  });
}

export async function getRevenueReport(params: RevenueReportParams): Promise<RevenueReport> {
  const { data } = await apiClient.get<RevenueReport>('/billing/reports/revenue', { params });
  return data;
}

/** `enabled` is false while the picked range is invalid. */
export function useRevenueReportQuery(params: RevenueReportParams, enabled = true) {
  return useQuery({
    queryKey: billingKeys.report('revenue', params),
    queryFn: () => getRevenueReport(params),
    enabled,
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

export async function getOutstandingReport(params: OutstandingParams): Promise<OutstandingReport> {
  const { data } = await apiClient.get<OutstandingReport>('/billing/reports/outstanding', {
    params,
  });
  return data;
}

/** Keeps the old page while paging the member rows. */
export function useOutstandingReportQuery(params: OutstandingParams) {
  return useQuery({
    queryKey: billingKeys.report('outstanding', params),
    queryFn: () => getOutstandingReport(params),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

/** All rows as CSV, fetched through the API client (bearer token) and saved. */
export async function downloadOutstandingCsv(params: Omit<OutstandingParams, 'page' | 'size'>) {
  const { data } = await apiClient.get<Blob>('/billing/reports/outstanding.csv', {
    params,
    responseType: 'blob',
  });
  saveBlob(data, `outstanding-${params.asOf}.csv`);
}

export async function getPaymentMethodReport(
  params: ReportRangeParams,
): Promise<PaymentMethodReport> {
  const { data } = await apiClient.get<PaymentMethodReport>('/billing/reports/payment-methods', {
    params,
  });
  return data;
}

/** `enabled` is false while the picked range is invalid. */
export function usePaymentMethodReportQuery(params: ReportRangeParams, enabled = true) {
  return useQuery({
    queryKey: billingKeys.report('payment-methods', params),
    queryFn: () => getPaymentMethodReport(params),
    enabled,
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}
