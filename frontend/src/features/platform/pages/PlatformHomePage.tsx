import {
  Ban,
  Building2,
  CheckCircle2,
  Hourglass,
  PauseCircle,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { PageHeader } from '@/components/common';
import {
  DataTable,
  EmptyState,
  KpiCard,
  buttonVariants,
  type DataTableColumn,
} from '@/components/ui';
import {
  PLAN_LABEL,
  TenantStatusBadge,
  tenantPath,
  tenantsByStatusPath,
  useTenantsQuery,
  type TenantStatus,
  type TenantSummary,
} from '@/features/tenant';
import { getErrorMessage } from '@/lib/api/errors';
import { formatDate } from '@/lib/utils/date';
import { formatNumber } from '@/lib/utils/format';

const NEWEST = 5;

const COUNTS: readonly { label: string; status?: TenantStatus; icon: LucideIcon }[] = [
  { label: 'All gyms', icon: Building2 },
  { label: 'Active', status: 'ACTIVE', icon: CheckCircle2 },
  { label: 'On trial', status: 'TRIAL', icon: Hourglass },
  { label: 'Suspended', status: 'SUSPENDED', icon: PauseCircle },
  { label: 'Cancelled', status: 'CANCELLED', icon: Ban },
];

const columns: DataTableColumn<TenantSummary>[] = [
  {
    id: 'name',
    header: 'Gym',
    cell: (gym) => (
      <Link
        to={tenantPath(gym.id)}
        className="font-medium text-carbon-900 hover:text-brand-primary hover:underline"
      >
        {gym.name}
      </Link>
    ),
  },
  { id: 'plan', header: 'Plan', hideBelow: 'sm', cell: (gym) => PLAN_LABEL[gym.plan] },
  { id: 'status', header: 'Status', cell: (gym) => <TenantStatusBadge status={gym.status} /> },
  {
    id: 'createdAt',
    header: 'Registered',
    className: 'whitespace-nowrap',
    cell: (gym) => formatDate(gym.createdAt),
  },
];

/** Super Admin home: how many gyms there are in each status, and the newest ones. */
export default function PlatformHomePage() {
  const newest = useTenantsQuery({ page: 0, size: NEWEST, sort: 'createdAt,desc' });

  return (
    <>
      <PageHeader
        title="Platform overview"
        description="The gyms on Fitora at a glance."
        actions={
          <Link to={ROUTES.platform.tenants} className={buttonVariants({ variant: 'secondary' })}>
            Manage gyms
          </Link>
        }
      />

      <ul aria-label="Gyms by status" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {COUNTS.map((count) => (
          <li key={count.label}>
            <GymCount {...count} />
          </li>
        ))}
      </ul>

      <DataTable
        className="mt-6"
        caption="Newest gyms"
        showCaption
        columns={columns}
        rows={newest.data?.content}
        getRowId={(gym) => gym.id}
        loading={newest.isPending}
        error={newest.isError ? getErrorMessage(newest.error) : undefined}
        onRetry={() => void newest.refetch()}
        emptyState={
          <EmptyState
            className="border-0 p-0"
            title="No gyms yet"
            description="Gyms appear here once you register them."
          />
        }
      />
    </>
  );
}

/** One count, linking to the gyms it counts. Only the total of the page is used. */
function GymCount({ label, status, icon }: (typeof COUNTS)[number]) {
  const gyms = useTenantsQuery({ page: 0, size: 1, status });
  return (
    <Link
      to={status ? tenantsByStatusPath(status) : ROUTES.platform.tenants}
      className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-carbon-900"
    >
      <KpiCard
        className="hover:border-brand-primary"
        label={label}
        icon={icon}
        loading={gyms.isPending}
        value={gyms.data ? formatNumber(gyms.data.totalElements) : '—'}
        description={gyms.isError ? 'Could not load' : undefined}
      />
    </Link>
  );
}
