import { ArrowLeft, Building2, GitBranch } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { PageHeader } from '@/components/common';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Skeleton,
  buttonVariants,
} from '@/components/ui';
import { isApiError } from '@/lib/api/errors';
import { formatDate, formatDateTime } from '@/lib/utils/date';

import { useTenantBranchesQuery, useTenantQuery } from '../api';
import { TenantStatusActions } from '../components/TenantStatusActions';
import { TenantStatusBadge } from '../components/TenantStatusBadge';
import { PLAN_DESCRIPTION, PLAN_LABEL } from '../display';
import type { TenantDetail } from '../types';

function BackLink() {
  return (
    <Link
      to={ROUTES.platform.tenants}
      className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-brand-primary"
    >
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />
      All gyms
    </Link>
  );
}

function Details({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs font-medium uppercase tracking-wide text-muted">{label}</dt>
          <dd className="mt-1 break-words text-carbon-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function BranchesCard({ tenantId }: { tenantId: string }) {
  const branches = useTenantBranchesQuery(tenantId);
  return (
    <Card className="lg:col-span-2">
      <CardHeader
        title="Branches"
        description={branches.data ? `${branches.data.length} in total` : undefined}
      />
      <CardBody>
        {branches.isPending ? (
          <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading branches">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : branches.isError ? (
          <p className="text-sm text-muted">Branches could not be loaded.</p>
        ) : branches.data.length === 0 ? (
          <EmptyState icon={GitBranch} title="No branches" />
        ) : (
          <ul aria-label="Branches" className="divide-y divide-border">
            {branches.data.map((b) => (
              <li
                key={b.id}
                className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium text-carbon-900">
                    {b.name} <span className="font-mono text-xs text-muted">{b.code}</span>
                  </p>
                  <p className="text-sm text-muted">
                    {b.address} · {b.phone}
                  </p>
                </div>
                <Badge variant={b.active ? 'active' : 'neutral'}>
                  {b.active ? 'Active' : 'Inactive'}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function TenantView({ tenant }: { tenant: TenantDetail }) {
  const { subscription } = tenant;
  return (
    <>
      <PageHeader
        eyebrow={<span className="font-mono normal-case">{tenant.slug}</span>}
        title={tenant.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <TenantStatusBadge status={tenant.status} />
            <span>
              {PLAN_LABEL[tenant.plan]} plan · registered {formatDate(tenant.createdAt)}
            </span>
          </span>
        }
        actions={<TenantStatusActions tenant={tenant} />}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Overview" />
          <CardBody>
            <Details
              items={[
                ['Owner', tenant.owner.fullName],
                ['Owner email', tenant.owner.email],
                ['Owner phone', tenant.owner.phone],
                ['Gym phone', tenant.contactPhone],
                ['Address', tenant.address],
                ['Time zone', tenant.timezone],
              ]}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Subscription" />
          <CardBody>
            <Details
              items={[
                [
                  'Plan',
                  <>
                    {PLAN_LABEL[subscription.plan]}
                    <span className="block text-xs text-muted">
                      {PLAN_DESCRIPTION[subscription.plan]}
                    </span>
                  </>,
                ],
                ['Status', <TenantStatusBadge key="status" status={subscription.status} />],
                ['Started', formatDate(subscription.startedOn)],
                subscription.trialEndsOn
                  ? ['Trial ends', formatDate(subscription.trialEndsOn)]
                  : ['Current period ends', formatDate(subscription.currentPeriodEndsOn)],
                ['Status changed', formatDateTime(tenant.statusChangedAt)],
                ...(tenant.statusReason && tenant.status !== 'ACTIVE' && tenant.status !== 'TRIAL'
                  ? ([['Reason', tenant.statusReason]] as [string, ReactNode][])
                  : []),
              ]}
            />
          </CardBody>
        </Card>

        <BranchesCard tenantId={tenant.id} />
      </div>
    </>
  );
}

export default function TenantDetailPage() {
  const { tenantId = '' } = useParams();
  const tenant = useTenantQuery(tenantId);

  if (tenant.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading gym">
        <BackLink />
        <Skeleton className="mb-2 h-8 w-64" />
        <Skeleton className="mb-6 h-4 w-48" />
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      </div>
    );
  }

  if (tenant.isError) {
    const missing = isApiError(tenant.error) && tenant.error.status === 404;
    return (
      <>
        <BackLink />
        <EmptyState
          icon={Building2}
          title={missing ? 'Gym not found' : 'Gym could not be loaded'}
          description={
            missing
              ? 'This gym does not exist or was removed.'
              : 'Check your connection and try again.'
          }
          action={
            missing ? (
              <Link
                to={ROUTES.platform.tenants}
                className={buttonVariants({ variant: 'secondary' })}
              >
                Back to gyms
              </Link>
            ) : (
              <Button variant="secondary" onClick={() => void tenant.refetch()}>
                Try again
              </Button>
            )
          }
        />
      </>
    );
  }

  return (
    <>
      <BackLink />
      <TenantView tenant={tenant.data} />
    </>
  );
}
