import { http, HttpResponse, type HttpHandler } from 'msw';

import type { FieldError, UUID } from '@/lib/api/types';
import { formatLKR } from '@/lib/utils/format';
import {
  ATLAS_COLOMBO_BRANCH_ID,
  ATLAS_NUGEGODA_BRANCH_ID,
  ATLAS_TENANT_ID,
  PULSE_KANDY_BRANCH_ID,
  PULSE_TENANT_ID,
  apiUrl,
  branchFromRequest,
  branchesOf,
  businessRule,
  currentTenantId,
  db,
  notFound,
  onMockDbReset,
  paginate,
  problem,
  validationError,
} from '@/mocks/db';

import {
  addDays,
  businessDateOf,
  daysBetween,
  isBusinessDate,
  monthOf,
  todayBusinessDate,
} from './lib/dates';
import {
  computeLine,
  computeTotals,
  fromCents,
  toCents,
  type Cents,
  type LineInput,
} from './lib/money';
import {
  DISCOUNT_TYPES,
  INVOICE_SOURCES,
  INVOICE_STATUSES,
  PAYMENT_METHODS,
  type AgingBuckets,
  type DailyCollectionReport,
  type Invoice,
  type InvoiceItem,
  type InvoiceSource,
  type InvoiceSummary,
  type MemberBalance,
  type MemberRef,
  type OutstandingReport,
  type OutstandingRow,
  type Payment,
  type PaymentMethod,
  type PaymentMethodReport,
  type RevenueGroupBy,
  type RevenueReport,
} from './types';

/**
 * MSW handlers for the Billing API, picked up by src/mocks/registry.ts.
 * CONTRACT: keep paths, shapes, status codes and error codes matching docs/api/billing.md.
 *
 * Seed dates are relative to today, so overdue invoices and aging buckets look the
 * same whenever the mocks run. Every amount comes from lib/money.ts.
 */

// ---------------------------------------------------------------------------
// Members (GET /members now comes from the members feature; these mirror its
// seed in src/features/members/mocks.ts so invoices point at real mock members)
// ---------------------------------------------------------------------------

interface StoredMember extends MemberRef {
  tenantId: UUID;
}

/** Seeded member ids (same as the members mocks), for tests. */
export const MOCK_MEMBERS = {
  dinesh: '22222222-0000-0000-0000-000000000001',
  piumi: '33333333-0000-0000-0001-000000000001',
  chathura: '33333333-0000-0000-0001-000000000002',
  sanduni: '33333333-0000-0000-0001-000000000003',
  nadeesha: '33333333-0000-0000-0001-000000000007',
  isuru: '33333333-0000-0000-0001-000000000008',
  sameera: '33333333-0000-0000-0002-000000000040',
  dilhani: '33333333-0000-0000-0002-000000000041',
} as const;

/**
 * The member the mock-auth MEMBER user is (mocks cannot see the JWT): the members
 * mocks' portal account, member@atlasfitness.lk.
 */
export const ME_MEMBER_ID = MOCK_MEMBERS.dinesh;

function seedMembers(): StoredMember[] {
  const atlas = (id: UUID, memberNumber: string, fullName: string): StoredMember => ({
    tenantId: ATLAS_TENANT_ID,
    id,
    memberNumber,
    fullName,
  });
  const pulse = (id: UUID, memberNumber: string, fullName: string): StoredMember => ({
    ...atlas(id, memberNumber, fullName),
    tenantId: PULSE_TENANT_ID,
  });
  return [
    atlas(MOCK_MEMBERS.dinesh, 'MEM-000036', 'Dinesh Perera'),
    atlas(MOCK_MEMBERS.piumi, 'MEM-000035', 'Piumi Herath'),
    atlas(MOCK_MEMBERS.chathura, 'MEM-000034', 'Chathura Silva'),
    atlas(MOCK_MEMBERS.sanduni, 'MEM-000033', 'Sanduni Ekanayake'),
    atlas(MOCK_MEMBERS.nadeesha, 'MEM-000029', 'Nadeesha Fernando'),
    atlas(MOCK_MEMBERS.isuru, 'MEM-000028', 'Isuru Dissanayake'),
    pulse(MOCK_MEMBERS.sameera, 'MEM-000004', 'Sameera Gunawardena'),
    pulse(MOCK_MEMBERS.dilhani, 'MEM-000003', 'Dilhani Bandara'),
  ];
}

/** Billing's seeded members as MemberRefs per tenant, for the drift test. */
export const MOCK_MEMBER_REFS = {
  atlas: seedMembers()
    .filter((m) => m.tenantId === ATLAS_TENANT_ID)
    .map(memberRef),
  pulse: seedMembers()
    .filter((m) => m.tenantId === PULSE_TENANT_ID)
    .map(memberRef),
};

// ---------------------------------------------------------------------------
// Stored records (tenantId is internal; it never goes over the wire)
// ---------------------------------------------------------------------------

interface StoredInvoice {
  tenantId: UUID;
  id: UUID;
  number: string;
  source: InvoiceSource;
  member: MemberRef;
  branchId: UUID;
  issueDate: string;
  dueDate: string;
  items: InvoiceItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  notes: string | null;
  createdAt: string;
}

interface StoredPayment extends Payment {
  tenantId: UUID;
}

interface IdempotencyEntry {
  fingerprint: string;
  payment: StoredPayment;
}

interface BillingState {
  members: StoredMember[];
  invoices: StoredInvoice[];
  payments: StoredPayment[];
  /** `${tenantId}:${key}` -> stored response */
  idempotency: Map<string, IdempotencyEntry>;
  /** `${tenantId}:${prefix}:${year}` -> last number */
  counters: Map<string, number>;
  nextId: number;
}

