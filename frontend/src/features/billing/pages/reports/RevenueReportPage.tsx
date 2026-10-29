import { useSearchParams } from 'react-router-dom';

import { Card, CardBody, CardHeader, FormField, Input } from '@/components/ui';
import { formatLKR } from '@/lib/utils/format';

import { useRevenueReportQuery } from '../../api';
// TODO(billing): swap after F8 merges (shared Select from components/ui).
import { NativeSelect } from '../../components/NativeSelect';
import { BranchSelect } from '../../components/reports/BranchSelect';
import { ReportBarChart } from '../../components/reports/ReportBarChart';
import { ReportFilters, ReportHeader } from '../../components/reports/ReportHeader';
import { ReportError, ReportSkeleton, StatList } from '../../components/reports/ReportStates';
import { todayBusinessDate } from '../../lib/dates';
import { withFilters } from '../../lib/listFilters';
import {
  periodLabel,
  readBranchId,
  readGroupBy,
  readRange,
  type ReportFilterKey,
} from '../../lib/reportParams';
import type { RevenueReport } from '../../types';

const SERIES = [
  { key: 'invoiced', label: 'Invoiced' },
  { key: 'collected', label: 'Collected' },
] as const;

const TH = 'px-5 py-3 font-medium';
const TD = 'px-5 py-3';

export default function RevenueReportPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const range = readRange(searchParams, todayBusinessDate());
  const groupBy = readGroupBy(searchParams);
  const branchId = readBranchId(searchParams);
  const query = useRevenueReportQuery(
    { from: range.from, to: range.to, groupBy, branchId },
    !range.error,
  );

  const setFilters = (changes: Partial<Record<ReportFilterKey, string | null>>) =>
    setSearchParams((sp) => withFilters(sp, changes), { replace: true });

  return (
    <>
      <ReportHeader
        title="Revenue"
        description="Invoiced (by issue date) against collected (by payment date)."
      />
      <ReportFilters>
        <FormField label="From">
          <Input
            type="date"
            value={range.from}
            onChange={(e) => setFilters({ from: e.target.value })}
          />
        </FormField>
        <FormField label="To">
          <Input
            type="date"
            value={range.to}
            onChange={(e) => setFilters({ to: e.target.value })}
          />
        </FormField>
        <FormField label="Group by">
          <NativeSelect
            value={groupBy}
            onChange={(e) => setFilters({ groupBy: e.target.value === 'MONTH' ? 'MONTH' : null })}
          >
            <option value="DAY">Day</option>
            <option value="MONTH">Month</option>
          </NativeSelect>
        </FormField>
        <FormField label="Branch">
          <BranchSelect value={branchId} onChange={(id) => setFilters({ branchId: id })} />
        </FormField>
      </ReportFilters>

      {range.error ? (
        <p role="alert" className="text-sm text-danger">
          {range.error}
        </p>
      ) : query.isPending ? (
        <ReportSkeleton label="Loading revenue" />
      ) : query.isError ? (
        <ReportError
          what="revenue report"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <Revenue report={query.data} />
      )}
    </>
  );
}

function Revenue({ report }: { report: RevenueReport }) {
  const rows = report.points.map((p) => ({
    period: p.period,
    label: periodLabel(p.period, report.groupBy),
    invoiced: p.invoiced,
    collected: p.collected,
  }));
  return (
    <div className="flex flex-col gap-6">
      <StatList
        label="Revenue totals"
        stats={[
          { label: 'Invoiced', value: formatLKR(report.totals.invoiced) },
          { label: 'Collected', value: formatLKR(report.totals.collected) },
        ]}
      />

      <Card>
        <CardHeader title={report.groupBy === 'MONTH' ? 'By month' : 'By day'} />
        <CardBody>
          <ReportBarChart
            title="Invoiced and collected per period"
            series={SERIES}
            data={rows}
            formatValue={formatLKR}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Table" />
        <div className="max-h-96 overflow-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Revenue per period</caption>
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase text-muted">
                <th scope="col" className={TH}>
                  Period
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  Invoiced
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  Collected
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.period} className="border-b border-border">
                  <th scope="row" className={`${TD} text-left font-normal`}>
                    {r.label}
                  </th>
                  <td className={`${TD} text-right tabular-nums`}>{formatLKR(r.invoiced)}</td>
                  <td className={`${TD} text-right tabular-nums`}>{formatLKR(r.collected)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className={`${TD} text-left font-semibold`}>
                  Total
                </th>
                <td className={`${TD} text-right font-semibold tabular-nums`}>
                  {formatLKR(report.totals.invoiced)}
                </td>
                <td className={`${TD} text-right font-semibold tabular-nums`}>
                  {formatLKR(report.totals.collected)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
    </div>
  );
}
