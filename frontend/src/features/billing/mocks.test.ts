import { apiClient } from '@/lib/api/client';
import { isApiError, type ApiError } from '@/lib/api/errors';
import type { PageResponse } from '@/lib/api/types';
import { tokenStore } from '@/lib/auth';
import { createMockUser } from '@/lib/auth/mockAuth';
import { branchStore } from '@/lib/branch/branchStore';
import {
  ATLAS_COLOMBO_BRANCH_ID,
  PULSE_KANDY_BRANCH_ID,
  PULSE_TENANT_ID,
  setMockTenant,
} from '@/mocks/db';

import { addDays, todayBusinessDate } from './lib/dates';
import { computeTotals, sumMoney } from './lib/money';
import { ME_MEMBER_ID, MOCK_MEMBERS, MOCK_MEMBER_REFS, agingBucket } from './mocks';
import type {
  DailyCollectionReport,
  Invoice,
  InvoiceSummary,
  MemberBalance,
  OutstandingReport,
  Payment,
  PaymentMethodReport,
  RecordPaymentRequest,
  RevenueReport,
} from './types';

async function get<T>(url: string, params?: Record<string, unknown>) {
  const { data } = await apiClient.get<T>(url, { params });
  return data;
}

async function apiErrorOf(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    if (isApiError(error)) return error;
    throw error;
  }
  throw new Error('expected the request to fail');
}

const allInvoices = () => get<PageResponse<InvoiceSummary>>('/invoices', { size: 100 });
const invoice = (id: string) => get<Invoice>(`/invoices/${id}`);

async function openInvoicesOf(memberId: string) {
  return (await get<PageResponse<InvoiceSummary>>(`/members/${memberId}/invoices`, { open: true }))
    .content;
}