const emptyState = (): BillingState => ({
  members: seedMembers(),
  invoices: [],
  payments: [],
  idempotency: new Map(),
  counters: new Map(),
  nextId: 0,
});

let state = emptyState();

function newId(kind: 'c' | 'd'): UUID {
  state.nextId += 1;
  return `${kind}0000000-0000-4000-8000-${String(state.nextId).padStart(12, '0')}`;
}

function nextNumber(tenantId: UUID, prefix: 'INV' | 'RCPT', date: string): string {
  const year = date.slice(0, 4);
  const key = `${tenantId}:${prefix}:${year}`;
  const n = (state.counters.get(key) ?? 0) + 1;
  state.counters.set(key, n);
  return `${prefix}-${year}-${String(n).padStart(6, '0')}`;
}

function branchName(id: UUID): string {
  return db.branches.find((b) => b.id === id)?.name ?? '—';
}

function memberRef({ id, memberNumber, fullName }: StoredMember): MemberRef {
  return { id, memberNumber, fullName };
}

function buildItems(lines: readonly (LineInput & { description: string })[]): {
  items: InvoiceItem[];
  totals: ReturnType<typeof computeTotals>;
} {
  const totals = computeTotals(lines);
  const items = lines.map((line, i) => ({
    id: newId('c'),
    description: line.description,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    discountType: line.discountType,
    discountValue: line.discountValue,
    taxRate: line.taxRate,
    ...(totals.lines[i] ?? computeLine(line)),
  }));
  return { items, totals };
}

function createInvoice(input: {
  tenantId: UUID;
  member: StoredMember;
  branchId: UUID;
  source: InvoiceSource;
  issueDate: string;
  dueDate: string;
  notes?: string | null;
  lines: readonly (LineInput & { description: string })[];
}): StoredInvoice {
  const { items, totals } = buildItems(input.lines);
  const invoice: StoredInvoice = {
    tenantId: input.tenantId,
    id: newId('c'),
    number: nextNumber(input.tenantId, 'INV', input.issueDate),
    source: input.source,
    member: memberRef(input.member),
    branchId: input.branchId,
    issueDate: input.issueDate,
    dueDate: input.dueDate,
    items,
    subtotal: totals.subtotal,
    discountTotal: totals.discountTotal,
    taxTotal: totals.taxTotal,
    total: totals.total,
    notes: input.notes ?? null,
    createdAt: `${input.issueDate}T04:00:00.000Z`,
  };
  state.invoices.push(invoice);
  return invoice;
}

function createPayment(input: {
  tenantId: UUID;
  member: MemberRef;
  branchId: UUID;
  method: PaymentMethod;
  reference: string | null;
  paidAt: string;
  allocations: { invoice: StoredInvoice; amount: number }[];
}): StoredPayment {
  const id = newId('d');
  const payment: StoredPayment = {
    tenantId: input.tenantId,
    id,
    number: nextNumber(input.tenantId, 'RCPT', businessDateOf(input.paidAt)),
    member: input.member,
    branchId: input.branchId,
    branchName: branchName(input.branchId),
    method: input.method,
    reference: input.reference,
    amount: fromCents(input.allocations.reduce((t, a) => t + toCents(a.amount), 0)),
    paidAt: input.paidAt,
    allocations: input.allocations.map(({ invoice, amount }) => ({
      invoiceId: invoice.id,
      invoiceNumber: invoice.number,
      amount,
    })),
    receiptPdfUrl: `/payments/${id}/receipt.pdf`,
  };
  state.payments.push(payment);
  return payment;
}

// ---------------------------------------------------------------------------
// Seed
// ---------------------------------------------------------------------------

type SeedLine = Partial<LineInput> & { description: string; unitPrice: number };

const seedLine = (l: SeedLine): LineInput & { description: string } => ({
  quantity: 1,
  discountType: 'AMOUNT',
  discountValue: 0,
  taxRate: 0,
  ...l,
});

