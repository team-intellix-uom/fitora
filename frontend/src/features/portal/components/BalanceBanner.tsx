import { WarningBanner } from '@/components/ui';
import { formatLKR } from '@/lib/utils/format';

/** Amber banner for money owed; renders nothing when the balance is 0. */
export function BalanceBanner({ amount }: { amount: number }) {
  if (amount <= 0) return null;
  return (
    <WarningBanner title={`You have an outstanding balance of ${formatLKR(amount)}`}>
      Please settle it at reception.
    </WarningBanner>
  );
}
