import { cn } from '@/lib/utils/cn';
import { formatLKR } from '@/lib/utils/format';

export interface InvoiceTotalsProps {
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  /** Shown on a saved invoice. */
  amountPaid?: number;
  balanceDue?: number;
  className?: string;
}

interface Row {
  label: string;
  value: string;
  strong?: boolean;
}

/** Totals block shared by the live form and the invoice detail. */
export function InvoiceTotals({
  subtotal,
  discountTotal,
  taxTotal,
  total,
  amountPaid,
  balanceDue,
  className,
}: InvoiceTotalsProps) {
  const rows: Row[] = [
    { label: 'Subtotal', value: formatLKR(subtotal) },
    { label: 'Discount', value: discountTotal ? `− ${formatLKR(discountTotal)}` : formatLKR(0) },
    { label: 'Tax', value: formatLKR(taxTotal) },
    { label: 'Total', value: formatLKR(total), strong: true },
  ];
  if (amountPaid !== undefined) rows.push({ label: 'Amount paid', value: formatLKR(amountPaid) });
  if (balanceDue !== undefined)
    rows.push({ label: 'Balance due', value: formatLKR(balanceDue), strong: true });

  return (
    <dl
      aria-label="Invoice totals"
      className={cn(
        'ml-auto grid w-full max-w-xs grid-cols-2 gap-x-4 gap-y-1.5 text-sm',
        className,
      )}
    >
      {rows.map(({ label, value, strong }) => (
        <div key={label} className="contents">
          <dt className={cn('text-muted', strong && 'font-semibold text-carbon-900')}>{label}</dt>
          <dd className={cn('text-right tabular-nums', strong && 'font-semibold text-carbon-900')}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