function seed(): void {
  state = emptyState();
  const today = todayBusinessDate();
  const day = (offset: number) => addDays(today, offset);
  const member = (id: UUID) => state.members.find((m) => m.id === id) as StoredMember;

  const inv = (
    tenantId: UUID,
    who: UUID,
    branchId: UUID,
    source: InvoiceSource,
    issueOffset: number,
    dueOffset: number,
    lines: SeedLine[],
  ) =>
    createInvoice({
      tenantId,
      member: member(who),
      branchId,
      source,
      issueDate: day(issueOffset),
      dueDate: day(dueOffset),
      lines: lines.map(seedLine),
    });

  let minute = 0;
  const pay = (
    offset: number,
    method: PaymentMethod,
    reference: string | null,
    allocations: [StoredInvoice, number][],
  ) => {
    const [first] = allocations;
    if (!first) throw new Error('seed payment needs an allocation');
    minute += 7;
    // 04:00Z = 09:30 in Colombo, so the business date is the same day.
    const paidAt = `${day(offset)}T04:${String(minute % 60).padStart(2, '0')}:00.000Z`;
    createPayment({
      tenantId: first[0].tenantId,
      member: first[0].member,
      branchId: first[0].branchId,
      method,
      reference,
      paidAt,
      allocations: allocations.map(([invoice, amount]) => ({ invoice, amount })),
    });
  };

  const A = ATLAS_TENANT_ID;
  const COL = ATLAS_COLOMBO_BRANCH_ID;
  const NUG = ATLAS_NUGEGODA_BRANCH_ID;
  const M = MOCK_MEMBERS;
  const gold = { description: 'Monthly membership - Gold', unitPrice: 15000 };

  // Atlas Fitness
  const i1 = inv(A, M.piumi, COL, 'MEMBERSHIP', -35, -21, [gold]); // partial, 0-30 days late
  inv(A, M.piumi, COL, 'PT', -10, 4, [
    {
      description: 'PT session pack (5)',
      unitPrice: 12500,
      discountType: 'PERCENT',
      discountValue: 10,
    },
  ]); // not yet due
  inv(A, M.sanduni, COL, 'SERVICE', -1, 13, [
    {
      description: 'Locker rental (month)',
      unitPrice: 2500,
      discountType: 'PERCENT',
      discountValue: 10,
      taxRate: 15,
    },
    { description: 'Towel', quantity: 2, unitPrice: 300 },
  ]);
  const i4 = inv(A, M.sanduni, NUG, 'MEMBERSHIP', -80, -75, [
    { description: 'Quarterly membership - Silver', unitPrice: 36000, discountValue: 1000 },
  ]); // paid
  inv(A, M.chathura, NUG, 'CLASS', -70, -65, [
    { description: 'Yoga class pass (10)', unitPrice: 4500 },
  ]); // 61-90
  const i6 = inv(A, M.chathura, COL, 'SERVICE', -120, -110, [
    { description: 'Personal locker (annual)', unitPrice: 6000, taxRate: 15 },
  ]); // partial, 90+
  const i7 = inv(A, M.nadeesha, COL, 'MEMBERSHIP', -50, -45, [gold]); // partial, 31-60
  const i8 = inv(A, M.dinesh, COL, 'MEMBERSHIP', -30, -16, [gold]); // paid
  inv(A, M.dinesh, COL, 'CLASS', -2, 12, [{ description: 'Spin class pass (5)', unitPrice: 3000 }]);
  const i10 = inv(A, M.isuru, NUG, 'MEMBERSHIP', -5, 9, [gold]); // paid today
  const i11 = inv(A, M.isuru, NUG, 'SERVICE', 0, 14, [
    { description: 'Protein shake', quantity: 3, unitPrice: 850 },
  ]); // paid today
  const i12 = inv(A, M.nadeesha, COL, 'PT', -40, -30, [
    { description: 'PT session pack (5)', unitPrice: 12000 },
  ]);

  pay(-20, 'CASH', null, [[i1, 5000]]);
  pay(-1, 'CARD', 'AUTH 448812', [[i1, 2000]]);
  pay(-74, 'BANK_TRANSFER', 'BOC-TRX-99120', [[i4, 35000]]);
  pay(-100, 'CARD', 'AUTH 120044', [[i6, 2000]]);
  pay(-16, 'ONLINE', 'PAYHERE-55821', [[i8, 15000]]);
  pay(0, 'CASH', null, [[i10, 15000]]);
  pay(0, 'CARD', 'AUTH 771203', [[i11, 2550]]);
  pay(0, 'CASH', null, [
    [i12, 6000],
    [i7, 4000],
  ]);

  // Pulse Studio
  const B = PULSE_TENANT_ID;
  const KDY = PULSE_KANDY_BRANCH_ID;
  inv(B, M.sameera, KDY, 'MEMBERSHIP', -20, -10, [
    { description: 'Monthly membership', unitPrice: 9000 },
  ]);
  const p2 = inv(B, M.dilhani, KDY, 'SERVICE', -3, 11, [
    { description: 'Water bottle', unitPrice: 1200 },
  ]);
  pay(-3, 'CASH', null, [[p2, 1200]]);
}

seed();
onMockDbReset(seed);

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

const mine = <T extends { tenantId: UUID }>(rows: readonly T[]) =>
  rows.filter((r) => r.tenantId === currentTenantId());

function paidCents(invoiceId: UUID): Cents {
  return state.payments.reduce(
    (total, p) =>
      total +
      p.allocations.reduce((t, a) => (a.invoiceId === invoiceId ? t + toCents(a.amount) : t), 0),
    0,
  );
}

function balanceCents(invoice: StoredInvoice): Cents {
  return toCents(invoice.total) - paidCents(invoice.id);
}

function toSummary(invoice: StoredInvoice, today = todayBusinessDate()): InvoiceSummary {
  const paid = paidCents(invoice.id);
  const balance = toCents(invoice.total) - paid;
  return {
    id: invoice.id,
    number: invoice.number,
    status: balance === 0 ? 'PAID' : paid > 0 ? 'PARTIALLY_PAID' : 'ISSUED',
    source: invoice.source,
    member: invoice.member,
    branchId: invoice.branchId,
    branchName: branchName(invoice.branchId),
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    total: invoice.total,
    amountPaid: fromCents(paid),
    balanceDue: fromCents(balance),
    overdue: balance > 0 && invoice.dueDate < today,
  };
}

function toInvoice(invoice: StoredInvoice): Invoice {
  const payments = state.payments.flatMap((p) =>
    p.allocations
      .filter((a) => a.invoiceId === invoice.id)
      .map((a) => ({
        paymentId: p.id,
        number: p.number,
        method: p.method,
        paidAt: p.paidAt,
        amount: a.amount,
      })),
  );
  return {
    ...toSummary(invoice),
    items: invoice.items,
    subtotal: invoice.subtotal,
    discountTotal: invoice.discountTotal,
    taxTotal: invoice.taxTotal,
    notes: invoice.notes,
    payments,
    pdfUrl: `/invoices/${invoice.id}/pdf`,
    createdAt: invoice.createdAt,
  };
}

