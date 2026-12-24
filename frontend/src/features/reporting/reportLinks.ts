import { CalendarCheck, CreditCard, TrendingUp, Wallet, type LucideIcon } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';

export interface ReportLink {
  title: string;
  description: string;
  to: string;
  icon: LucideIcon;
}

// TODO(contracts): use BILLING_PATHS once @/features/billing exports it (Request in
// docs/contracts.md); these must match billing's own routes until then.
const BILLING_REPORTS = `${ROUTES.app.billing}/reports`;

/**
 * Reports on the /app/reports index, with the descriptions their pages use. Only routes
 * that exist; all four are open to OWNER and FINANCE.
 */
export const REPORT_LINKS: ReportLink[] = [
  {
    title: 'Outstanding balances',
    description: 'What members owe, aged by days past the due date.',
    to: `${BILLING_REPORTS}/outstanding`,
    icon: Wallet,
  },
  {
    title: 'Daily collection',
    description: 'Money taken on one day, per payment method.',
    to: `${BILLING_REPORTS}/daily-collection`,
    icon: CalendarCheck,
  },
  {
    title: 'Revenue',
    description: 'Invoiced (by issue date) against collected (by payment date).',
    to: `${BILLING_REPORTS}/revenue`,
    icon: TrendingUp,
  },
  {
    title: 'Payment methods',
    description: 'How members paid over a period: count, amount and share per method.',
    to: `${BILLING_REPORTS}/payment-methods`,
    icon: CreditCard,
  },
];
