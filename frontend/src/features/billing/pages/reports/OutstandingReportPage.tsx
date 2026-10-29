import { Download, PartyPopper } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  FormField,
  Input,
  toast,
} from '@/components/ui';
import { memberProfilePath } from '@/features/members';
import { getErrorMessage } from '@/lib/api/errors';
import { formatDate } from '@/lib/utils/date';
import { formatLKR, formatNumber } from '@/lib/utils/format';

import { downloadOutstandingCsv, useOutstandingReportQuery } from '../../api';
// TODO(billing): swap after F8 merges (shared DataTable from components/ui).
import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { BranchSelect } from '../../components/reports/BranchSelect';
import { ReportBarChart } from '../../components/reports/ReportBarChart';
import { ReportFilters, ReportHeader } from '../../components/reports/ReportHeader';
import { ReportError, ReportSkeleton, StatList } from '../../components/reports/ReportStates';
import { AGING_BUCKET_LABEL, AGING_BUCKETS } from '../../labels';
import { todayBusinessDate } from '../../lib/dates';
import { readPage, withFilters, withPage } from '../../lib/listFilters';
import {
  OUTSTANDING_PAGE_SIZE,
  readBranchId,
  readDate,
  type ReportFilterKey,
} from '../../lib/reportParams';
import type { OutstandingRow } from '../../types';

const COLUMNS: DataTableColumn<OutstandingRow>[] = [
  {
    id: 'member',
    header: 'Member',
    cell: (r) => (
      <div className="min-w-[10rem]">
        <Link
          to={memberProfilePath(r.member.id)}
          className="font-medium text-brand-primary hover:underline"
        >
          {r.member.fullName}
        </Link>
        <p className="text-xs text-muted">{r.member.memberNumber}</p>
      </div>
    ),
  },
  {
    id: 'open',
    header: 'Open invoices',
    align: 'right',
    cell: (r) => formatNumber(r.openInvoiceCount),
  },
  {
    id: 'oldest',
    header: 'Oldest due',
    cell: (r) => formatDate(r.oldestDueDate),
    className: 'whitespace-nowrap',
  },
  {
    id: 'notYetDue',
    header: AGING_BUCKET_LABEL.notYetDue,
    align: 'right',
    cell: (r) => formatLKR(r.buckets.notYetDue),
  },
  ...AGING_BUCKETS.map((key): DataTableColumn<OutstandingRow> => ({
    id: key,
    header: AGING_BUCKET_LABEL[key],
    align: 'right',
    cell: (r) => formatLKR(r.buckets[key]),
  })),
  {
    id: 'total',
    header: 'Total',
    align: 'right',
    cell: (r) => <span className="font-medium">{formatLKR(r.buckets.total)}</span>,
  },
];

export default function OutstandingReportPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const asOf = readDate(searchParams, 'asOf', todayBusinessDate());
  const branchId = readBranchId(searchParams);
  const query = useOutstandingReportQuery({
    asOf,
    branchId,
    page: readPage(searchParams),
    size: OUTSTANDING_PAGE_SIZE,
  });
  const [exporting, setExporting] = useState(false);

  const setFilters = (changes: Partial<Record<ReportFilterKey, string | null>>) =>
    setSearchParams((sp) => withFilters(sp, changes), { replace: true });

  async function onExport() {
    setExporting(true);
    try {
      await downloadOutstandingCsv({ asOf, branchId });
    } catch (error) {
      toast.error(`Could not export the CSV. ${getErrorMessage(error)}`);
    } finally {
      setExporting(false);
    }
  }

  const report = query.data;

  return (
    <>
      <ReportHeader
        title="Outstanding balances"
        description="What members owe, aged by days past the due date."
        actions={
          <Button
            variant="secondary"
            leftIcon={<Download aria-hidden="true" className="h-4 w-4" />}
            loading={exporting}
            onClick={() => void onExport()}
          >
            Export CSV
          </Button>
        }
      />
      <ReportFilters>
        <FormField label="As of">
          <Input type="date" value={asOf} onChange={(e) => setFilters({ asOf: e.target.value })} />
        </FormField>
        <FormField label="Branch">
          <BranchSelect value={branchId} onChange={(id) => setFilters({ branchId: id })} />
        </FormField>
      </ReportFilters>

      {query.isPending ? (
        <ReportSkeleton label="Loading outstanding balances" />
      ) : query.isError ? (
        <ReportError
          what="outstanding balances"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        report && (
          <div className="flex flex-col gap-6">
            <StatList
              label="Aging summary"
              stats={[
                { label: AGING_BUCKET_LABEL.notYetDue, value: formatLKR(report.buckets.notYetDue) },
                ...AGING_BUCKETS.map((key) => ({
                  label: AGING_BUCKET_LABEL[key],
                  value: formatLKR(report.buckets[key]),
                })),
                { label: 'Total outstanding', value: formatLKR(report.buckets.total) },
              ]}
            />

            <Card>
              <CardHeader
                title="Overdue by age"
                description={`Days past due as of ${formatDate(report.asOf)}`}
              />
              <CardBody>
                <ReportBarChart
                  title="Overdue amount by days past due"
                  series={[{ key: 'amount', label: 'Overdue' }]}
                  data={AGING_BUCKETS.map((key) => ({
                    label: AGING_BUCKET_LABEL[key],
                    amount: report.buckets[key],
                  }))}
                  formatValue={formatLKR}
                  height={240}
                />
              </CardBody>
            </Card>

            <DataTable
              caption="Outstanding by member"
              columns={COLUMNS}
              rows={report.rows.content}
              getRowId={(r) => r.member.id}
              empty={
                <EmptyState
                  icon={PartyPopper}
                  title="Nothing outstanding"
                  description="No member owes anything as of this date."
                />
              }
              pagination={{
                page: report.rows.page,
                size: report.rows.size,
                totalElements: report.rows.totalElements,
                totalPages: report.rows.totalPages,
                onPageChange: (page) => setSearchParams((sp) => withPage(sp, page)),
              }}
            />
          </div>
        )
      )}
    </>
  );
}
