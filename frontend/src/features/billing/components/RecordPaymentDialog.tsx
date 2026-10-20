import { zodResolver } from '@hookform/resolvers/zod';
import { ReceiptText } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';

import {
  Badge,
  Button,
  EmptyState,
  FormField,
  Input,
  Modal,
  Skeleton,
  toast,
} from '@/components/ui';
import { applyFieldErrors, getErrorMessage, isApiError } from '@/lib/api/errors';
import type { UUID } from '@/lib/api/types';
import { formatDate } from '@/lib/utils/date';
import { formatLKR } from '@/lib/utils/format';

import { useMemberOpenInvoicesQuery, useRecordPaymentMutation } from '../api';
import { allocatePayment, totalBalance } from '../lib/allocation';
import { PAYMENT_METHODS, type InvoiceSummary, type Payment } from '../types';

import {
  createRecordPaymentSchema,
  PAYMENT_METHOD_LABEL,
  REFERENCE_FIELD,
  type RecordPaymentValues,
} from './recordPaymentSchema';

export interface RecordPaymentDialogProps {
  open: boolean;
  onClose: () => void;
  memberId: UUID;
  /** Invoices to pay. Default: every open invoice of the member. */
  invoiceIds?: UUID[];
  /** Called with the recorded payment; the caller usually closes the dialog here. */
  onSuccess: (payment: Payment) => void;
}

const SELECT_CLASS =
  'h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-carbon-900 focus-visible:border-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/30';

const IDEMPOTENCY_CONFLICT_MESSAGE =
  "This payment may already have been recorded with different details. Close the dialog and check the member's payments.";

/** Where the toast's "Download receipt" link points. */
export function receiptDownloadHref(paymentId: UUID): string {
  // TODO(billing): payment detail page (and ?download=receipt) is built in step (e).
  return `/app/billing/payments/${paymentId}?download=receipt`;
}

/**
 * Record a payment against a member's open invoices (docs/api/billing.md#post-payments).
 * The amount defaults to the full balance; a partial amount is allocated oldest due first.
 */
export function RecordPaymentDialog({ open, onClose, ...rest }: RecordPaymentDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Record payment"
      closeOnOverlayClick={false}
    >
      {/* Mounted only while open, so every opening starts with a new Idempotency-Key. */}
      {open && <RecordPaymentBody {...rest} onClose={onClose} />}
    </Modal>
  );
}

type BodyProps = Omit<RecordPaymentDialogProps, 'open'>;

function RecordPaymentBody({ memberId, invoiceIds, onClose, onSuccess }: BodyProps) {
  // One key per opening, reused for every retry (contract: Idempotency).
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const query = useMemberOpenInvoicesQuery(memberId);

  const invoices = useMemo(() => {
    const open = query.data ?? [];
    return invoiceIds ? open.filter((i) => invoiceIds.includes(i.id)) : open;
  }, [query.data, invoiceIds]);

  if (query.isPending)
    return (
      <div role="status" aria-label="Loading invoices" className="flex flex-col gap-3">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    );

  if (query.isError)
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-sm text-danger">
          Could not load the invoices. {getErrorMessage(query.error)}
        </p>
        <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    );

  if (invoices.length === 0)
    return (
      <EmptyState
        icon={ReceiptText}
        title="No open invoices"
        description="This member has nothing to pay."
        action={
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        }
      />
    );

  return (
    <RecordPaymentForm
      memberId={memberId}
      invoices={invoices}
      idempotencyKey={idempotencyKey}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}

interface FormProps {
  memberId: UUID;
  invoices: InvoiceSummary[];
  idempotencyKey: string;
  onClose: () => void;
  onSuccess: (payment: Payment) => void;
}

function RecordPaymentForm({ memberId, invoices, idempotencyKey, onClose, onSuccess }: FormProps) {
  const balance = totalBalance(invoices);
  const schema = useMemo(() => createRecordPaymentSchema(balance), [balance]);
  const form = useForm<RecordPaymentValues>({
    resolver: zodResolver(schema),
    defaultValues: { amount: balance, method: 'CASH', reference: '' },
  });
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = form;
  const mutation = useRecordPaymentMutation();
  const [formError, setFormError] = useState<string | null>(null);

  const method = watch('method');
  const amount = watch('amount');
  const applied = new Map(allocatePayment(invoices, amount).map((a) => [a.invoiceId, a.amount]));
  const referenceField = REFERENCE_FIELD[method];

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const payment = await mutation.mutateAsync({
        idempotencyKey,
        body: {
          memberId,
          method: values.method,
          amount: values.amount,
          reference: values.reference || null,
          allocations: allocatePayment(invoices, values.amount),
        },
      });
      toast.success(`${payment.number} for ${formatLKR(payment.amount)}`, {
        title: 'Payment recorded',
        action: { label: 'Download receipt', href: receiptDownloadHref(payment.id) },
      });
      onSuccess(payment);
    } catch (error) {
      if (isApiError(error) && error.code === 'IDEMPOTENCY_KEY_CONFLICT')
        setFormError(IDEMPOTENCY_CONFLICT_MESSAGE);
      else if (!applyFieldErrors(form, error)) setFormError(getErrorMessage(error));
    }
  });

  return (
    <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex flex-col gap-5">
      {formError && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Invoices being paid</caption>
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase text-muted">
              <th scope="col" className="py-2 pr-3 font-medium">
                Invoice
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Due
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Balance
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Applied
              </th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((invoice) => (
              <tr key={invoice.id} className="border-b border-border">
                <td className="py-2 pr-3 font-medium text-carbon-900">{invoice.number}</td>
                <td className="py-2 pr-3">
                  <span className="flex flex-wrap items-center gap-2">
                    {formatDate(invoice.dueDate)}
                    {invoice.overdue && <Badge variant="expired">Overdue</Badge>}
                  </span>
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {formatLKR(invoice.balanceDue)}
                </td>
                <td className="py-2 text-right tabular-nums">
                  {formatLKR(applied.get(invoice.id) ?? 0)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={2} className="py-2 pr-3 text-left font-semibold">
                Balance due
              </th>
              <td className="py-2 pr-3 text-right font-semibold tabular-nums">
                {formatLKR(balance)}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Amount (LKR)"
          error={errors.amount?.message}
          hint={`Full balance ${formatLKR(balance)}; partial payments allowed.`}
          required
        >
          <Input
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            {...register('amount', { valueAsNumber: true })}
          />
        </FormField>
        <FormField label="Method" error={errors.method?.message} required>
          <select className={SELECT_CLASS} {...register('method')}>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABEL[m]}
              </option>
            ))}
          </select>
        </FormField>
        <FormField
          label={referenceField.label}
          error={errors.reference?.message}
          hint={referenceField.hint}
          required={referenceField.requiredMessage !== null}
          className="sm:col-span-2"
        >
          <Input autoComplete="off" {...register('reference')} />
        </FormField>
      </div>

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={mutation.isPending}>
          Record payment
        </Button>
      </div>
    </form>
  );
}