function toPayment({ tenantId: _tenantId, ...payment }: StoredPayment): Payment {
  return payment;
}

const findInvoice = (id: unknown) => mine(state.invoices).find((i) => i.id === id);
const findPayment = (id: unknown) => mine(state.payments).find((p) => p.id === id);
const findMember = (id: unknown) => mine(state.members).find((m) => m.id === id);

const byNewestIssue = (a: StoredInvoice, b: StoredInvoice) =>
  b.issueDate.localeCompare(a.issueDate) || b.number.localeCompare(a.number);
const byNewestPayment = (a: Payment, b: Payment) => b.paidAt.localeCompare(a.paidAt);

// ---------------------------------------------------------------------------
// Request helpers
// ---------------------------------------------------------------------------

const query = (request: Request) => new URL(request.url).searchParams;

function matches(search: string | null, ...values: (string | null)[]): boolean {
  if (!search) return true;
  const needle = search.trim().toLowerCase();
  return values.some((v) => v?.toLowerCase().includes(needle));
}

/** `branchId` query param: undefined = all branches; a foreign branch -> 404. */
function branchFilter(
  request: Request,
): { ok: true; branchId?: UUID } | { ok: false; response: Response } {
  const branchId = query(request).get('branchId');
  if (!branchId) return { ok: true };
  if (!branchesOf(currentTenantId()).some((b) => b.id === branchId)) {
    return { ok: false, response: notFound('BRANCH_NOT_FOUND', 'Branch not found') };
  }
  return { ok: true, branchId };
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = (await request.json()) as unknown;
    return typeof body === 'object' && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const hasAtMost2Decimals = (v: number) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const isMoney = (v: unknown): v is number => isNumber(v) && hasAtMost2Decimals(v);

function branchRequired() {
  return problem({
    status: 400,
    code: 'BRANCH_REQUIRED',
    message: 'Select a branch (X-Branch-Id) first',
  });
}

// ---------------------------------------------------------------------------
// PDFs (a one-page text PDF, enough for "download" to work in the browser)
// ---------------------------------------------------------------------------

function buildPdf(lines: string[]): string {
  const ascii = (s: string) => s.replace(/[^\x20-\x7e]/g, '-').replace(/[\\()]/g, '\\$&');
  const content = lines
    .map((line, i) => `BT /F1 ${i === 0 ? 16 : 11} Tf 50 ${790 - i * 18} Td (${ascii(line)}) Tj ET`)
    .join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let out = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = out.length;
    out += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return out;
}

function pdfResponse(filename: string, lines: string[]) {
  return new HttpResponse(buildPdf(lines), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}.pdf"`,
    },
  });
}

function invoicePdf(invoice: StoredInvoice) {
  const view = toInvoice(invoice);
  return pdfResponse(invoice.number, [
    `Invoice ${view.number}`,
    `${view.member.fullName} (${view.member.memberNumber}) - ${view.branchName}`,
    `Issued ${view.issueDate}, due ${view.dueDate} - ${view.status}`,
    '',
    ...view.items.map((i) => `${i.quantity} x ${i.description}: ${formatLKR(i.lineTotal)}`),
    '',
    `Subtotal ${formatLKR(view.subtotal)}  Discount ${formatLKR(view.discountTotal)}  Tax ${formatLKR(view.taxTotal)}`,
    `Total ${formatLKR(view.total)}  Paid ${formatLKR(view.amountPaid)}  Balance ${formatLKR(view.balanceDue)}`,
  ]);
}

// ---------------------------------------------------------------------------
// POST /invoices validation
// ---------------------------------------------------------------------------

interface ValidLine extends LineInput {
  description: string;
}

function validateServiceInvoice(body: Record<string, unknown>): FieldError[] {
  const errors: FieldError[] = [];
  const err = (field: string, message: string) => errors.push({ field, message });

  if (typeof body.memberId !== 'string' || !body.memberId) err('memberId', 'Member is required');
  if (!isBusinessDate(body.issueDate)) err('issueDate', 'Issue date is required');
  if (!isBusinessDate(body.dueDate)) err('dueDate', 'Due date is required');
  else if (isBusinessDate(body.issueDate) && body.dueDate < body.issueDate)
    err('dueDate', 'Due date cannot be before the issue date');
  if (body.notes != null && (typeof body.notes !== 'string' || body.notes.length > 500))
    err('notes', 'Notes must be at most 500 characters');

  const lines = body.lines;
  if (!Array.isArray(lines) || lines.length === 0) {
    err('lines', 'Add at least one line');
    return errors;
  }
  if (lines.length > 50) err('lines', 'At most 50 lines');

  lines.forEach((raw: unknown, i) => {
    const line = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
    const at = (f: string) => `lines[${i}].${f}`;
    const { description, quantity, unitPrice, discountType, discountValue, taxRate } = line;
    if (typeof description !== 'string' || !description.trim())
      err(at('description'), 'Description is required');
    else if (description.length > 200) err(at('description'), 'At most 200 characters');
    if (!isNumber(quantity) || !Number.isInteger(quantity) || quantity < 1)
      err(at('quantity'), 'Quantity must be a whole number of at least 1');
    if (!isMoney(unitPrice) || unitPrice <= 0)
      err(at('unitPrice'), 'Unit price must be more than 0');
    if (!isOneOf(DISCOUNT_TYPES, discountType)) err(at('discountType'), 'Choose amount or percent');
    if (!isMoney(discountValue) || discountValue < 0)
      err(at('discountValue'), 'Discount cannot be negative');
    else if (discountType === 'PERCENT' && discountValue > 100)
      err(at('discountValue'), 'Discount cannot be more than 100%');
    else if (
      discountType === 'AMOUNT' &&
      isNumber(quantity) &&
      isMoney(unitPrice) &&
      toCents(discountValue) > toCents(unitPrice) * quantity
    )
      err(at('discountValue'), 'Discount cannot be more than the line amount');
    if (!isMoney(taxRate) || taxRate < 0 || taxRate > 100)
      err(at('taxRate'), 'Tax must be between 0 and 100%');
  });
  return errors;
}

