import { Printer } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';

import { Button, Card, CardHeader, FormField, Input } from '@/components/ui';
import { formatDate, formatDateTime } from '@/lib/utils/date';
import { formatLKR, formatNumber } from '@/lib/utils/format';

import { useDailyCollectionQuery } from '../../api';
import { PAYMENT_METHOD_LABEL } from '../../components/recordPaymentSchema';
import { BranchSelect } from '../../components/reports/BranchSelect';
import { ReportFilters, ReportHeader } from '../../components/reports/ReportHeader';
import { ReportError, ReportSkeleton } from '../../components/reports/ReportStates';
import { todayBusinessDate } from '../../lib/dates';
import { withFilters } from '../../lib/listFilters';
import { readBranchId, readDate, type ReportFilterKey } from '../../lib/reportParams';
import { BILLING_PATHS } from '../../paths';
import type { DailyCollectionReport } from '../../types';

const TH = 'px-5 py-3 font-medium';
const TD = 'px-5 py-3';

export default function DailyCollectionPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const date = readDate(searchParams, 'date', todayBusinessDate());
  const branchId = readBranchId(searchParams);
  const query = useDailyCollectionQuery({ date, branchId });

  const setFilters = (changes: Partial<Record<ReportFilterKey, string | null>>) =>
    setSearchParams((sp) => withFilters(sp, changes), { replace: true });

  return (
    <>
      <ReportHeader
        title="Daily collection"
        description="Money taken on one day, per payment method. Print it to close the day."
        actions={
          <Button
            variant="secondary"
            className="print:hidden"
            leftIcon={<Printer aria-hidden="true" className="h-4 w-4" />}
            disabled={!query.data}
            onClick={() => window.print()}
          >
            Print
          </Button>
        }
      />
      <ReportFilters>
        <FormField label="Date">
          <Input type="date" value={date} onChange={(e) => setFilters({ date: e.target.value })} />
        </FormField>
        <FormField label="Branch">
          <BranchSelect value={branchId} onChange={(id) => setFilters({ branchId: id })} />
        </FormField>
      </ReportFilters>

      {query.isPending ? (
        <ReportSkeleton label="Loading daily collection" />
      ) : query.isError ? (
        <ReportError
          what="daily collection"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <DailyCollection report={query.data} />
      )}
    </>
  );
}

function DailyCollection({ report }: { report: DailyCollectionReport }) {
  return (
    <div className="flex flex-col gap-6">
      {/* Printed pages carry what the filters said on screen. */}
      <p className="text-sm text-muted">
        {formatDate(report.date)} · {report.branchName ?? 'All branches'}
      </p>

      <Card className="print:break-inside-avoid">
        <CardHeader title="Totals by method" />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Totals by payment method</caption>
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
              </tr>
            </thead>
            <tbody>
              {report.byMethod.map((m) => (
                <tr key={m.method} className="border-b border-border">
                  <th scope="row" className={`${TD} text-left font-normal text-carbon-900`}>
                    {PAYMENT_METHOD_LABEL[m.method]}
                  </th>
                  <td className={`${TD} text-right tabular-nums`}>{formatNumber(m.count)}</td>
                  <td className={`${TD} text-right tabular-nums`}>{formatLKR(m.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className={`${TD} text-left font-semibold`}>
                  Grand total
                </th>
                <td className={`${TD} text-right font-semibold tabular-nums`}>
                  {formatNumber(report.paymentCount)}
                </td>
                <td className={`${TD} text-right font-semibold tabular-nums`}>
                  {formatLKR(report.grandTotal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader title="Payments" />
        {report.payments.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-muted">No payments on this day.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Payments on this day</caption>
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted">
                  <th scope="col" className={TH}>
                    Receipt
                  </th>
                  <th scope="col" className={TH}>
                    Time
                  </th>
                  <th scope="col" className={TH}>
                    Member
                  </th>
                  <th scope="col" className={TH}>
                    Method
                  </th>
                  <th scope="col" className={TH}>
                    Reference
                  </th>
                  <th scope="col" className={`${TH} text-right`}>
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {report.payments.map((p) => (
                  <tr key={p.id} className="border-b border-border last:border-0">
                    <td className={TD}>
                      <Link
                        to={BILLING_PATHS.payment(p.id)}
                        className="font-medium text-brand-primary hover:underline"
                      >
                        {p.number}
                      </Link>
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDateTime(p.paidAt)}</td>
                    <td className={TD}>
                      {p.member.fullName}
                      <span className="block text-xs text-muted">{p.member.memberNumber}</span>
                    </td>
                    <td className={TD}>{PAYMENT_METHOD_LABEL[p.method]}</td>
                    <td className={TD}>{p.reference ?? '—'}</td>
                    <td className={`${TD} text-right tabular-nums`}>{formatLKR(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