function postPayment(body: RecordPaymentRequest, key: string | null = 'key-1') {
  return apiClient.post<Payment>('/payments', body, {
    headers: key ? { 'Idempotency-Key': key } : {},
  });
}

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('billing mocks: invoices', () => {
  it('seeds every status and source', async () => {
    const { content } = await allInvoices();
    expect(new Set(content.map((i) => i.status))).toEqual(
      new Set(['ISSUED', 'PARTIALLY_PAID', 'PAID']),
    );
    expect(new Set(content.map((i) => i.source))).toEqual(
      new Set(['MEMBERSHIP', 'PT', 'CLASS', 'SERVICE']),
    );
    expect(content.every((i) => /^INV-\d{4}-\d{6}$/.test(i.number))).toBe(true);
  });

  it('keeps every seeded invoice consistent with lib/money', async () => {
    const { content } = await allInvoices();
    for (const summary of content) {
      const detail = await invoice(summary.id);
      const totals = computeTotals(detail.items);
      expect(detail).toMatchObject({
        subtotal: totals.subtotal,
        discountTotal: totals.discountTotal,
        taxTotal: totals.taxTotal,
        total: totals.total,
      });
      detail.items.forEach((item, i) => expect(item).toMatchObject(totals.lines[i] ?? {}));
      expect(detail.amountPaid).toBe(sumMoney(detail.payments.map((p) => p.amount)));
      expect(detail.balanceDue).toBe(sumMoney([detail.total, -detail.amountPaid]));
    }
  });

  it('filters by status, source, member and search', async () => {
    const byStatus = await get<PageResponse<InvoiceSummary>>('/invoices', { status: 'PAID' });
    expect(byStatus.content.length).toBeGreaterThan(0);
    expect(byStatus.content.every((i) => i.status === 'PAID')).toBe(true);

    const bySource = await get<PageResponse<InvoiceSummary>>('/invoices', { source: 'PT' });
    expect(bySource.content.every((i) => i.source === 'PT')).toBe(true);

    const byMember = await get<PageResponse<InvoiceSummary>>('/invoices', {
      memberId: MOCK_MEMBERS.sanduni,
    });
    expect(byMember.content.map((i) => i.member.fullName)).toEqual([
      'Sanduni Ekanayake',
      'Sanduni Ekanayake',
    ]);

    const bySearch = await get<PageResponse<InvoiceSummary>>('/invoices', { search: 'mem-000034' });
    expect(bySearch.content.every((i) => i.member.memberNumber === 'MEM-000034')).toBe(true);
  });

  it('404s for a branch of another tenant', async () => {
    const error = await apiErrorOf(get('/invoices', { branchId: PULSE_KANDY_BRANCH_ID }));
    expect(error).toMatchObject({ status: 404, code: 'BRANCH_NOT_FOUND' });
  });

  it("gives tenant B a 404 for tenant A's invoice, payment and member", async () => {
    const [atlasInvoice] = (await allInvoices()).content;
    const [atlasPayment] = (await get<PageResponse<Payment>>('/payments')).content;
    setMockTenant(PULSE_TENANT_ID);

    expect(await apiErrorOf(invoice(atlasInvoice!.id))).toMatchObject({
      status: 404,
      code: 'INVOICE_NOT_FOUND',
    });
    expect(await apiErrorOf(get(`/payments/${atlasPayment!.id}`))).toMatchObject({
      status: 404,
      code: 'PAYMENT_NOT_FOUND',
    });
    expect(await apiErrorOf(get(`/members/${MOCK_MEMBERS.piumi}/balance`))).toMatchObject({
      status: 404,
      code: 'MEMBER_NOT_FOUND',
    });
    expect((await allInvoices()).content.map((i) => i.member.fullName).sort()).toEqual([
      'Dilhani Bandara',
      'Sameera Gunawardena',
    ]);
  });

  it("bills the members feature's seeded members (GET /members comes from there)", async () => {
    tokenStore.set(`mock.${createMockUser('OWNER').id}`);
    type Row = { id: string; memberNumber: string; firstName: string; lastName: string };
    const membersOf = async () =>
      (await get<PageResponse<Row>>('/members', { branchId: 'ALL', size: 100 })).content.map(
        (m) => ({
          id: m.id,
          memberNumber: m.memberNumber,
          fullName: `${m.firstName} ${m.lastName}`,
        }),
      );

    expect(await membersOf()).toEqual(expect.arrayContaining(MOCK_MEMBER_REFS.atlas));

    setMockTenant(PULSE_TENANT_ID);
    branchStore.set(PULSE_KANDY_BRANCH_ID);
    expect(await membersOf()).toEqual(expect.arrayContaining(MOCK_MEMBER_REFS.pulse));
  });

  it('creates a service invoice whose totals match computeTotals', async () => {
    const lines = [
      {
        description: 'Locker rental',
        quantity: 1,
        unitPrice: 2500,
        discountType: 'PERCENT' as const,
        discountValue: 10,
        taxRate: 15,
      },
      {
        description: 'Towel',
        quantity: 3,
        unitPrice: 33.33,
        discountType: 'AMOUNT' as const,
        discountValue: 0.99,
        taxRate: 15,
      },
    ];
    const today = todayBusinessDate();
    const { status, data } = await apiClient.post<Invoice>('/invoices', {
      memberId: MOCK_MEMBERS.sanduni,
      issueDate: today,
      dueDate: addDays(today, 14),
      lines,
    });

    expect(status).toBe(201);
    expect(data).toMatchObject({
      source: 'SERVICE',
      status: 'ISSUED',
      branchName: 'Colombo',
      ...(({ lines: _lines, ...totals }) => totals)(computeTotals(lines)),
    });
    expect(data.items[0]).toMatchObject({ discountAmount: 250, lineTax: 337.5 });
  });

  it('validates a service invoice like the contract says', async () => {
    const error = await apiErrorOf(
      apiClient.post('/invoices', {
        memberId: MOCK_MEMBERS.sanduni,
        issueDate: '2026-10-19',
        dueDate: '2026-10-01',
        lines: [
          {
            description: '',
            quantity: 0,
            unitPrice: 100,
            discountType: 'AMOUNT',
            discountValue: 150,
            taxRate: 0,
          },
          {
            description: 'Gloves',
            quantity: 1,
            unitPrice: 100,
            discountType: 'PERCENT',
            discountValue: 101,
            taxRate: 0,
          },
        ],
      }),
    );
    expect(error.status).toBe(400);
    expect(error.fieldErrors.map((f) => f.field).sort()).toEqual(
      [
        'dueDate',
        'lines[0].description',
        'lines[0].quantity',
        'lines[0].discountValue',
        'lines[1].discountValue',
      ].sort(),
    );
  });

  it('needs a branch to create a service invoice', async () => {
    branchStore.set(null);
    const today = todayBusinessDate();
    const error = await apiErrorOf(
      apiClient.post('/invoices', {
        memberId: MOCK_MEMBERS.sanduni,
        issueDate: today,
        dueDate: today,
        lines: [
          {
            description: 'Towel',
            quantity: 1,
            unitPrice: 300,
            discountType: 'AMOUNT',
            discountValue: 0,
            taxRate: 0,
          },
        ],
      }),
    );
    expect(error).toMatchObject({ status: 400, code: 'BRANCH_REQUIRED' });
  });

  it("serves a member's own invoices under /me", async () => {
    const { content } = await get<PageResponse<InvoiceSummary>>('/me/invoices');
    expect(content.length).toBeGreaterThan(0);
    expect(content.every((i) => i.member.id === ME_MEMBER_ID)).toBe(true);

    const [other] = (
      await get<PageResponse<InvoiceSummary>>('/invoices', {
        memberId: MOCK_MEMBERS.piumi,
      })
    ).content;
    expect(await apiErrorOf(get(`/me/invoices/${other!.id}`))).toMatchObject({ status: 404 });
  });

  it('serves PDFs', async () => {
    const [first] = (await allInvoices()).content;
    const res = await apiClient.get<string>(`/invoices/${first!.id}/pdf`, { responseType: 'text' });
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.data.startsWith('%PDF-1.4')).toBe(true);
  });
});

