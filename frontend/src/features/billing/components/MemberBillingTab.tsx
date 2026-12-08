import { FileText, Plus, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Button, EmptyState } from '@/components/ui';
import type { MemberProfileTabProps } from '@/features/members';
import { getErrorMessage } from '@/lib/api/errors';
import { formatDate } from '@/lib/utils/date';
import { formatLKR, formatNumber } from '@/lib/utils/format';

import { useMemberBalanceQuery, useMemberInvoicesQuery } from '../api';
import { INVOICE_SOURCE_LABEL } from '../labels';
import { BILLING_PATHS } from '../paths';
import type { InvoiceSummary } from '../types';

// TODO(billing): swap after F8 merges (shared DataTable from components/ui).
import { DataTable, type DataTableColumn } from './DataTable';
import { InvoiceStatusBadge } from './InvoiceStatusBadge';
import { RecordPaymentDialog } from './RecordPaymentDialog';
import { ReportError, StatList } from './reports/ReportStates';

const COLUMNS: DataTableColumn<InvoiceSummary>[] = [
  {
    id: 'number',
    header: 'Invoice',
    cell: (i) => (
      <Link
        to={BILLING_PATHS.invoice(i.id)}
        className="font-medium text-brand-primary hover:underline"
      >
        {i.number}
      </Link>
    ),
  },
  { id: 'source', header: 'Source', cell: (i) => INVOICE_SOURCE_LABEL[i.source] },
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

/**
 * Member profile tab (registered in billing's index.ts): the member's balance,
 * invoices, Record payment and a New invoice link pre-filled with the member.
 */
export default function MemberBillingTab({ memberId }: MemberProfileTabProps) {
  const [page, setPage] = useState(0);
  const [paying, setPaying] = useState(false);
  const balance = useMemberBalanceQuery(memberId);
  const invoices = useMemberInvoicesQuery(memberId, page);
  const outstanding = balance.data?.outstanding ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Link
          to={`${BILLING_PATHS.invoiceNew}?memberId=${encodeURIComponent(memberId)}`}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-carbon-900 hover:bg-carbon-50"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          New invoice
        </Link>
        <Button
          leftIcon={<Wallet aria-hidden="true" className="h-4 w-4" />}
          disabled={outstanding <= 0}
          title={outstanding <= 0 ? 'Nothing to pay' : undefined}
          onClick={() => setPaying(true)}
        >
          Record payment
        </Button>
      </div>

      {balance.isPending ? (
        <div role="status" aria-label="Loading balance" className="h-20" />
      ) : balance.isError ? (
        <ReportError what="balance" error={balance.error} onRetry={() => void balance.refetch()} />
      ) : (
        <StatList
          label="Balance"
          stats={[
            { label: 'Outstanding', value: formatLKR(balance.data.outstanding) },
            { label: 'Overdue', value: formatLKR(balance.data.overdueAmount) },
            { label: 'Open invoices', value: formatNumber(balance.data.openInvoiceCount) },
            {
              label: 'Oldest due',
              value: balance.data.oldestDueDate ? formatDate(balance.data.oldestDueDate) : '—',
            },
          ]}
        />
      )}

      <DataTable
        caption="Member invoices"
        columns={COLUMNS}
        rows={invoices.data?.content}
        getRowId={(i) => i.id}
        isLoading={invoices.isPending}
        isError={invoices.isError}
        errorMessage={`Could not load invoices. ${invoices.error ? getErrorMessage(invoices.error) : ''}`}
        onRetry={() => void invoices.refetch()}
        empty={
          <EmptyState
            icon={FileText}
            title="No invoices yet"
            description="Invoices for memberships, PT, classes and services will show up here."
          />
        }
        pagination={
          invoices.data && {
            page: invoices.data.page,
            size: invoices.data.size,
            totalElements: invoices.data.totalElements,
            totalPages: invoices.data.totalPages,
            onPageChange: setPage,
          }
        }
      />

      <RecordPaymentDialog
        open={paying}
        onClose={() => setPaying(false)}
        memberId={memberId}
        // The payment mutation invalidates billing queries, so balance and list refetch.
        onSuccess={() => setPaying(false)}
      />
    </div>
  );
}
