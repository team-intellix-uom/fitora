import { Building2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { PageHeader } from '@/components/common';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  DataTable,
  EmptyState,
  Spinner,
  WarningBanner,
  buttonVariants,
  type DataTableColumn,
} from '@/components/ui';
import { getErrorMessage, toApiError } from '@/lib/api/errors';
import { formatDate, formatDateTime } from '@/lib/utils/date';

import { useTenantBranchesQuery, useTenantQuery, useTenantStatusHistoryQuery } from '../api';
import { BackLink } from '../components/BackLink';
import { BranchStatusBadge } from '../components/BranchStatusBadge';
import { ChangePlanDialog } from '../components/ChangePlanDialog';
import { ChangeStatusDialog } from '../components/ChangeStatusDialog';
import { TenantStatusBadge } from '../components/TenantStatusBadge';
import {
  ALLOWED_ACTIONS,
  CURRENCY_LABEL,
  HISTORY_ACTION_LABEL,
  PLAN_LABEL,
  TENANT_STATUS_BADGE,
  formatDay,
} from '../display';
import { formatPhone } from '../fieldRules';
import type { Branch, TenantDetail, TenantStatusAction, TenantStatusHistoryEntry } from '../types';

const ACTION_BUTTON = {
  ACTIVATE: { label: 'Activate', variant: 'primary' },
  SUSPEND: { label: 'Suspend', variant: 'secondary' },
  CANCEL: { label: 'Cancel gym', variant: 'destructive' },
} as const satisfies Record<TenantStatusAction, { label: string; variant: string }>;

export default function TenantDetailPage() {
  const { tenantId = '' } = useParams<{ tenantId: string }>();
  const gym = useTenantQuery(tenantId);

  if (gym.isPending) return <Spinner />;
  if (gym.isError) {
    const { status } = toApiError(gym.error);
    // 400: the address holds something that isn't an id.
    const notFound = status === 404 || status === 400;
    return (
      <EmptyState
        icon={Building2}
        title={notFound ? 'Gym not found' : 'Could not load this gym'}
        description={
          notFound ? 'Check the link, or find it in the list.' : getErrorMessage(gym.error)
        }
        action={
          <div className="flex flex-wrap gap-2">
            {!notFound && <Button onClick={() => void gym.refetch()}>Try again</Button>}
            <Link to={ROUTES.platform.tenants} className={buttonVariants({ variant: 'secondary' })}>
              Back to gyms
            </Link>
          </div>
        }
      />
    );
  }
  return <GymDetail gym={gym.data} />;
}