describe('billing mocks: payments', () => {
  it('records a partial payment across invoices, oldest first', async () => {
    const [oldest, next] = await openInvoicesOf(MOCK_MEMBERS.nadeesha);
    expect(oldest!.dueDate <= next!.dueDate).toBe(true);
    const before = await get<MemberBalance>(`/members/${MOCK_MEMBERS.nadeesha}/balance`);
    const amount = sumMoney([oldest!.balanceDue, 1000]);

    const { status, data } = await postPayment({
      memberId: MOCK_MEMBERS.nadeesha,
      method: 'CARD',
      amount,
      reference: 'AUTH 1',
      allocations: [
        { invoiceId: oldest!.id, amount: oldest!.balanceDue },
        { invoiceId: next!.id, amount: 1000 },
      ],
    });

    expect(status).toBe(201);
    expect(data.number).toMatch(/^RCPT-\d{4}-\d{6}$/);
    expect((await invoice(oldest!.id)).status).toBe('PAID');
    expect((await invoice(next!.id)).status).toBe('PARTIALLY_PAID');
    const after = await get<MemberBalance>(`/members/${MOCK_MEMBERS.nadeesha}/balance`);
    expect(after.outstanding).toBe(sumMoney([before.outstanding, -amount]));
  });

  it('replays the same Idempotency-Key without applying the payment twice', async () => {
    const [open] = await openInvoicesOf(MOCK_MEMBERS.piumi);
    const body: RecordPaymentRequest = {
      memberId: MOCK_MEMBERS.piumi,
      method: 'CASH',
      amount: 1000,
      allocations: [{ invoiceId: open!.id, amount: 1000 }],
    };

    const first = await postPayment(body, 'retry-key');
    const second = await postPayment(body, 'retry-key');

    expect(second.status).toBe(201);
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(second.data).toEqual(first.data);
    expect((await invoice(open!.id)).balanceDue).toBe(sumMoney([open!.balanceDue, -1000]));
  });

  it('rejects the same key with a different body (409)', async () => {
    const [open] = await openInvoicesOf(MOCK_MEMBERS.piumi);
    const body: RecordPaymentRequest = {
      memberId: MOCK_MEMBERS.piumi,
      method: 'CASH',
      amount: 1000,
      allocations: [{ invoiceId: open!.id, amount: 1000 }],
    };
    await postPayment(body, 'k');
    const error = await apiErrorOf(
      postPayment(
        { ...body, amount: 500, allocations: [{ invoiceId: open!.id, amount: 500 }] },
        'k',
      ),
    );
    expect(error).toMatchObject({ status: 409, code: 'IDEMPOTENCY_KEY_CONFLICT' });
  });

  it('does not use up the key when the request fails', async () => {
    const [open] = await openInvoicesOf(MOCK_MEMBERS.piumi);
    const body: RecordPaymentRequest = {
      memberId: MOCK_MEMBERS.piumi,
      method: 'CARD',
      amount: 1000,
      allocations: [{ invoiceId: open!.id, amount: 1000 }],
    };
    expect((await apiErrorOf(postPayment(body, 'k'))).fieldErrors[0]?.field).toBe('reference');
    expect((await postPayment({ ...body, reference: 'AUTH 9' }, 'k')).status).toBe(201);
  });

  it.each([
    ['CARD', true],
    ['BANK_TRANSFER', true],
    ['ONLINE', true],
    ['CASH', false],
  ] as const)('requires a reference for %s: %s', async (method, required) => {
    const [open] = await openInvoicesOf(MOCK_MEMBERS.piumi);
    const request = postPayment(
      {
        memberId: MOCK_MEMBERS.piumi,
        method,
        amount: 10,
        allocations: [{ invoiceId: open!.id, amount: 10 }],
      },
      `ref-${method}`,
    );
    if (required) {
      expect((await apiErrorOf(request)).fieldErrors).toEqual([
        expect.objectContaining({ field: 'reference' }),
      ]);
    } else {
      expect((await request).status).toBe(201);
    }
  });

  it('enforces the payment rules', async () => {
    const [open] = await openInvoicesOf(MOCK_MEMBERS.piumi);
    const [sanduniOpen] = await openInvoicesOf(MOCK_MEMBERS.sanduni);
    const base = { memberId: MOCK_MEMBERS.piumi, method: 'CASH' as const };

    expect(
      await apiErrorOf(
        postPayment(
          { ...base, amount: 10, allocations: [{ invoiceId: open!.id, amount: 10 }] },
          null,
        ),
      ),
    ).toMatchObject({ status: 400, code: 'IDEMPOTENCY_KEY_REQUIRED' });

    const over = open!.balanceDue + 1;
    expect(
      await apiErrorOf(
        postPayment(
          { ...base, amount: over, allocations: [{ invoiceId: open!.id, amount: over }] },
          'a',
        ),
      ),
    ).toMatchObject({ status: 422, code: 'PAYMENT_EXCEEDS_BALANCE' });

    expect(
      await apiErrorOf(
        postPayment(
          { ...base, amount: 20, allocations: [{ invoiceId: open!.id, amount: 10 }] },
          'b',
        ),
      ),
    ).toMatchObject({ status: 422, code: 'ALLOCATION_MISMATCH' });

    expect(
      await apiErrorOf(
        postPayment(
          { ...base, amount: 10, allocations: [{ invoiceId: sanduniOpen!.id, amount: 10 }] },
          'c',
        ),
      ),
    ).toMatchObject({ status: 422, code: 'INVOICE_MEMBER_MISMATCH' });

    const [paid] = (
      await get<PageResponse<InvoiceSummary>>('/invoices', {
        status: 'PAID',
        memberId: MOCK_MEMBERS.dinesh,
      })
    ).content;
    expect(
      await apiErrorOf(
        postPayment(
          {
            ...base,
            memberId: MOCK_MEMBERS.dinesh,
            amount: 10,
            allocations: [{ invoiceId: paid!.id, amount: 10 }],
          },
          'd',
        ),
      ),
    ).toMatchObject({ status: 422, code: 'INVOICE_ALREADY_PAID' });
  });

  it('filters payments by method', async () => {
    const { content } = await get<PageResponse<Payment>>('/payments', { method: 'CARD' });
    expect(content.length).toBeGreaterThan(0);
    expect(content.every((p) => p.method === 'CARD')).toBe(true);
  });
});

