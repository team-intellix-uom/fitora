import { NavLink } from 'react-router-dom';

import { cn } from '@/lib/utils/cn';

import { BILLING_PATHS } from '../paths';

const TABS = [
  { label: 'Invoices', to: BILLING_PATHS.invoices },
  { label: 'Payments', to: BILLING_PATHS.payments },
  { label: 'Reports', to: BILLING_PATHS.reports },
] as const;

/** Switches between the billing list pages. */
export function BillingTabs() {
  return (
    <nav aria-label="Billing" className="mb-4 flex gap-1 border-b border-border print:hidden">
      {TABS.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          className={({ isActive }) =>
            cn(
              '-mb-px border-b-2 px-4 py-2 text-sm font-medium',
              isActive
                ? 'border-brand-primary text-brand-primary'
                : 'border-transparent text-muted hover:text-carbon-900',
            )
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}