function GymDetail({ gym }: { gym: TenantDetail }) {
  const [action, setAction] = useState<TenantStatusAction | null>(null);
  const [changingPlan, setChangingPlan] = useState(false);
  const { subscription, owner } = gym;
  const closed = gym.status === 'SUSPENDED' || gym.status === 'CANCELLED';

  return (
    <>
      <BackLink to={ROUTES.platform.tenants}>Gyms</BackLink>
      <PageHeader
        title={gym.name}
        description={<TenantStatusBadge status={gym.status} />}
        actions={
          <>
            {/* A cancelled gym keeps its plan (422 TENANT_CANCELLED). */}
            {gym.status !== 'CANCELLED' && (
              <Button variant="secondary" onClick={() => setChangingPlan(true)}>
                Change plan
              </Button>
            )}
            {ALLOWED_ACTIONS[gym.status].map((a) => (
              <Button key={a} variant={ACTION_BUTTON[a].variant} onClick={() => setAction(a)}>
                {ACTION_BUTTON[a].label}
              </Button>
            ))}
          </>
        }
      />

      {closed && (
        <WarningBanner
          className="mb-6"
          title={`${TENANT_STATUS_BADGE[gym.status].label} on ${formatDate(gym.statusChangedAt)}`}
        >
          {gym.statusReason && <p>Reason: {gym.statusReason}</p>}
          <p>Nobody from this gym can sign in.</p>
        </WarningBanner>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <DetailCard title="Gym">
          <Row label="Gym ID">{gym.slug}</Row>
          <Row label="Phone">{formatPhone(gym.contactPhone)}</Row>
          <Row label="Address">{gym.address}</Row>
          <Row label="Time zone">{gym.timezone}</Row>
          <Row label="Currency">{CURRENCY_LABEL[gym.currency]}</Row>
          <Row label="Registered">{formatDate(gym.createdAt)}</Row>
        </DetailCard>
        <DetailCard title="Owner">
          <Row label="Name">{owner.fullName}</Row>
          <Row label="Email">{owner.email}</Row>
          <Row label="Phone">{formatPhone(owner.phone)}</Row>
        </DetailCard>
        <DetailCard title="Subscription">
          <Row label="Plan">{PLAN_LABEL[subscription.plan]}</Row>
          <Row label="Started">{formatDay(subscription.startedOn)}</Row>
          {subscription.trialEndsOn && (
            <Row label="Trial ends">{formatDay(subscription.trialEndsOn)}</Row>
          )}
          {subscription.currentPeriodEndsOn && (
            <Row label="Period ends">{formatDay(subscription.currentPeriodEndsOn)}</Row>
          )}
        </DetailCard>
      </div>

      <GymBranches gymId={gym.id} />

      <GymStatusHistory gymId={gym.id} />

      <ChangeStatusDialog gym={gym} action={action} onClose={() => setAction(null)} />
      <ChangePlanDialog gym={gym} open={changingPlan} onClose={() => setChangingPlan(false)} />
    </>
  );
}

const branchColumns: DataTableColumn<Branch>[] = [
  { id: 'name', header: 'Name', cell: (b) => <span className="font-medium">{b.name}</span> },
  { id: 'code', header: 'Code', cell: (b) => b.code },
  { id: 'address', header: 'Address', hideBelow: 'md', cell: (b) => b.address },
  {
    id: 'phone',
    header: 'Phone',
    hideBelow: 'sm',
    className: 'whitespace-nowrap',
    cell: (b) => formatPhone(b.phone),
  },
  { id: 'status', header: 'Status', cell: (b) => <BranchStatusBadge active={b.active} /> },
];

function GymBranches({ gymId }: { gymId: string }) {
  const branches = useTenantBranchesQuery(gymId);
  return (
    <DataTable
      className="mt-6"
      caption="Branches"
      showCaption
      columns={branchColumns}
      rows={branches.data}
      getRowId={(b) => b.id}
      loading={branches.isPending}
      skeletonRows={2}
      error={branches.isError ? getErrorMessage(branches.error) : undefined}
      onRetry={() => void branches.refetch()}
    />
  );
}

const historyColumns: DataTableColumn<TenantStatusHistoryEntry>[] = [
  {
    id: 'changedAt',
    header: 'Date',
    className: 'whitespace-nowrap',
    cell: (h) => formatDateTime(h.changedAt),
  },
  { id: 'action', header: 'Action', cell: (h) => HISTORY_ACTION_LABEL[h.action] },
  {
    // A plan change keeps the status, so it shows the plans instead.
    id: 'from',
    header: 'From',
    hideBelow: 'sm',
    cell: (h) =>
      h.fromPlan ? (
        `${PLAN_LABEL[h.fromPlan]} plan`
      ) : h.fromStatus ? (
        <TenantStatusBadge status={h.fromStatus} />
      ) : (
        '—'
      ),
  },
  {
    id: 'to',
    header: 'To',
    cell: (h) =>
      h.toPlan ? `${PLAN_LABEL[h.toPlan]} plan` : <TenantStatusBadge status={h.toStatus} />,
  },
  {
    id: 'reason',
    header: 'Reason',
    className: 'min-w-0 break-words',
    cell: (h) => h.reason ?? '—',
  },
];

/** FR-TEN-05: every status change (and plan change, FR-TEN-08), newest first. */
function GymStatusHistory({ gymId }: { gymId: string }) {
  const history = useTenantStatusHistoryQuery(gymId);
  return (
    <DataTable
      className="mt-6"
      caption="Status history"
      showCaption
      columns={historyColumns}
      rows={history.data}
      getRowId={(h) => h.id}
      loading={history.isPending}
      skeletonRows={2}
      error={history.isError ? getErrorMessage(history.error) : undefined}
      onRetry={() => void history.refetch()}
      emptyState={<p className="text-sm text-muted">No status changes yet.</p>}
    />
  );
}

function DetailCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody>
        <dl className="space-y-3 text-sm">{children}</dl>
      </CardBody>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_1fr] gap-2">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-carbon-900">{children || '—'}</dd>
    </div>
  );
}
