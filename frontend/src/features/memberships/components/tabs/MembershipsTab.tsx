import {
  BadgeCheck,
  Ban,
  CalendarX,
  History,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShoppingCart,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import {
  Button,
  buttonVariants,
  DataTable,
  EmptyState,
  Pagination,
  Skeleton,
  type DataTableColumn,
} from '@/components/ui';
import { RecordPaymentDialog } from '@/features/billing';
import type { MemberProfileTabProps } from '@/features/members';
import { getErrorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth';
import { formatDate, formatDateTime } from '@/lib/utils/date';
import { formatLKR } from '@/lib/utils/format';

import {
  useMemberMembershipsQuery,
  useMembershipHistoryQuery,
  useMembershipTransactionsQuery,
} from '../../api';
import { MEMBERSHIP_EVENT_LABEL, MEMBERSHIP_TRANSACTION_LABEL } from '../../labels';
import { membershipActions } from '../../lib/actions';
import { todayBusinessDate } from '../../lib/dates';
import { MEMBERSHIPS_PATHS } from '../../paths';
import type {
  Membership,
  MembershipEventType,
  MembershipTransaction,
  MemberMemberships,
} from '../../types';
import { CancelDialog } from '../dialogs/CancelDialog';
import { FreezeDialog } from '../dialogs/FreezeDialog';
import { RenewDialog, type RenewTarget } from '../dialogs/RenewDialog';
import { UnfreezeDialog } from '../dialogs/UnfreezeDialog';
import { MembershipCard } from '../MembershipCard';
import { MembershipStatusBadge } from '../MembershipStatusBadge';

const EVENT_ICON: Record<MembershipEventType, LucideIcon> = {
  SOLD: ShoppingCart,
  RENEWED: RefreshCw,
  ACTIVATED: PlayCircle,
  FROZEN: PauseCircle,
  UNFROZEN: PlayCircle,
  CANCELLED: Ban,
  EXPIRED: CalendarX,
};

const TRANSACTION_COLUMNS: DataTableColumn<MembershipTransaction>[] = [
  { id: 'date', header: 'Date', cell: (t) => formatDate(t.date), className: 'whitespace-nowrap' },
  { id: 'type', header: 'Type', cell: (t) => MEMBERSHIP_TRANSACTION_LABEL[t.type] },
  { id: 'plan', header: 'Plan', cell: (t) => t.planName },
  { id: 'invoice', header: 'Invoice', cell: (t) => t.invoiceNumber ?? '—', hideBelow: 'sm' },
  {
    id: 'subtotal',
    header: 'Subtotal',
    align: 'right',
    cell: (t) => formatLKR(t.subtotal),
    hideBelow: 'md',
  },
  {
    id: 'discount',
    header: 'Discount',
    align: 'right',
    cell: (t) => formatLKR(t.discountAmount),
    hideBelow: 'md',
  },
  {
    id: 'tax',
    header: 'Tax',
    align: 'right',
    cell: (t) => formatLKR(t.taxAmount),
    hideBelow: 'md',
  },
  { id: 'total', header: 'Total', align: 'right', cell: (t) => formatLKR(t.total) },
];

/** The membership worth showing first: the live one, else the next to start, else the newest. */
export function featuredMembership(data: MemberMemberships): Membership | null {
  if (data.current) return data.current;
  const pending = data.memberships
    .filter((m) => m.status === 'PENDING')
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  return pending ?? data.memberships[0] ?? null;
}

const renewTargetOf = (m: Membership): RenewTarget => ({
  membershipId: m.id,
  memberName: m.member.fullName,
  planId: m.plan.planId,
  planName: m.plan.name,
  endDate: m.endDate,
  status: m.status,
});

/** "Memberships" tab on the member profile (registered from the memberships index). */
export default function MembershipsTab({ memberId }: MemberProfileTabProps) {
  const { user } = useAuth();
  const role = user?.role;
  const canSell = role === 'OWNER' || role === 'RECEPTIONIST';
  const today = todayBusinessDate();
  const query = useMemberMembershipsQuery(memberId);

  const [renewing, setRenewing] = useState<RenewTarget | null>(null);
  const [freezing, setFreezing] = useState<Membership | null>(null);
  const [unfreezing, setUnfreezing] = useState<Membership | null>(null);
  const [cancelling, setCancelling] = useState<Membership | null>(null);
  const [paying, setPaying] = useState<Membership | null>(null);

  const sellLink = canSell && (
    <Link
      to={MEMBERSHIPS_PATHS.sellFor(memberId)}
      className={buttonVariants({ variant: 'secondary' })}
    >
      <Plus aria-hidden="true" className="h-4 w-4" />
      Sell membership
    </Link>
  );

  let current: ReactNode;
  if (query.isPending) {
    current = (
      <div role="status" aria-label="Loading membership" className="flex flex-col gap-3">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-32" />
      </div>
    );
  } else if (query.isError) {
    current = (
      <EmptyState
        title="Membership could not be loaded"
        description={getErrorMessage(query.error)}
        action={
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Try again
          </Button>
        }
      />
    );
  } else {
    const featured = featuredMembership(query.data);
    const renewal = featured?.renewalId
      ? query.data.memberships.find((m) => m.id === featured.renewalId)
      : undefined;
    current = featured ? (
      <div className="flex flex-col gap-3">
        <MembershipCard
          membership={featured}
          actions={membershipActions(featured, role)}
          today={today}
          onRenew={() => setRenewing(renewTargetOf(featured))}
          onFreeze={() => setFreezing(featured)}
          onUnfreeze={() => setUnfreezing(featured)}
          onCancel={() => setCancelling(featured)}
          onPay={
            canSell && featured.invoiceId && featured.balanceDue > 0
              ? () => setPaying(featured)
              : undefined
          }
        />
        {renewal && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-carbon-900">
            <RefreshCw aria-hidden="true" className="h-4 w-4 text-muted" />
            Renewed: {renewal.plan.name} from {formatDate(renewal.startDate)}
            <MembershipStatusBadge status={renewal.status} />
          </p>
        )}
      </div>
    ) : (
      <EmptyState
        icon={BadgeCheck}
        title="No membership yet"
        description="This member has never had a membership."
        action={sellLink || undefined}
      />
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="memberships-current" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="memberships-current" className="text-section font-semibold text-carbon-900">
            Current membership
          </h2>
          {query.data && featuredMembership(query.data) && sellLink}
        </div>
        {current}
      </section>

      <HistorySection memberId={memberId} />
      <TransactionsSection memberId={memberId} />

      <RenewDialog target={renewing} onClose={() => setRenewing(null)} />
      <FreezeDialog membership={freezing} onClose={() => setFreezing(null)} />
      <UnfreezeDialog membership={unfreezing} onClose={() => setUnfreezing(null)} />
      <CancelDialog membership={cancelling} onClose={() => setCancelling(null)} />
      {paying?.invoiceId && (
        <RecordPaymentDialog
          open
          onClose={() => setPaying(null)}
          memberId={memberId}
          invoiceIds={[paying.invoiceId]}
          onSuccess={() => {
            setPaying(null);
            void query.refetch();
          }}
        />
      )}
    </div>
  );
}

function HistorySection({ memberId }: { memberId: string }) {
  const [page, setPage] = useState(0);
  const query = useMembershipHistoryQuery(memberId, page);

  return (
    <section aria-labelledby="memberships-history" className="flex flex-col gap-3">
      <h2 id="memberships-history" className="text-section font-semibold text-carbon-900">
        History
      </h2>
      {query.isPending ? (
        <div role="status" aria-label="Loading history" className="flex flex-col gap-2">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : query.isError ? (
        <EmptyState
          title="History could not be loaded"
          description={getErrorMessage(query.error)}
          action={
            <Button variant="secondary" onClick={() => void query.refetch()}>
              Try again
            </Button>
          }
        />
      ) : !query.data.content.length ? (
        <EmptyState icon={History} title="No history yet" />
      ) : (
        <>
          <ol aria-label="Membership history" className="flex flex-col">
            {query.data.content.map((event, i) => {
              const Icon = EVENT_ICON[event.type];
              const last = i === query.data.content.length - 1;
              return (
                <li key={event.id} className="relative flex gap-3 pb-5">
                  {!last && (
                    <span
                      aria-hidden="true"
                      className="absolute left-4 top-8 h-[calc(100%-2rem)] w-px bg-border"
                    />
                  )}
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-brand-primary-hover">
                    <Icon aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 text-sm">
                    <p className="text-carbon-900">
                      <span className="font-semibold">{MEMBERSHIP_EVENT_LABEL[event.type]}</span> ·{' '}
                      {event.planName}
                    </p>
                    {event.details && <p className="text-carbon-900">{event.details}</p>}
                    <p className="text-muted">
                      <time dateTime={event.occurredAt}>{formatDateTime(event.occurredAt)}</time>
                      {event.actorName ? ` · ${event.actorName}` : ' · Automatic'}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
          <Pagination
            label="History pages"
            page={query.data.page}
            size={query.data.size}
            totalElements={query.data.totalElements}
            onPageChange={setPage}
          />
        </>
      )}
    </section>
  );
}

function TransactionsSection({ memberId }: { memberId: string }) {
  const [page, setPage] = useState(0);
  const query = useMembershipTransactionsQuery(memberId, page);

  return (
    <section aria-labelledby="memberships-transactions" className="flex flex-col gap-3">
      <h2 id="memberships-transactions" className="text-section font-semibold text-carbon-900">
        Transactions
      </h2>
      <DataTable
        caption="Membership transactions"
        columns={TRANSACTION_COLUMNS}
        rows={query.data?.content}
        getRowId={(t) => t.id}
        loading={query.isPending}
        error={query.isError ? getErrorMessage(query.error) : undefined}
        onRetry={() => void query.refetch()}
        emptyState={<EmptyState title="No transactions yet" />}
        pagination={
          query.data
            ? {
                page: query.data.page,
                size: query.data.size,
                totalElements: query.data.totalElements,
                onPageChange: setPage,
              }
            : undefined
        }
      />
    </section>
  );
}
