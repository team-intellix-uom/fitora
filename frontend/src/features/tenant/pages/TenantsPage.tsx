import { Building2, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import { Button, EmptyState, Input } from '@/components/ui';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { formatDate } from '@/lib/utils/date';

import { useTenantsQuery } from '../api';
import { DataTable, type Column } from '../components/DataTable';
import { RegisterGymModal } from '../components/RegisterGymModal';
import { Select } from '../components/Select';
import { TenantStatusBadge } from '../components/TenantStatusBadge';
import { PLAN_LABEL, TENANT_STATUS_BADGE } from '../display';
import { tenantDetailPath } from '../paths';
import {
  PLAN_CODES,
  TENANT_STATUSES,
  type PlanCode,
  type TenantStatus,
  type TenantSummary,
} from '../types';
import { useFilterParams } from '../useFilterParams';

const FILTER_KEYS = ['search', 'status', 'plan'] as const;
const PAGE_SIZE = 10;

const isStatus = (value: string | undefined): value is TenantStatus =>
  (TENANT_STATUSES as readonly (string | undefined)[]).includes(value);
const isPlan = (value: string | undefined): value is PlanCode =>
  (PLAN_CODES as readonly (string | undefined)[]).includes(value);

export default function TenantsPage() {
  const navigate = useNavigate();
  const { filters, page, setFilter, setPage, clearFilters, hasFilters } =
    useFilterParams(FILTER_KEYS);
  const [registerOpen, setRegisterOpen] = useState(false);

  // Search box: type freely, push to the URL once typing pauses.
  const [search, setSearch] = useState(filters.search ?? '');
  const debouncedSearch = useDebounce(search.trim(), 300);
  useEffect(() => {
    if (debouncedSearch !== (filters.search ?? '')) setFilter('search', debouncedSearch);
  }, [debouncedSearch, filters.search, setFilter]);

  const tenants = useTenantsQuery({
    page,
    size: PAGE_SIZE,
    sort: 'createdAt,desc',
    search: filters.search,
    status: isStatus(filters.status) ? filters.status : undefined,
    plan: isPlan(filters.plan) ? filters.plan : undefined,
  });

  const columns: Column<TenantSummary>[] = [
    {
      id: 'name',
      header: 'Gym',
      cell: (t) => (
        <div className="min-w-0">
          <Link
            to={tenantDetailPath(t.id)}
            className="font-medium text-carbon-900 hover:text-brand-primary hover:underline"
          >
            {t.name}
          </Link>
          <p className="font-mono text-xs text-muted">{t.slug}</p>
        </div>
      ),
    },
    { id: 'owner', header: 'Owner email', cell: (t) => t.ownerEmail },
    { id: 'plan', header: 'Plan', cell: (t) => PLAN_LABEL[t.plan] },
    {
      id: 'branches',
      header: 'Branches',
      className: 'text-right tabular-nums',
      cell: (t) => t.branchCount,
    },
    { id: 'status', header: 'Status', cell: (t) => <TenantStatusBadge status={t.status} /> },
    {
      id: 'created',
      header: 'Created',
      className: 'whitespace-nowrap',
      cell: (t) => formatDate(t.createdAt),
    },
  ];

  return (
    <>
      <PageHeader
        title="Gyms"
        description="Every gym business on Fitora, with its plan and status."
        actions={
          <Button
            leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
            onClick={() => setRegisterOpen(true)}
          >
            Register gym
          </Button>
        }
      />

      <div
        role="search"
        aria-label="Filter gyms"
        className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]"
      >
        <Input
          type="search"
          aria-label="Search by gym name, slug or owner email"
          placeholder="Search name, slug or owner email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          aria-label="Status"
          value={filters.status ?? ''}
          onChange={(e) => setFilter('status', e.target.value)}
        >
          <option value="">All statuses</option>
          {TENANT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {TENANT_STATUS_BADGE[s].label}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Plan"
          value={filters.plan ?? ''}
          onChange={(e) => setFilter('plan', e.target.value)}
        >
          <option value="">All plans</option>
          {PLAN_CODES.map((p) => (
            <option key={p} value={p}>
              {PLAN_LABEL[p]}
            </option>
          ))}
        </Select>
        {hasFilters && (
          <Button
            variant="tertiary"
            onClick={() => {
              setSearch('');
              clearFilters();
            }}
          >
            Clear filters
          </Button>
        )}
      </div>

      {tenants.isError && !tenants.data ? (
        <EmptyState
          icon={Building2}
          title="Gyms could not be loaded"
          description="Check your connection and try again."
          action={
            <Button variant="secondary" onClick={() => void tenants.refetch()}>
              Try again
            </Button>
          }
        />
      ) : (
        <DataTable
          caption="Gyms"
          columns={columns}
          page={tenants.data}
          getRowId={(t) => t.id}
          isLoading={tenants.isPending}
          onPageChange={setPage}
          empty={
            <EmptyState
              icon={Building2}
              title={hasFilters ? 'No gyms match these filters' : 'No gyms yet'}
              description={
                hasFilters
                  ? 'Try a different search or clear the filters.'
                  : 'Register the first gym to get started.'
              }
            />
          }
        />
      )}

      <RegisterGymModal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onRegistered={(tenant) => {
          setRegisterOpen(false);
          navigate(tenantDetailPath(tenant.id));
        }}
      />
    </>
  );
}