describe('billing mocks: reports', () => {
  it('ages by days past due: 0-30, 31-60, 61-90, 90+, plus not yet due', () => {
    const asOf = '2026-10-19';
    expect(agingBucket('2026-10-20', asOf)).toBe('notYetDue');
    expect(agingBucket('2026-10-19', asOf)).toBe('days0to30');
    expect(agingBucket(addDays(asOf, -30), asOf)).toBe('days0to30');
    expect(agingBucket(addDays(asOf, -31), asOf)).toBe('days31to60');
    expect(agingBucket(addDays(asOf, -60), asOf)).toBe('days31to60');
    expect(agingBucket(addDays(asOf, -61), asOf)).toBe('days61to90');
    expect(agingBucket(addDays(asOf, -90), asOf)).toBe('days61to90');
    expect(agingBucket(addDays(asOf, -91), asOf)).toBe('days90plus');
  });

  it('adds up the outstanding report', async () => {
    const report = await get<OutstandingReport>('/billing/reports/outstanding');
    const { buckets, rows } = report;
    expect(
      sumMoney([
        buckets.notYetDue,
        buckets.days0to30,
        buckets.days31to60,
        buckets.days61to90,
        buckets.days90plus,
      ]),
    ).toBe(buckets.total);
    expect(sumMoney(rows.content.map((r) => r.buckets.total))).toBe(buckets.total);
    const open = (await allInvoices()).content.filter((i) => i.balanceDue > 0);
    expect(sumMoney(open.map((i) => i.balanceDue))).toBe(buckets.total);
    // The seed has an invoice in every bucket.
    expect(Object.values(buckets).every((v) => v > 0)).toBe(true);
  });

  it('exports the outstanding report as CSV', async () => {
    const { data } = await apiClient.get<string>('/billing/reports/outstanding.csv', {
      responseType: 'text',
    });
    const [header, ...rows] = data.trim().split('\n');
    expect(header).toBe(
      'member_number,member_name,open_invoices,oldest_due_date,not_yet_due,days_0_30,days_31_60,days_61_90,days_90_plus,total',
    );
    expect(rows.length).toBe(
      (await get<OutstandingReport>('/billing/reports/outstanding')).rows.totalElements,
    );
  });

  it("totals today's collection per method", async () => {
    const report = await get<DailyCollectionReport>('/billing/reports/daily-collection');
    expect(report.byMethod.map((m) => m.method)).toEqual([
      'CASH',
      'CARD',
      'BANK_TRANSFER',
      'ONLINE',
    ]);
    expect(report.byMethod.find((m) => m.method === 'CASH')).toEqual({
      method: 'CASH',
      count: 2,
      amount: 25000,
    });
    expect(report.grandTotal).toBe(sumMoney(report.payments.map((p) => p.amount)));
    expect(report.grandTotal).toBe(sumMoney(report.byMethod.map((m) => m.amount)));

    const colombo = await get<DailyCollectionReport>('/billing/reports/daily-collection', {
      branchId: ATLAS_COLOMBO_BRANCH_ID,
    });
    expect(colombo).toMatchObject({ branchName: 'Colombo', paymentCount: 1, grandTotal: 10000 });
  });

  it('reports revenue per day and per month with every period present', async () => {
    const to = todayBusinessDate();
    const from = addDays(to, -6);
    const daily = await get<RevenueReport>('/billing/reports/revenue', { from, to });
    expect(daily.points).toHaveLength(7);
    expect(daily.totals.collected).toBe(sumMoney(daily.points.map((p) => p.collected)));

    const monthly = await get<RevenueReport>('/billing/reports/revenue', {
      from: addDays(to, -200),
      to,
      groupBy: 'MONTH',
    });
    expect(monthly.points.every((p) => /^\d{4}-\d{2}$/.test(p.period))).toBe(true);
    expect(monthly.totals.invoiced).toBe(sumMoney(monthly.points.map((p) => p.invoiced)));

    const error = await apiErrorOf(get('/billing/reports/revenue', { from: to, to: from }));
    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
  });

  it('reports payment-method shares', async () => {
    const to = todayBusinessDate();
    const report = await get<PaymentMethodReport>('/billing/reports/payment-methods', {
      from: addDays(to, -200),
      to,
    });
    expect(report.total).toBe(sumMoney(report.methods.map((m) => m.amount)));
    expect(report.methods.reduce((t, m) => t + m.share, 0)).toBeCloseTo(1, 3);
  });
});