// ---------------------------------------------------------------------------
// POST /payments validation
// ---------------------------------------------------------------------------

interface PaymentBody {
  memberId: UUID;
  method: PaymentMethod;
  amount: number;
  reference: string | null;
  allocations: { invoiceId: UUID; amount: number }[];
}

function parsePayment(body: Record<string, unknown>): {
  errors: FieldError[];
  value?: PaymentBody;
} {
  const errors: FieldError[] = [];
  const err = (field: string, message: string) => errors.push({ field, message });
  const { memberId: member, method, amount, reference, allocations } = body;

  if (typeof member !== 'string' || !member) err('memberId', 'Member is required');
  if (!isOneOf(PAYMENT_METHODS, method)) err('method', 'Choose a payment method');
  if (!isMoney(amount) || amount <= 0) err('amount', 'Amount must be more than 0');
  const ref = typeof reference === 'string' ? reference.trim() : '';
  if (reference != null && typeof reference !== 'string')
    err('reference', 'Reference must be text');
  else if (ref.length > 100) err('reference', 'At most 100 characters');
  else if (isOneOf(PAYMENT_METHODS, method) && method !== 'CASH' && !ref)
    err('reference', 'Reference is required for card, bank transfer and online payments');

  const parsed: PaymentBody['allocations'] = [];
  if (!Array.isArray(allocations) || allocations.length === 0)
    err('allocations', 'Choose at least one invoice');
  else
    allocations.forEach((raw: unknown, i) => {
      const a = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
      if (typeof a.invoiceId !== 'string' || !a.invoiceId)
        err(`allocations[${i}].invoiceId`, 'Invoice is required');
      else if (!isMoney(a.amount) || a.amount <= 0)
        err(`allocations[${i}].amount`, 'Amount must be more than 0');
      else parsed.push({ invoiceId: a.invoiceId, amount: a.amount });
    });

  if (errors.length) return { errors };
  return {
    errors,
    value: {
      memberId: member as UUID,
      method: method as PaymentMethod,
      amount: amount as number,
      reference: ref || null,
      allocations: parsed,
    },
  };
}

