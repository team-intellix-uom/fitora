import { Wallet } from 'lucide-react';

import { formatLKR } from '@/lib/utils/format';

/**
 * Amber banner for money owed; renders nothing when the balance is 0.
 * TODO(Member 3: F8): switch to the shared banner from @/components/ui once it exists.
 */
export function BalanceBanner({ amount }: { amount: number }) {
  if (amount <= 0) return null;
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-lg border border-warning/30 bg-warning-subtle px-4 py-3 text-sm text-warning"
    >
      <Wallet aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
      <div>
        <p className="font-semibold">You have an outstanding balance of {formatLKR(amount)}</p>
        <p className="mt-0.5 text-carbon-800">Please settle it at reception.</p>
      </div>
    </div>
  );
}
