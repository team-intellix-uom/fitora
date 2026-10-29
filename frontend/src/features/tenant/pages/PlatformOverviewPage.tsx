import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  GitBranch,
  Plus,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { PageHeader, formatFeatureMeta } from '@/components/common';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Skeleton,
  buttonVariants,
  type BadgeVariant,
} from '@/components/ui';
import { formatDate } from '@/lib/utils/date';

import { useAllTenantsQuery } from '../api';
import { RegisterGymModal } from '../components/RegisterGymModal';
import { TenantStatusBadge } from '../components/TenantStatusBadge';
import { PLAN_LABEL, TENANT_STATUS_BADGE } from '../display';
import { featureMeta } from '../meta';
import { tenantDetailPath } from '../paths';
import { TENANT_STATUSES, type TenantStatus, type TenantSummary } from '../types';

const RECENT_COUNT = 5;

const BAR_CLASS: Record<BadgeVariant, string> = {
  active: 'bg-success',
  pending: 'bg-warning',
  expired: 'bg-danger',
  neutral: 'bg-carbon-400',
};

function summarize(tenants: TenantSummary[]) {
  const byStatus = Object.fromEntries(TENANT_STATUSES.map((s) => [s, 0])) as Record<
    TenantStatus,
    number
  >;
  let branches = 0;
  for (const t of tenants) {
    byStatus[t.status] += 1;
    branches += t.branchCount;
  }
  return {
    total: tenants.length,
    byStatus,
    notActive: tenants.length - byStatus.ACTIVE,
    branches,
    // The list endpoint already returns newest first.
    recent: tenants.slice(0, RECENT_COUNT),
    suspended: tenants.filter((t) => t.status === 'SUSPENDED'),
  };
}

type Overview = ReturnType<typeof summarize>;

function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: number | undefined;
  hint?: string;
  icon: LucideIcon;
}) {
  return (
    <Card>
      <CardBody className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
          {value === undefined ? (
            <Skeleton className="mt-2 h-8 w-16" />
          ) : (
            <p className="mt-1 text-3xl font-semibold tabular-nums text-carbon-900">{value}</p>
          )}
          {hint && value !== undefined && <p className="mt-1 text-xs text-muted">{hint}</p>}
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-brand-primary">
          <Icon aria-hidden="true" className="h-5 w-5" />
        </span>
      </CardBody>
    </Card>
  );
}