/** Key-order independent JSON, so the same payment always gives the same fingerprint. */
function fingerprint(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(fingerprint).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b),
    );
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${fingerprint(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function recordPayment(request: Request, body: PaymentBody): Response {
  const tenantId = currentTenantId();
  const branch = branchFromRequest(request);
  if (!branch) return branchRequired();
  const member = findMember(body.memberId);
  if (!member) return notFound('MEMBER_NOT_FOUND', 'Member not found');

  const resolved: { invoice: StoredInvoice; amount: number }[] = [];
  for (const allocation of body.allocations) {
    const invoice = findInvoice(allocation.invoiceId);
    if (!invoice) return notFound('INVOICE_NOT_FOUND', 'Invoice not found');
    if (invoice.member.id !== member.id)
      return businessRule('INVOICE_MEMBER_MISMATCH', `${invoice.number} belongs to another member`);
    const balance = balanceCents(invoice);
    if (balance === 0)
      return businessRule('INVOICE_ALREADY_PAID', `${invoice.number} is already paid`);
    if (toCents(allocation.amount) > balance)
      return businessRule(
        'PAYMENT_EXCEEDS_BALANCE',
        `${formatLKR(allocation.amount)} is more than the ${formatLKR(fromCents(balance))} due on ${invoice.number}`,
      );
    resolved.push({ invoice, amount: allocation.amount });
  }
  const allocated = body.allocations.reduce((t, a) => t + toCents(a.amount), 0);
  if (allocated !== toCents(body.amount))
    return businessRule('ALLOCATION_MISMATCH', 'The allocations must add up to the payment amount');

  const payment = createPayment({
    tenantId,
    member: memberRef(member),
    branchId: branch.id,
    method: body.method,
    reference: body.reference,
    paidAt: new Date().toISOString(),
    allocations: resolved,
  });
  return HttpResponse.json(toPayment(payment), { status: 201 });
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

function rangeParams(request: Request): { errors: FieldError[]; from: string; to: string } {
  const q = query(request);
  const from = q.get('from') ?? '';
  const to = q.get('to') ?? '';
  const errors: FieldError[] = [];
  if (!isBusinessDate(from)) errors.push({ field: 'from', message: 'From date is required' });
  if (!isBusinessDate(to)) errors.push({ field: 'to', message: 'To date is required' });
  else if (isBusinessDate(from)) {
    if (to < from) errors.push({ field: 'to', message: 'To date cannot be before the from date' });
    else if (daysBetween(from, to) > 365)
      errors.push({ field: 'to', message: 'The range can be at most 366 days' });
  }
  return { errors, from, to };
}

function paymentsIn(from: string, to: string, branchId?: UUID): StoredPayment[] {
  return mine(state.payments).filter((p) => {
    const date = businessDateOf(p.paidAt);
    return date >= from && date <= to && (!branchId || p.branchId === branchId);
  });
}

function methodTotals(payments: readonly Payment[]) {
  return PAYMENT_METHODS.map((method) => {
    const rows = payments.filter((p) => p.method === method);
    return {
      method,
      count: rows.length,
      amount: fromCents(rows.reduce((t, p) => t + toCents(p.amount), 0)),
    };
  });
}

const BUCKET_KEYS = ['notYetDue', 'days0to30', 'days31to60', 'days61to90', 'days90plus'] as const;
type BucketKey = (typeof BUCKET_KEYS)[number];

/** docs/api/billing.md#outstanding: daysPastDue = asOf − dueDate. */
export function agingBucket(dueDate: string, asOf: string): BucketKey {
  const days = daysBetween(dueDate, asOf);
  if (days < 0) return 'notYetDue';
  if (days <= 30) return 'days0to30';
  if (days <= 60) return 'days31to60';
  if (days <= 90) return 'days61to90';
  return 'days90plus';
}

type BucketCents = Record<BucketKey, Cents>;
const emptyBuckets = (): BucketCents => ({
  notYetDue: 0,
  days0to30: 0,
  days31to60: 0,
  days61to90: 0,
  days90plus: 0,
});

function toBuckets(cents: BucketCents): AgingBuckets {
  return {
    notYetDue: fromCents(cents.notYetDue),
    days0to30: fromCents(cents.days0to30),
    days31to60: fromCents(cents.days31to60),
    days61to90: fromCents(cents.days61to90),
    days90plus: fromCents(cents.days90plus),
    total: fromCents(BUCKET_KEYS.reduce((t, k) => t + cents[k], 0)),
  };
}

function outstandingRows(
  asOf: string,
  branchId?: UUID,
): { totals: AgingBuckets; rows: OutstandingRow[] } {
  const totals = emptyBuckets();
  const byMember = new Map<
    UUID,
    { member: MemberRef; count: number; oldest: string; cents: BucketCents }
  >();
  for (const invoice of mine(state.invoices)) {
    if (branchId && invoice.branchId !== branchId) continue;
    const balance = balanceCents(invoice);
    if (balance <= 0) continue;
    const bucket = agingBucket(invoice.dueDate, asOf);
    totals[bucket] += balance;
    const row = byMember.get(invoice.member.id) ?? {
      member: invoice.member,
      count: 0,
      oldest: invoice.dueDate,
      cents: emptyBuckets(),
    };
    row.count += 1;
    row.cents[bucket] += balance;
    if (invoice.dueDate < row.oldest) row.oldest = invoice.dueDate;
    byMember.set(invoice.member.id, row);
  }
  const rows = [...byMember.values()]
    .map((r) => ({
      member: r.member,
      openInvoiceCount: r.count,
      oldestDueDate: r.oldest,
      buckets: toBuckets(r.cents),
    }))
    .sort(
      (a, b) =>
        b.buckets.total - a.buckets.total || a.member.fullName.localeCompare(b.member.fullName),
    );
  return { totals: toBuckets(totals), rows };
}

function revenuePeriods(from: string, to: string, groupBy: RevenueGroupBy): string[] {
  const periods: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const period = groupBy === 'MONTH' ? monthOf(d) : d;
    if (periods[periods.length - 1] !== period) periods.push(period);
  }
  return periods;
}

function csvCell(value: string | number): string {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

export const handlers: HttpHandler[] = [
  // --- Invoices ----------------------------------------------------------
  http.get(apiUrl('/invoices'), ({ request }) => {
    const branch = branchFilter(request);
    if (!branch.ok) return branch.response;
    const q = query(request);
    const today = todayBusinessDate();
    const status = q.get('status');
    const source = q.get('source');
    const from = q.get('from');
    const to = q.get('to');
    const rows = mine(state.invoices)
      .filter(
        (i) =>
          (!branch.branchId || i.branchId === branch.branchId) &&
          (!q.get('memberId') || i.member.id === q.get('memberId')) &&
          (!isOneOf(INVOICE_SOURCES, source) || i.source === source) &&
          (!from || i.issueDate >= from) &&
          (!to || i.issueDate <= to) &&
          matches(q.get('search'), i.number, i.member.fullName, i.member.memberNumber),
      )
      .sort(byNewestIssue)
      .map((i) => toSummary(i, today))
      .filter((i) => !isOneOf(INVOICE_STATUSES, status) || i.status === status);
    return HttpResponse.json(paginate(rows, request));
  }),

  http.get(apiUrl('/invoices/:id'), ({ params }) => {
    const invoice = findInvoice(params.id);
    return invoice
      ? HttpResponse.json(toInvoice(invoice))
      : notFound('INVOICE_NOT_FOUND', 'Invoice not found');
  }),

  http.get(apiUrl('/invoices/:id/pdf'), ({ params }) => {
    const invoice = findInvoice(params.id);
    return invoice ? invoicePdf(invoice) : notFound('INVOICE_NOT_FOUND', 'Invoice not found');
  }),

  http.post(apiUrl('/invoices'), async ({ request }) => {
    const body = await readBody(request);
    const errors = validateServiceInvoice(body);
    if (errors.length) return validationError(errors);
    const branch = branchFromRequest(request);
    if (!branch) return branchRequired();
    const member = findMember(body.memberId);
    if (!member) return notFound('MEMBER_NOT_FOUND', 'Member not found');

    const invoice = createInvoice({
      tenantId: currentTenantId(),
      member,
      branchId: branch.id,
      source: 'SERVICE',
      issueDate: body.issueDate as string,
      dueDate: body.dueDate as string,
      notes: typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim() : null,
      lines: (body.lines as ValidLine[]).map((l) => ({
        description: l.description.trim(),
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discountType: l.discountType,
        discountValue: l.discountValue,
        taxRate: l.taxRate,
      })),
    });
    invoice.createdAt = new Date().toISOString();
    return HttpResponse.json(toInvoice(invoice), { status: 201 });
  }),

  // --- Member invoices and balance -----------------------------------------
  http.get(apiUrl('/members/:memberId/invoices'), ({ params, request }) => {
    const member = findMember(params.memberId);
    if (!member) return notFound('MEMBER_NOT_FOUND', 'Member not found');
    const open = query(request).get('open') === 'true';
    const rows = mine(state.invoices)
      .filter((i) => i.member.id === member.id && (!open || balanceCents(i) > 0))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.number.localeCompare(b.number))
      .map((i) => toSummary(i));
    return HttpResponse.json(paginate(rows, request));
  }),

  http.get(apiUrl('/members/:memberId/balance'), ({ params }) => {
    const member = findMember(params.memberId);
    if (!member) return notFound('MEMBER_NOT_FOUND', 'Member not found');
    const open = mine(state.invoices)
      .filter((i) => i.member.id === member.id)
      .map((i) => toSummary(i))
      .filter((i) => i.balanceDue > 0);
    const sum = (rows: InvoiceSummary[]) =>
      fromCents(rows.reduce((t, i) => t + toCents(i.balanceDue), 0));
    const balance: MemberBalance = {
      memberId: member.id,
      outstanding: sum(open),
      overdueAmount: sum(open.filter((i) => i.overdue)),
      openInvoiceCount: open.length,
      oldestDueDate: open.map((i) => i.dueDate).sort()[0] ?? null,
    };
    return HttpResponse.json(balance);
  }),

  // --- Payments ------------------------------------------------------------
  http.get(apiUrl('/payments'), ({ request }) => {
    const branch = branchFilter(request);
    if (!branch.ok) return branch.response;
    const q = query(request);
    const method = q.get('method');
    const from = q.get('from');
    const to = q.get('to');
    const rows = mine(state.payments)
      .filter((p) => {
        const date = businessDateOf(p.paidAt);
        return (
          (!branch.branchId || p.branchId === branch.branchId) &&
          (!q.get('memberId') || p.member.id === q.get('memberId')) &&
          (!isOneOf(PAYMENT_METHODS, method) || p.method === method) &&
          (!from || date >= from) &&
          (!to || date <= to) &&
          matches(q.get('search'), p.number, p.member.fullName, p.member.memberNumber, p.reference)
        );
      })
      .sort(byNewestPayment)
      .map(toPayment);
    return HttpResponse.json(paginate(rows, request));
  }),

  http.get(apiUrl('/payments/:id'), ({ params }) => {
    const payment = findPayment(params.id);
    return payment
      ? HttpResponse.json(toPayment(payment))
      : notFound('PAYMENT_NOT_FOUND', 'Payment not found');
  }),

  http.get(apiUrl('/payments/:id/receipt.pdf'), ({ params }) => {
    const p = findPayment(params.id);
    if (!p) return notFound('PAYMENT_NOT_FOUND', 'Payment not found');
    return pdfResponse(p.number, [
      `Receipt ${p.number}`,
      `${p.member.fullName} (${p.member.memberNumber}) - ${p.branchName}`,
      `Paid ${p.paidAt} by ${p.method}${p.reference ? ` (${p.reference})` : ''}`,
      '',
      ...p.allocations.map((a) => `${a.invoiceNumber}: ${formatLKR(a.amount)}`),
      '',
      `Amount ${formatLKR(p.amount)}`,
    ]);
  }),

  http.post(apiUrl('/payments'), async ({ request }) => {
    const key = request.headers.get('Idempotency-Key')?.trim();
    if (!key)
      return problem({
        status: 400,
        code: 'IDEMPOTENCY_KEY_REQUIRED',
        message: 'The Idempotency-Key header is required',
      });
    const body = await readBody(request);
    const storeKey = `${currentTenantId()}:${key}`;
    const print = fingerprint(body);

    const stored = state.idempotency.get(storeKey);
    if (stored) {
      if (stored.fingerprint !== print)
        return problem({
          status: 409,
          code: 'IDEMPOTENCY_KEY_CONFLICT',
          message: 'This Idempotency-Key was already used for a different payment',
        });
      return HttpResponse.json(toPayment(stored.payment), {
        status: 201,
        headers: { 'Idempotent-Replayed': 'true' },
      });
    }

    const { errors, value } = parsePayment(body);
    if (!value) return validationError(errors);
    const response = recordPayment(request, value);
    // Only a successful payment uses up the key, so a retry after an error goes through.
    if (response.status === 201) {
      const payment = state.payments[state.payments.length - 1];
      if (payment) state.idempotency.set(storeKey, { fingerprint: print, payment });
    }
    return response;
  }),

  // --- Member self-service -------------------------------------------------
  http.get(apiUrl('/me/invoices'), ({ request }) => {
    const rows = mine(state.invoices)
      .filter((i) => i.member.id === ME_MEMBER_ID)
      .sort(byNewestIssue)
      .map((i) => toSummary(i));
    return HttpResponse.json(paginate(rows, request));
  }),

  http.get(apiUrl('/me/invoices/:id'), ({ params }) => {
    const invoice = findInvoice(params.id);
    return invoice?.member.id === ME_MEMBER_ID
      ? HttpResponse.json(toInvoice(invoice))
      : notFound('INVOICE_NOT_FOUND', 'Invoice not found');
  }),

  http.get(apiUrl('/me/invoices/:id/pdf'), ({ params }) => {
    const invoice = findInvoice(params.id);
    return invoice?.member.id === ME_MEMBER_ID
      ? invoicePdf(invoice)
      : notFound('INVOICE_NOT_FOUND', 'Invoice not found');
  }),

  // --- Reports -------------------------------------------------------------
  http.get(apiUrl('/billing/reports/daily-collection'), ({ request }) => {
    const branch = branchFilter(request);
    if (!branch.ok) return branch.response;
    const date = query(request).get('date') ?? todayBusinessDate();
    if (!isBusinessDate(date))
      return validationError([{ field: 'date', message: 'Enter a valid date' }]);
    const payments = paymentsIn(date, date, branch.branchId)
      .sort((a, b) => a.paidAt.localeCompare(b.paidAt))
      .map(toPayment);
    const report: DailyCollectionReport = {
      date,
      branchId: branch.branchId ?? null,
      branchName: branch.branchId ? branchName(branch.branchId) : null,
      byMethod: methodTotals(payments),
      paymentCount: payments.length,
      grandTotal: fromCents(payments.reduce((t, p) => t + toCents(p.amount), 0)),
      payments,
    };
    return HttpResponse.json(report);
  }),

  http.get(apiUrl('/billing/reports/revenue'), ({ request }) => {
    const branch = branchFilter(request);
    if (!branch.ok) return branch.response;
    const { errors, from, to } = rangeParams(request);
    if (errors.length) return validationError(errors);
    const groupBy: RevenueGroupBy = query(request).get('groupBy') === 'MONTH' ? 'MONTH' : 'DAY';
    const key = (date: string) => (groupBy === 'MONTH' ? monthOf(date) : date);
    const invoiced = new Map<string, Cents>();
    const collected = new Map<string, Cents>();
    for (const i of mine(state.invoices)) {
      if (
        i.issueDate < from ||
        i.issueDate > to ||
        (branch.branchId && i.branchId !== branch.branchId)
      )
        continue;
      invoiced.set(key(i.issueDate), (invoiced.get(key(i.issueDate)) ?? 0) + toCents(i.total));
    }
    for (const p of paymentsIn(from, to, branch.branchId)) {
      const k = key(businessDateOf(p.paidAt));
      collected.set(k, (collected.get(k) ?? 0) + toCents(p.amount));
    }
    const points = revenuePeriods(from, to, groupBy).map((period) => ({
      period,
      invoiced: fromCents(invoiced.get(period) ?? 0),
      collected: fromCents(collected.get(period) ?? 0),
    }));
    const total = (m: Map<string, Cents>) => fromCents([...m.values()].reduce((t, c) => t + c, 0));
    const report: RevenueReport = {
      from,
      to,
      groupBy,
      points,
      totals: { invoiced: total(invoiced), collected: total(collected) },
    };
    return HttpResponse.json(report);
  }),

  http.get(apiUrl('/billing/reports/outstanding'), ({ request }) => {
    const branch = branchFilter(request);
    if (!branch.ok) return branch.response;
    const asOf = query(request).get('asOf') ?? todayBusinessDate();
    if (!isBusinessDate(asOf))
      return validationError([{ field: 'asOf', message: 'Enter a valid date' }]);
    const { totals, rows } = outstandingRows(asOf, branch.branchId);
    const report: OutstandingReport = { asOf, buckets: totals, rows: paginate(rows, request) };
    return HttpResponse.json(report);
  }),

  http.get(apiUrl('/billing/reports/outstanding.csv'), ({ request }) => {
    const branch = branchFilter(request);
    if (!branch.ok) return branch.response;
    const asOf = query(request).get('asOf') ?? todayBusinessDate();
    if (!isBusinessDate(asOf))
      return validationError([{ field: 'asOf', message: 'Enter a valid date' }]);
    const header =
      'member_number,member_name,open_invoices,oldest_due_date,not_yet_due,days_0_30,days_31_60,days_61_90,days_90_plus,total';
    const lines = outstandingRows(asOf, branch.branchId).rows.map((r) =>
      [
        r.member.memberNumber,
        r.member.fullName,
        r.openInvoiceCount,
        r.oldestDueDate,
        ...[...BUCKET_KEYS, 'total' as const].map((k) => r.buckets[k].toFixed(2)),
      ]
        .map(csvCell)
        .join(','),
    );
    return new HttpResponse([header, ...lines].join('\n') + '\n', {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="outstanding-${asOf}.csv"`,
      },
    });
  }),

  http.get(apiUrl('/billing/reports/payment-methods'), ({ request }) => {
    const branch = branchFilter(request);
    if (!branch.ok) return branch.response;
    const { errors, from, to } = rangeParams(request);
    if (errors.length) return validationError(errors);
    const totals = methodTotals(paymentsIn(from, to, branch.branchId));
    const totalCents = totals.reduce((t, m) => t + toCents(m.amount), 0);
    const report: PaymentMethodReport = {
      from,
      to,
      methods: totals.map((m) => ({
        ...m,
        share:
          totalCents === 0 ? 0 : Math.round((toCents(m.amount) / totalCents) * 10_000) / 10_000,
      })),
      total: fromCents(totalCents),
    };
    return HttpResponse.json(report);
  }),
];
