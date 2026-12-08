/**
 * Billing domain types. CONTRACT: mirror docs/api/billing.md.
 * Shared building blocks (UUID, PageResponse, PageParams) live in @/lib/api/types.
 * Money is a JSON number with 2 decimals (LKR); business dates are "YYYY-MM-DD".
 */
import type { PageParams, PageResponse, UUID } from '@/lib/api/types';

export const INVOICE_STATUSES = ['ISSUED', 'PARTIALLY_PAID', 'PAID'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const INVOICE_SOURCES = ['MEMBERSHIP', 'PT', 'CLASS', 'SERVICE'] as const;
export type InvoiceSource = (typeof INVOICE_SOURCES)[number];

export const PAYMENT_METHODS = ['CASH', 'CARD', 'BANK_TRANSFER', 'ONLINE'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const DISCOUNT_TYPES = ['AMOUNT', 'PERCENT'] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

export interface MemberRef {
  id: UUID;
  memberNumber: string;
  fullName: string;
}

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

export interface InvoiceSummary {
  id: UUID;
  /** INV-2026-000001 */
  number: string;
  status: InvoiceStatus;
  source: InvoiceSource;
  member: MemberRef;
  branchId: UUID;
  branchName: string;
  issueDate: string;
  dueDate: string;
  total: number;
  amountPaid: number;
  balanceDue: number;
  overdue: boolean;
}

export interface InvoiceItem {
  id: UUID;
  description: string;
  quantity: number;
  unitPrice: number;
  discountType: DiscountType;
  /** LKR amount (≤ lineSubtotal) or percent (≤ 100), per discountType. */
  discountValue: number;
  /** Resolved LKR amount off the line. */
  discountAmount: number;
  /** Percent, e.g. 15. Applied to the discounted amount. */
  taxRate: number;
  lineSubtotal: number;
  lineTax: number;
  lineTotal: number;
}

export interface InvoicePaymentRef {
  paymentId: UUID;
  number: string;
  method: PaymentMethod;
  paidAt: string;
  /** Amount allocated to this invoice. */
  amount: number;
}

export interface Invoice extends InvoiceSummary {
  items: InvoiceItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  notes: string | null;
  payments: InvoicePaymentRef[];
  /** Relative to /api/v1. */
  pdfUrl: string;
  createdAt: string;
}

export interface InvoiceListParams extends PageParams {
  search?: string;
  status?: InvoiceStatus;
  source?: InvoiceSource;
  memberId?: UUID;
  from?: string;
  to?: string;
  branchId?: UUID;
}

export interface MemberInvoiceParams extends PageParams {
  /** Only ISSUED and PARTIALLY_PAID, oldest due date first. */
  open?: boolean;
}

export interface ServiceInvoiceLine {
  description: string;
  quantity: number;
  unitPrice: number;
  discountType: DiscountType;
  discountValue: number;
  taxRate: number;
}

export interface CreateServiceInvoiceRequest {
  memberId: UUID;
  issueDate: string;
  dueDate: string;
  notes?: string | null;
  lines: ServiceInvoiceLine[];
}

export interface MemberBalance {
  memberId: UUID;
  outstanding: number;
  overdueAmount: number;
  openInvoiceCount: number;
  oldestDueDate: string | null;
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

export interface PaymentAllocation {
  invoiceId: UUID;
  invoiceNumber: string;
  amount: number;
}

export interface Payment {
  id: UUID;
  /** RCPT-2026-000001 */
  number: string;
  member: MemberRef;
  branchId: UUID;
  branchName: string;
  method: PaymentMethod;
  reference: string | null;
  amount: number;
  paidAt: string;
  allocations: PaymentAllocation[];
  /** Relative to /api/v1. */
  receiptPdfUrl: string;
}

export interface PaymentListParams extends PageParams {
  search?: string;
  method?: PaymentMethod;
  memberId?: UUID;
  from?: string;
  to?: string;
  branchId?: UUID;
}

export interface RecordPaymentRequest {
  memberId: UUID;
  method: PaymentMethod;
  amount: number;
  reference?: string | null;
  allocations: { invoiceId: UUID; amount: number }[];
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

export interface MethodTotal {
  method: PaymentMethod;
  count: number;
  amount: number;
}

export interface DailyCollectionReport {
  date: string;
  branchId: UUID | null;
  branchName: string | null;
  byMethod: MethodTotal[];
  paymentCount: number;
  grandTotal: number;
  payments: Payment[];
}

export type RevenueGroupBy = 'DAY' | 'MONTH';

export interface RevenuePoint {
  /** YYYY-MM-DD or YYYY-MM */
  period: string;
  invoiced: number;
  collected: number;
}

export interface RevenueReport {
  from: string;
  to: string;
  groupBy: RevenueGroupBy;
  points: RevenuePoint[];
  totals: { invoiced: number; collected: number };
}

/** Buckets by days past due (asOf − dueDate). docs/api/billing.md#outstanding */
export interface AgingBuckets {
  /** Due date after asOf: owed but not late. */
  notYetDue: number;
  days0to30: number;
  days31to60: number;
  days61to90: number;
  days90plus: number;
  total: number;
}

export interface OutstandingRow {
  member: MemberRef;
  openInvoiceCount: number;
  oldestDueDate: string;
  buckets: AgingBuckets;
}

export interface OutstandingReport {
  asOf: string;
  buckets: AgingBuckets;
  rows: PageResponse<OutstandingRow>;
}

export interface PaymentMethodShare extends MethodTotal {
  /** 0–1 */
  share: number;
}

export interface PaymentMethodReport {
  from: string;
  to: string;
  methods: PaymentMethodShare[];
  total: number;
}

export interface ReportRangeParams {
  from: string;
  to: string;
  branchId?: UUID;
}
