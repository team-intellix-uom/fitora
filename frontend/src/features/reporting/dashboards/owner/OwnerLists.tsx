import { CalendarClock, CalendarX } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { UUID } from '@/lib/api/types';
import { formatNumber } from '@/lib/utils/format';

import type { Metric } from '../../types';

import { OverdueFollowUpsCard } from './OverdueFollowUpsCard';
import { OwnerListCard, type OwnerListItem } from './OwnerListCard';

// TODO(contracts): GET /dashboards/owner has no lists, and the classes,
// training and memberships features export no hooks for them yet. Until one
// of them does, those cards are empty and link to the owning module.
// (Overdue follow-ups reads the CRM queue: OverdueFollowUpsCard.)
const NO_ITEMS: OwnerListItem[] = [];

interface ListProps {
  isLoading: boolean;
  className?: string;
}

/** Today's classes and PT sessions (right of the revenue chart in the Figma). */
export function UpcomingSessionsCard({ isLoading, className }: ListProps) {
  return (
    <OwnerListCard
      title="Upcoming sessions"
      icon={CalendarClock}
      items={NO_ITEMS}
      isLoading={isLoading}
      emptyTitle="No sessions to show"
      emptyMessage="Classes and PT sessions will appear here once the schedule is connected."
      action={{ label: 'View schedule', to: ROUTES.app.classes }}
      className={className}
    />
  );
}

interface OwnerListsProps extends ListProps {
  /** For the expiring count while the list itself is missing. */
  metrics: Metric[];
  /** The dashboard's branch filter; undefined = all branches. */
  branchId?: UUID;
}

/** Expiring memberships and overdue lead follow-ups. */
export function OwnerLists({ isLoading, metrics, branchId }: OwnerListsProps) {
  const expiring = metrics.find((m) => m.key === 'expiring_30d')?.value ?? null;

  return (
    <>
      <OwnerListCard
        title="Expiring memberships"
        icon={CalendarX}
        items={NO_ITEMS}
        isLoading={isLoading}
        emptyTitle="List not available yet"
        emptyMessage={
          expiring === null
            ? 'Open Memberships to see who needs renewing.'
            : `${formatNumber(expiring)} memberships expire in the next 30 days. Open Memberships to see who.`
        }
        action={{ label: 'View memberships', to: ROUTES.app.memberships }}
      />
      <OverdueFollowUpsCard branchId={branchId} />
    </>
  );
}
