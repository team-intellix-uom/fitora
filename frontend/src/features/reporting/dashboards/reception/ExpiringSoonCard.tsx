import { ROUTES } from '@/app/router/routes';
import { formatNumber } from '@/lib/utils/format';

import { ListCard } from '../../components/ListCard';
import type { DashboardResponse } from '../../types';

// TODO(contracts): memberships exports no list hook or paths yet (docs/contracts.md ›
// Requests, 2026-12-24). Until it does, show the expiring_7d count and link to its page.
export const EXPIRING_SOON_PATH = `${ROUTES.app.memberships}/expiring?days=7`;

export interface ExpiringSoonCardProps {
  data?: DashboardResponse;
  loading?: boolean;
  className?: string;
}

/** Memberships ending in the next 7 days (metric `expiring_7d`). */
export function ExpiringSoonCard({ data, loading = false, className }: ExpiringSoonCardProps) {
  const count = data?.metrics.find((m) => m.key === 'expiring_7d')?.value ?? null;
  const message =
    count === null
      ? 'Open Memberships to see who needs renewing.'
      : count === 1
        ? '1 membership expires in the next 7 days.'
        : `${formatNumber(count)} memberships expire in the next 7 days.`;

  return (
    <ListCard
      className={className}
      title="Expiring soon"
      items={[]}
      loading={loading}
      skeletonRows={1}
      emptyMessage={message}
      action={{ label: 'View all', to: EXPIRING_SOON_PATH }}
    />
  );
}
