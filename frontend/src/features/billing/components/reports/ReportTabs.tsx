import { NavLink } from 'react-router-dom';

import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils/cn';

import { canSeeFinanceReports } from '../../access';
import { BILLING_PATHS } from '../../paths';

const TABS = [
  { label: 'Outstanding', to: BILLING_PATHS.reportOutstanding, financeOnly: true },
  { label: 'Daily collection', to: BILLING_PATHS.reportDailyCollection, financeOnly: false },
  { label: 'Revenue', to: BILLING_PATHS.reportRevenue, financeOnly: true },
  { label: 'Payment methods', to: BILLING_PATHS.reportPaymentMethods, financeOnly: true },
] as const;

/** Switches between billing reports; hides the ones the user's role cannot open. */
export function ReportTabs() {
  const { user } = useAuth();
  const finance = canSeeFinanceReports(user?.role);
  return (
    <nav aria-label="Reports" className="mb-4 flex flex-wrap gap-2 print:hidden">
      {TABS.filter((t) => finance || !t.financeOnly).map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          className={({ isActive }) =>
            cn(
              'rounded-full border px-3 py-1 text-sm font-medium',
              isActive
                ? 'border-brand-primary bg-brand-subtle text-brand-primary'
                : 'border-border text-muted hover:text-carbon-900',
            )
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}
