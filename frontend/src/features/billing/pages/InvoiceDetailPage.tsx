import { ArrowLeft, Download, FileQuestion, Wallet } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import { Button, Card, CardBody, CardHeader, EmptyState, Skeleton, toast } from '@/components/ui';
import { getErrorMessage, isApiError } from '@/lib/api/errors';
import { formatDate, formatDateTime } from '@/lib/utils/date';
import { formatLKR, formatNumber } from '@/lib/utils/format';

import { downloadInvoicePdf, useInvoiceQuery } from '../api';
import { InvoiceStatusBadge } from '../components/InvoiceStatusBadge';
import { InvoiceTotals } from '../components/InvoiceTotals';
import { RecordPaymentDialog } from '../components/RecordPaymentDialog';
import { PAYMENT_METHOD_LABEL } from '../components/recordPaymentSchema';
import { INVOICE_SOURCE_LABEL } from '../labels';
import { BILLING_PATHS } from '../paths';
import type { Invoice, InvoiceItem } from '../types';

function BackLink() {
  return (
    <Link
      to={BILLING_PATHS.invoices}
      className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-brand-primary hover:underline"
    >
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />
      All invoices
    </Link>
  );
}

export default function InvoiceDetailPage() {
  const { id = '' } = useParams();
  const query = useInvoiceQuery(id);

  if (query.isPending)
    return (
      <div role="status" aria-label="Loading invoice" className="flex flex-col gap-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-32" />
        <Skeleton className="h-48" />
      </div>
    );

  if (query.isError) {
    const notFound = isApiError(query.error) && query.error.status === 404;
    return (
      <>
        <BackLink />
        {notFound ? (
          <EmptyState
            icon={FileQuestion}
            title="Invoice not found"
            description="It may have been removed, or it belongs to another gym."
          />
        ) : (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="text-sm text-danger">
              Could not load the invoice. {getErrorMessage(query.error)}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        )}
      </>
    );
  }

  return <InvoiceDetail invoice={query.data} />;
}

function InvoiceDetail({ invoice }: { invoice: Invoice }) {
  const [paying, setPaying] = useState(false);
  const [downloading, setDownloading] = useState(false);

  async function onDownload() {
    setDownloading(true);
    try {
      await downloadInvoicePdf(invoice);
    } catch (error) {
      toast.error(`Could not download the PDF. ${getErrorMessage(error)}`);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <>
      <BackLink />
      <PageHeader
        title={invoice.number}
        eyebrow="Invoice"
        description={<InvoiceStatusBadge status={invoice.status} overdue={invoice.overdue} />}
        actions={
          <>
            <Button
              variant="secondary"
              leftIcon={<Download aria-hidden="true" className="h-4 w-4" />}
              loading={downloading}
              onClick={() => void onDownload()}
            >
              Download PDF
            </Button>
            {invoice.balanceDue > 0 && (
              <Button
                leftIcon={<Wallet aria-hidden="true" className="h-4 w-4" />}
                onClick={() => setPaying(true)}
              >
                Record payment
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-col gap-6">
        <Card>
          <CardBody>
            <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <Fact label="Member">
                {invoice.member.fullName}
                <span className="block text-xs text-muted">{invoice.member.memberNumber}</span>
              </Fact>
              <Fact label="Branch">{invoice.branchName}</Fact>
              <Fact label="Source">{INVOICE_SOURCE_LABEL[invoice.source]}</Fact>
              <Fact label="Issue date">{formatDate(invoice.issueDate)}</Fact>
              <Fact label="Due date">{formatDate(invoice.dueDate)}</Fact>
              {invoice.notes && (
                <Fact label="Notes" className="sm:col-span-2 lg:col-span-3">
                  {invoice.notes}
                </Fact>
              )}
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Items" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Invoice items</caption>
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted">
                  <th scope="col" className="px-5 py-3 font-medium">
                    Description
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">
                    Qty
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">
                    Unit price
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">
                    Discount
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">
                    Tax
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item) => (
                  <tr key={item.id} className="border-b border-border">
                    <td className="px-5 py-3 text-carbon-900">{item.description}</td>
                    <td className="px-5 py-3 text-right tabular-nums">
                      {formatNumber(item.quantity)}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">
                      {formatLKR(item.unitPrice)}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{discountText(item)}</td>
                    <td className="px-5 py-3 text-right tabular-nums">
                      {item.taxRate ? `${item.taxRate}% · ${formatLKR(item.lineTax)}` : '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-medium tabular-nums">
                      {formatLKR(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <CardBody>
            <InvoiceTotals
              subtotal={invoice.subtotal}
              discountTotal={invoice.discountTotal}
              taxTotal={invoice.taxTotal}
              total={invoice.total}
              amountPaid={invoice.amountPaid}
              balanceDue={invoice.balanceDue}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Payments" />
          {invoice.payments.length === 0 ? (
            <CardBody>
              <p className="text-sm text-muted">No payments yet.</p>
            </CardBody>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Payments on this invoice</caption>
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase text-muted">
                    <th scope="col" className="px-5 py-3 font-medium">
                      Receipt
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Method
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Paid at
                    </th>
                    <th scope="col" className="px-5 py-3 text-right font-medium">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.payments.map((p) => (
                    <tr key={p.paymentId} className="border-b border-border last:border-0">
                      {/* TODO(billing): link to the payment page once step (e) adds it. */}
                      <td className="px-5 py-3 font-medium text-carbon-900">{p.number}</td>
                      <td className="px-5 py-3">{PAYMENT_METHOD_LABEL[p.method]}</td>
                      <td className="px-5 py-3">{formatDateTime(p.paidAt)}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{formatLKR(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <RecordPaymentDialog
        open={paying}
        onClose={() => setPaying(false)}
        memberId={invoice.member.id}
        invoiceIds={[invoice.id]}
        // The payment mutation invalidates billing queries, so this invoice refetches.
        onSuccess={() => setPaying(false)}
      />
    </>
  );
}

function discountText(item: InvoiceItem): string {
  if (!item.discountAmount) return '—';
  return item.discountType === 'PERCENT'
    ? `${item.discountValue}% · ${formatLKR(item.discountAmount)}`
    : formatLKR(item.discountAmount);
}

function Fact({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="text-xs font-medium uppercase text-muted">{label}</dt>
      <dd className="mt-1 text-carbon-900">{children}</dd>
    </div>
  );
}