function RecentGymsCard({ overview }: { overview: Overview | undefined }) {
  return (
    <Card className="lg:col-span-2">
      <CardHeader
        title="Recently onboarded gyms"
        description={`The ${RECENT_COUNT} newest gyms on Fitora.`}
        actions={
          <Link
            to={ROUTES.platform.tenants}
            className="text-sm font-medium text-brand-primary hover:underline"
          >
            View all
          </Link>
        }
      />
      {!overview ? (
        <CardBody className="flex flex-col gap-2" aria-busy="true" aria-label="Loading recent gyms">
          {Array.from({ length: RECENT_COUNT }, (_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </CardBody>
      ) : overview.recent.length === 0 ? (
        <CardBody>
          <EmptyState
            icon={Building2}
            title="No gyms yet"
            description="Register the first gym to get started."
          />
        </CardBody>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Recently onboarded gyms</caption>
            <thead className="border-b border-border bg-carbon-50 text-xs uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Gym
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Plan
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Branches
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Created
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {overview.recent.map((t) => (
                <tr key={t.id} className="hover:bg-carbon-50">
                  <td className="px-4 py-3 align-middle">
                    <div className="min-w-0">
                      <Link
                        to={tenantDetailPath(t.id)}
                        className="font-medium text-carbon-900 hover:text-brand-primary hover:underline"
                      >
                        {t.name}
                      </Link>
                      <p className="font-mono text-xs text-muted">{t.slug}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3 align-middle">{PLAN_LABEL[t.plan]}</td>
                  <td className="px-4 py-3 text-right align-middle tabular-nums">
                    {t.branchCount}
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <TenantStatusBadge status={t.status} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 align-middle">
                    {formatDate(t.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-right align-middle">
                    <Link
                      to={tenantDetailPath(t.id)}
                      aria-label={`View ${t.name}`}
                      className={buttonVariants({ variant: 'tertiary', size: 'sm' })}
                    >
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function StatusBreakdownCard({ overview }: { overview: Overview | undefined }) {
  return (
    <Card>
      <CardHeader title="Status breakdown" description="Gyms by subscription status." />
      <CardBody className="flex flex-col gap-6">
        {!overview ? (
          <div
            className="flex flex-col gap-3"
            aria-busy="true"
            aria-label="Loading status breakdown"
          >
            {TENANT_STATUSES.map((s) => (
              <Skeleton key={s} className="h-6 w-full" />
            ))}
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {TENANT_STATUSES.map((status) => {
              const count = overview.byStatus[status];
              const share = overview.total ? Math.round((count / overview.total) * 100) : 0;
              const { label, variant } = TENANT_STATUS_BADGE[status];
              return (
                <li key={status} className="flex flex-col gap-1.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-carbon-900">{label}</span>
                    <span className="tabular-nums text-muted">
                      {count} · {share}%
                    </span>
                  </div>
                  <div
                    aria-hidden="true"
                    className="h-2 overflow-hidden rounded-full bg-carbon-100"
                  >
                    <div
                      className={`h-full rounded-full ${BAR_CLASS[variant]}`}
                      style={{ width: `${share}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <section aria-labelledby="needs-review-heading" className="border-t border-border pt-5">
          <h3 id="needs-review-heading" className="text-sm font-semibold text-carbon-900">
            Suspended gyms
          </h3>
          {!overview ? (
            <Skeleton className="mt-3 h-10 w-full" />
          ) : overview.suspended.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No gyms are suspended.</p>
          ) : (
            <ul className="mt-3 flex flex-col divide-y divide-border">
              {overview.suspended.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <Link
                      to={tenantDetailPath(t.id)}
                      className="block truncate text-sm font-medium text-carbon-900 hover:text-brand-primary hover:underline"
                    >
                      {t.name}
                    </Link>
                    <p className="truncate text-xs text-muted">{t.ownerEmail}</p>
                  </div>
                  <TenantStatusBadge status={t.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </CardBody>
    </Card>
  );
}

export default function PlatformOverviewPage() {
  const tenants = useAllTenantsQuery();
  const [registerOpen, setRegisterOpen] = useState(false);
  const overview = tenants.data ? summarize(tenants.data) : undefined;

  return (
    <>
      <PageHeader
        title="Platform overview"
        eyebrow={formatFeatureMeta(featureMeta)}
        description="Gyms on Fitora at a glance."
        actions={
          <>
            <Link to={ROUTES.platform.tenants} className={buttonVariants({ variant: 'secondary' })}>
              View all gyms
            </Link>
            <Button
              leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
              onClick={() => setRegisterOpen(true)}
            >
              Register gym
            </Button>
          </>
        }
      />

      {tenants.isError && !tenants.data ? (
        <EmptyState
          icon={Building2}
          title="The overview could not be loaded"
          description="Check your connection and try again."
          action={
            <Button variant="secondary" onClick={() => void tenants.refetch()}>
              Try again
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="Total gyms" value={overview?.total} icon={Building2} />
            <KpiCard
              label="Active gyms"
              value={overview?.byStatus.ACTIVE}
              hint={
                overview?.total
                  ? `${Math.round((overview.byStatus.ACTIVE / overview.total) * 100)}% of all gyms`
                  : undefined
              }
              icon={CheckCircle2}
            />
            <KpiCard
              label="Not active"
              value={overview?.notActive}
              hint={
                overview &&
                `${overview.byStatus.TRIAL} trial · ${overview.byStatus.SUSPENDED} suspended · ${overview.byStatus.CANCELLED} cancelled`
              }
              icon={AlertTriangle}
            />
            <KpiCard
              label="Total branches"
              value={overview?.branches}
              hint={
                overview?.total
                  ? `${(overview.branches / overview.total).toFixed(1)} per gym on average`
                  : undefined
              }
              icon={GitBranch}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <RecentGymsCard overview={overview} />
            <StatusBreakdownCard overview={overview} />
          </div>
        </div>
      )}

      <RegisterGymModal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        // The register mutation invalidates the tenant lists, which refetches this overview.
        onRegistered={() => setRegisterOpen(false)}
      />
    </>
  );
}
