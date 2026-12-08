import { useSearchParams } from 'react-router-dom';

import { Card, CardBody, CardHeader, FormField, Input } from '@/components/ui';
import { formatLKR, formatNumber, formatPercent } from '@/lib/utils/format';

import { usePaymentMethodReportQuery } from '../../api';
import { PAYMENT_METHOD_LABEL } from '../../components/recordPaymentSchema';
import { BranchSelect } from '../../components/reports/BranchSelect';
import { ReportBarChart } from '../../components/reports/ReportBarChart';
import { ReportFilters, ReportHeader } from '../../components/reports/ReportHeader';
import { ReportError, ReportSkeleton, StatList } from '../../components/reports/ReportStates';
import { todayBusinessDate } from '../../lib/dates';
import { withFilters } from '../../lib/listFilters';
import { readBranchId, readRange, type ReportFilterKey } from '../../lib/reportParams';
import type { PaymentMethodReport } from '../../types';

const TH = 'px-5 py-3 font-medium';
const TD = 'px-5 py-3';

export default function PaymentMethodsReportPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const range = readRange(searchParams, todayBusinessDate());
  const branchId = readBranchId(searchParams);
  const query = usePaymentMethodReportQuery(
    { from: range.from, to: range.to, branchId },
    !range.error,
  );

  const setFilters = (changes: Partial<Record<ReportFilterKey, string | null>>) =>
    setSearchParams((sp) => withFilters(sp, changes), { replace: true });

  return (
    <>
      <ReportHeader
        title="Payment methods"
        description="How members paid over a period: count, amount and share per method."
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
        <FormField label="Branch">
          <BranchSelect value={branchId} onChange={(id) => setFilters({ branchId: id })} />
        </FormField>
      </ReportFilters>

      {range.error ? (
        <p role="alert" className="text-sm text-danger">
          {range.error}
        </p>
      ) : query.isPending ? (
        <ReportSkeleton label="Loading payment methods" />
      ) : query.isError ? (
        <ReportError
          what="payment-method report"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <PaymentMethods report={query.data} />
      )}
    </>
  );
}

function PaymentMethods({ report }: { report: PaymentMethodReport }) {
  const count = report.methods.reduce((t, m) => t + m.count, 0);
  return (
    <div className="flex flex-col gap-6">
      <StatList
        label="Payment method totals"
        stats={[
          { label: 'Collected', value: formatLKR(report.total) },
          { label: 'Payments', value: formatNumber(count) },
        ]}
      />

      <Card>
        <CardHeader title="Amount by method" />
        <CardBody>
          <ReportBarChart
            title="Amount collected per payment method"
            series={[{ key: 'amount', label: 'Amount' }]}
            data={report.methods.map((m) => ({
              label: PAYMENT_METHOD_LABEL[m.method],
              amount: m.amount,
            }))}
            formatValue={formatLKR}
            height={240}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Table" />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Payments per method</caption>
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase text-muted">
                <th scope="col" className={TH}>
                  Method
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  Payments
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  Amount
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  Share
                </th>
              </tr>
            </thead>
            <tbody>
              {report.methods.map((m) => (
                <tr key={m.method} className="border-b border-border">
                  <th scope="row" className={`${TD} text-left font-normal`}>
                    {PAYMENT_METHOD_LABEL[m.method]}
                  </th>
                  <td className={`${TD} text-right tabular-nums`}>{formatNumber(m.count)}</td>
                  <td className={`${TD} text-right tabular-nums`}>{formatLKR(m.amount)}</td>
                  <td className={`${TD} text-right tabular-nums`}>{formatPercent(m.share)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className={`${TD} text-left font-semibold`}>
                  Total
                </th>
                <td className={`${TD} text-right font-semibold tabular-nums`}>
                  {formatNumber(count)}
                </td>
                <td className={`${TD} text-right font-semibold tabular-nums`}>
                  {formatLKR(report.total)}
                </td>
                <td className={`${TD} text-right font-semibold tabular-nums`}>
                  {formatPercent(report.total > 0 ? 1 : 0)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
    </div>
  );
}
