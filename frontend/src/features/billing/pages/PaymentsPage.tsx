import { ReceiptText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import { Button, EmptyState, FormField, Input } from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';
import { useBranch } from '@/lib/branch';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { formatDateTime } from '@/lib/utils/date';
import { formatLKR } from '@/lib/utils/format';

import { usePaymentsQuery } from '../api';
import { BillingTabs } from '../components/BillingTabs';
// TODO(billing): swap after F8 merges (shared DataTable/Select from components/ui).
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { MemberPicker } from '../components/MemberPicker';
import { NativeSelect } from '../components/NativeSelect';
import { PAYMENT_METHOD_LABEL } from '../components/recordPaymentSchema';
import { withPage } from '../lib/listFilters';
import {
  clearPaymentFilters,
  hasActivePaymentFilters,
  toPaymentListParams,
  withPaymentFilters,
  type PaymentFilterKey,
} from '../lib/paymentFilters';
import { featureMeta } from '../meta';
import { BILLING_PATHS } from '../paths';
import { PAYMENT_METHODS, type Payment } from '../types';

const COLUMNS: DataTableColumn<Payment>[] = [
  {
    id: 'number',
    header: 'Receipt',
    cell: (p) => (
      <Link
        to={BILLING_PATHS.payment(p.id)}
        // The row is clickable too; avoid navigating twice.
        onClick={(e) => e.stopPropagation()}
        className="font-medium text-brand-primary hover:underline"
      >
        {p.number}
      </Link>
    ),
  },
  {
    id: 'member',
    header: 'Member',
    cell: (p) => (
      <div className="min-w-[10rem]">
        <p className="text-carbon-900">{p.member.fullName}</p>
        <p className="text-xs text-muted">{p.member.memberNumber}</p>
      </div>
    ),
  },
  { id: 'method', header: 'Method', cell: (p) => PAYMENT_METHOD_LABEL[p.method] },
  { id: 'reference', header: 'Reference', cell: (p) => p.reference ?? '—' },
  { id: 'branch', header: 'Branch', cell: (p) => p.branchName },
  {
    id: 'paidAt',
    header: 'Paid at',
    cell: (p) => formatDateTime(p.paidAt),
    className: 'whitespace-nowrap',
  },
  { id: 'amount', header: 'Amount', align: 'right', cell: (p) => formatLKR(p.amount) },
];

export default function PaymentsPage() {
  const navigate = useNavigate();
  const { branches } = useBranch();
  const [searchParams, setSearchParams] = useSearchParams();
  const params = toPaymentListParams(searchParams);
  const query = usePaymentsQuery(params);
  const filtered = hasActivePaymentFilters(searchParams);

  const setFilters = (changes: Partial<Record<PaymentFilterKey, string | null>>) =>
    setSearchParams((sp) => withPaymentFilters(sp, changes), { replace: true });

  // Search is typed locally and pushed to the URL once the user pauses.
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const debouncedSearch = useDebounce(search, 300);
  useEffect(() => {
    setSearchParams(
      (sp) =>
        (sp.get('search') ?? '') === debouncedSearch.trim()
          ? sp
          : withPaymentFilters(sp, { search: debouncedSearch.trim() }),
      { replace: true },
    );
  }, [debouncedSearch, setSearchParams]);

  const memberId = searchParams.get('memberId');
  const member = memberId
    ? {
        id: memberId,
        fullName: searchParams.get('memberName') ?? 'Selected member',
        memberNumber: '',
      }
    : null;

  function onClear() {
    setSearch('');
    setSearchParams((sp) => clearPaymentFilters(sp), { replace: true });
  }

  return (
    <>
      <PageHeader
        title="Payments"
        eyebrow={`Module ${featureMeta.module} · ${featureMeta.name}`}
        description="Every payment received. Open one to see its receipt and the invoices it paid."
      />
      <BillingTabs />

      <section
        aria-label="Filters"
        className="mb-4 grid gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <FormField label="Search" className="lg:col-span-2">
          <Input
            type="search"
            placeholder="Receipt number, member or reference"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </FormField>
        <FormField label="Method">
          <NativeSelect
            value={params.method ?? ''}
            onChange={(e) => setFilters({ method: e.target.value })}
          >
            <option value="">All methods</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABEL[m]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label="Branch">
          <NativeSelect
            value={params.branchId ?? ''}
            onChange={(e) => setFilters({ branchId: e.target.value })}
          >
            <option value="">All branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label="Member" className="lg:col-span-2">
          <MemberPicker
            value={member}
            onChange={(m) =>
              setFilters({
                memberId: m?.id ?? null,
                memberName: m ? `${m.fullName} · ${m.memberNumber}` : null,
              })
            }
          />
        </FormField>
        <FormField label="Paid from">
          <Input
            type="date"
            value={params.from ?? ''}
            max={params.to}
            onChange={(e) => setFilters({ from: e.target.value })}
          />
        </FormField>
        <FormField label="Paid to">
          <Input
            type="date"
            value={params.to ?? ''}
            min={params.from}
            onChange={(e) => setFilters({ to: e.target.value })}
          />
        </FormField>
        <div className="flex items-end lg:col-start-4">
          <Button variant="tertiary" onClick={onClear} disabled={!filtered}>
            Clear filters
          </Button>
        </div>
      </section>

      <DataTable
        caption="Payments"
        columns={COLUMNS}
        rows={query.data?.content}
        getRowId={(p) => p.id}
        onRowClick={(p) => navigate(BILLING_PATHS.payment(p.id))}
        isLoading={query.isPending}
        isError={query.isError}
        errorMessage={`Could not load payments. ${query.error ? getErrorMessage(query.error) : ''}`}
        onRetry={() => void query.refetch()}
        empty={
          filtered ? (
            <EmptyState
              icon={ReceiptText}
              title="No payments match these filters"
              description="Try a different search or clear the filters."
              action={
                <Button variant="secondary" onClick={onClear}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={ReceiptText}
              title="No payments yet"
              description="Payments appear here once they are recorded against invoices."
            />
          )
        }
        pagination={
          query.data && {
            page: query.data.page,
            size: query.data.size,
            totalElements: query.data.totalElements,
            totalPages: query.data.totalPages,
            onPageChange: (page) => setSearchParams((sp) => withPage(sp, page)),
          }
        }
      />
    </>
  );
}
