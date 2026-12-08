import { FileText, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import { Button, EmptyState, FormField, Input } from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';
import { useBranch } from '@/lib/branch';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { formatDate } from '@/lib/utils/date';
import { formatLKR } from '@/lib/utils/format';

import { useInvoicesQuery } from '../api';
import { BillingTabs } from '../components/BillingTabs';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { InvoiceStatusBadge } from '../components/InvoiceStatusBadge';
import { MemberPicker } from '../components/MemberPicker';
import { NativeSelect } from '../components/NativeSelect';
import { INVOICE_SOURCE_LABEL, INVOICE_STATUS_LABEL } from '../labels';
import {
  clearFilters,
  hasActiveFilters,
  toInvoiceListParams,
  withFilters,
  withPage,
  type InvoiceFilterKey,
} from '../lib/invoiceFilters';
import { featureMeta } from '../meta';
import { BILLING_PATHS } from '../paths';
import { INVOICE_SOURCES, INVOICE_STATUSES, type InvoiceSummary } from '../types';

const COLUMNS: DataTableColumn<InvoiceSummary>[] = [
  {
    id: 'number',
    header: 'Invoice',
    cell: (i) => (
      <Link
        to={BILLING_PATHS.invoice(i.id)}
        // The row is clickable too; avoid navigating twice.
        onClick={(e) => e.stopPropagation()}
        className="font-medium text-brand-primary hover:underline"
      >
        {i.number}
      </Link>
    ),
  },
  {
    id: 'member',
    header: 'Member',
    cell: (i) => (
      <div className="min-w-[10rem]">
        <p className="text-carbon-900">{i.member.fullName}</p>
        <p className="text-xs text-muted">{i.member.memberNumber}</p>
      </div>
    ),
  },
  { id: 'source', header: 'Source', cell: (i) => INVOICE_SOURCE_LABEL[i.source] },
  { id: 'branch', header: 'Branch', cell: (i) => i.branchName },
  {
    id: 'issueDate',
    header: 'Issued',
    cell: (i) => formatDate(i.issueDate),
    className: 'whitespace-nowrap',
  },
  {
    id: 'dueDate',
    header: 'Due',
    cell: (i) => formatDate(i.dueDate),
    className: 'whitespace-nowrap',
  },
  { id: 'total', header: 'Total', align: 'right', cell: (i) => formatLKR(i.total) },
  { id: 'balance', header: 'Balance', align: 'right', cell: (i) => formatLKR(i.balanceDue) },
  {
    id: 'status',
    header: 'Status',
    cell: (i) => <InvoiceStatusBadge status={i.status} overdue={i.overdue} />,
  },
];

export default function InvoicesPage() {
  const navigate = useNavigate();
  const { branches } = useBranch();
  const [searchParams, setSearchParams] = useSearchParams();
  const params = toInvoiceListParams(searchParams);
  const query = useInvoicesQuery(params);
  const filtered = hasActiveFilters(searchParams);

  const setFilters = (changes: Partial<Record<InvoiceFilterKey, string | null>>) =>
    setSearchParams((sp) => withFilters(sp, changes), { replace: true });

  // Search is typed locally and pushed to the URL once the user pauses.
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const debouncedSearch = useDebounce(search, 300);
  useEffect(() => {
    setSearchParams(
      (sp) =>
        (sp.get('search') ?? '') === debouncedSearch.trim()
          ? sp
          : withFilters(sp, { search: debouncedSearch.trim() }),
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
    setSearchParams((sp) => clearFilters(sp), { replace: true });
  }

  return (
    <>
      <PageHeader
        title="Invoices"
        eyebrow={`Module ${featureMeta.module} · ${featureMeta.name}`}
        description="Every invoice of the gym. Filter, open one to see its payments or record a new payment."
        actions={
          <Link
            to={BILLING_PATHS.invoiceNew}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-medium text-white hover:bg-brand-primary-hover"
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            New service invoice
          </Link>
        }
      />
      <BillingTabs />

      <section
        aria-label="Filters"
        className="mb-4 grid gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <FormField label="Search" className="lg:col-span-2">
          <Input
            type="search"
            placeholder="Invoice number or member"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </FormField>
        <FormField label="Status">
          <NativeSelect
            value={params.status ?? ''}
            onChange={(e) => setFilters({ status: e.target.value })}
          >
            <option value="">All statuses</option>
            {INVOICE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {INVOICE_STATUS_LABEL[s]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label="Source">
          <NativeSelect
            value={params.source ?? ''}
            onChange={(e) => setFilters({ source: e.target.value })}
          >
            <option value="">All sources</option>
            {INVOICE_SOURCES.map((s) => (
              <option key={s} value={s}>
                {INVOICE_SOURCE_LABEL[s]}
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
        <FormField label="Issued from">
          <Input
            type="date"
            value={params.from ?? ''}
            max={params.to}
            onChange={(e) => setFilters({ from: e.target.value })}
          />
        </FormField>
        <FormField label="Issued to">
          <Input
            type="date"
            value={params.to ?? ''}
            min={params.from}
            onChange={(e) => setFilters({ to: e.target.value })}
          />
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
        <div className="flex items-end">
          <Button variant="tertiary" onClick={onClear} disabled={!filtered}>
            Clear filters
          </Button>
        </div>
      </section>

      <DataTable
        caption="Invoices"
        columns={COLUMNS}
        rows={query.data?.content}
        getRowId={(i) => i.id}
        onRowClick={(i) => navigate(BILLING_PATHS.invoice(i.id))}
        isLoading={query.isPending}
        isError={query.isError}
        errorMessage={`Could not load invoices. ${query.error ? getErrorMessage(query.error) : ''}`}
        onRetry={() => void query.refetch()}
        empty={
          filtered ? (
            <EmptyState
              icon={FileText}
              title="No invoices match these filters"
              description="Try a different search or clear the filters."
              action={
                <Button variant="secondary" onClick={onClear}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={FileText}
              title="No invoices yet"
              description="Invoices appear here when memberships, PT, classes or services are billed."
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
