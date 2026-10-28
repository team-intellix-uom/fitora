import { ArrowLeft, Download, FileQuestion } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import { Button, Card, CardBody, CardHeader, EmptyState, Skeleton, toast } from '@/components/ui';
import { getErrorMessage, isApiError } from '@/lib/api/errors';
import { formatDateTime } from '@/lib/utils/date';
import { formatLKR } from '@/lib/utils/format';

import { downloadReceiptPdf, usePaymentQuery } from '../api';
import { Fact } from '../components/Fact';
import { PAYMENT_METHOD_LABEL } from '../components/recordPaymentSchema';
import { BILLING_PATHS } from '../paths';
import type { Payment } from '../types';

/** `?download=receipt` (the record-payment toast's link) downloads the PDF once on load. */
const DOWNLOAD_PARAM = 'download';
const DOWNLOAD_RECEIPT = 'receipt';

function BackLink() {
  return (
    <Link
      to={BILLING_PATHS.payments}
      className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-brand-primary hover:underline"
    >
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />
      All payments
    </Link>
  );
}

export default function PaymentDetailPage() {
  const { id = '' } = useParams();
  const query = usePaymentQuery(id);

  if (query.isPending)
    return (
      <div role="status" aria-label="Loading receipt" className="flex flex-col gap-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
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
            title="Payment not found"
            description="It may have been removed, or it belongs to another gym."
          />
        ) : (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="text-sm text-danger">
              Could not load the payment. {getErrorMessage(query.error)}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        )}
      </>
    );
  }

  return <PaymentDetail payment={query.data} />;
}

function PaymentDetail({ payment }: { payment: Payment }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [downloading, setDownloading] = useState(false);
  // Read once at mount (the payment has loaded by then); the ref survives re-renders
  // and StrictMode's effect replay, so the file is saved exactly once.
  const autoDownload = useRef(searchParams.get(DOWNLOAD_PARAM) === DOWNLOAD_RECEIPT);

  const onDownload = useCallback(async () => {
    setDownloading(true);
    try {
      await downloadReceiptPdf(payment);
    } catch (error) {
      toast.error(`Could not download the receipt. ${getErrorMessage(error)}`);
    } finally {
      setDownloading(false);
    }
  }, [payment]);

  useEffect(() => {
    if (!autoDownload.current) return;
    autoDownload.current = false;
    setSearchParams(
      (sp) => {
        const next = new URLSearchParams(sp);
        next.delete(DOWNLOAD_PARAM);
        return next;
      },
      { replace: true },
    );
    void onDownload();
  }, [onDownload, setSearchParams]);

  return (
    <>
      <BackLink />
      <PageHeader
        title={payment.number}
        eyebrow="Receipt"
        description={`${PAYMENT_METHOD_LABEL[payment.method]} payment of ${formatLKR(payment.amount)}`}
        actions={
          <Button
            variant="secondary"
            leftIcon={<Download aria-hidden="true" className="h-4 w-4" />}
            loading={downloading}
            onClick={() => void onDownload()}
          >
            Download receipt PDF
          </Button>
        }
      />

      <div className="flex flex-col gap-6">
        <Card>
          <CardBody>
            <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <Fact label="Receipt number">{payment.number}</Fact>
              <Fact label="Paid at">{formatDateTime(payment.paidAt)}</Fact>
              <Fact label="Member">
                {payment.member.fullName}
                <span className="block text-xs text-muted">{payment.member.memberNumber}</span>
              </Fact>
              <Fact label="Branch">{payment.branchName}</Fact>
              <Fact label="Method">{PAYMENT_METHOD_LABEL[payment.method]}</Fact>
              <Fact label="Reference">{payment.reference ?? '—'}</Fact>
              <Fact label="Amount">
                <span className="font-semibold tabular-nums">{formatLKR(payment.amount)}</span>
              </Fact>
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Allocations" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Invoices paid by this payment</caption>
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted">
                  <th scope="col" className="px-5 py-3 font-medium">
                    Invoice
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {payment.allocations.map((a) => (
                  <tr key={a.invoiceId} className="border-b border-border">
                    <td className="px-5 py-3">
                      <Link
                        to={BILLING_PATHS.invoice(a.invoiceId)}
                        className="font-medium text-brand-primary hover:underline"
                      >
                        {a.invoiceNumber}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatLKR(a.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className="px-5 py-3 text-left font-medium">
                    Total
                  </th>
                  <td className="px-5 py-3 text-right font-semibold tabular-nums">
                    {formatLKR(payment.amount)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
