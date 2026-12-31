import { Building2, Plus } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import {
  Button,
  DataTable,
  EmptyState,
  SearchField,
  Select,
  type DataTableColumn,
  type SortState,
} from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';
import { cn } from '@/lib/utils/cn';
import { formatDate } from '@/lib/utils/date';

import { useTenantsQuery } from '../api';
import { RegisterGymModal } from '../components/RegisterGymModal';
import { TenantStatusBadge } from '../components/TenantStatusBadge';
import { PLAN_LABEL, TENANT_STATUS_BADGE } from '../display';
import { tenantPath } from '../paths';
import {
  PLAN_CODES,
  TENANT_STATUSES,
  type PlanCode,
  type TenantStatus,
  type TenantSummary,
} from '../types';
import { useFilterParams } from '../useFilterParams';
import { useUrlSearch } from '../useUrlSearch';

const FILTER_KEYS = ['search', 'status', 'plan', 'sort'] as const;
const PAGE_SIZE = 20;
const NEWEST_FIRST: SortState = { id: 'createdAt', direction: 'desc' };

const isIn =
  <T extends string>(values: readonly T[]) =>
  (value: string | undefined): value is T =>
    (values as readonly (string | undefined)[]).includes(value);
const isStatus = isIn<TenantStatus>(TENANT_STATUSES);
const isPlan = isIn<PlanCode>(PLAN_CODES);

/** `sort=name,asc` from the URL; anything the API can't sort on means newest first. */
function parseSort(value: string | undefined): SortState {
  const match = /^(name|createdAt),(asc|desc)$/.exec(value ?? '');
  return match ? { id: match[1]!, direction: match[2] as SortState['direction'] } : NEWEST_FIRST;
}

const columns: DataTableColumn<TenantSummary>[] = [
  {
    id: 'name',
    header: 'Gym',
    sortable: true,
    cell: (gym) => (
      <div className="min-w-0">
        <Link
          to={tenantPath(gym.id)}
          className="font-medium text-carbon-900 hover:text-brand-primary hover:underline"
        >
          {gym.name}
        </Link>
        <p className="text-xs text-muted">Gym ID: {gym.slug}</p>
      </div>
    ),
  },
  { id: 'owner', header: 'Owner', hideBelow: 'md', cell: (gym) => gym.ownerEmail },
  { id: 'plan', header: 'Plan', hideBelow: 'sm', cell: (gym) => PLAN_LABEL[gym.plan] },
  { id: 'status', header: 'Status', cell: (gym) => <TenantStatusBadge status={gym.status} /> },
  {
    id: 'branches',
    header: 'Branches',
    align: 'right',
    hideBelow: 'lg',
    cell: (gym) => gym.branchCount,
  },
  {
    id: 'createdAt',
    header: 'Registered',
    sortable: true,
    hideBelow: 'md',
    className: 'whitespace-nowrap',
    cell: (gym) => formatDate(gym.createdAt),
  },
];

export default function TenantsPage() {
  const navigate = useNavigate();
  const { filters, page, setFilter, setPage, clearFilters } = useFilterParams(FILTER_KEYS);
  const [registering, setRegistering] = useState(false);

  const commitSearch = useCallback((value: string) => setFilter('search', value), [setFilter]);
  const [search, setSearch] = useUrlSearch(filters.search ?? '', commitSearch);

  const status = isStatus(filters.status) ? filters.status : undefined;
  const plan = isPlan(filters.plan) ? filters.plan : undefined;
  const sort = parseSort(filters.sort);
  const gyms = useTenantsQuery({
    page,
    size: PAGE_SIZE,
    sort: `${sort.id},${sort.direction}`,
    search: filters.search,
    status,
    plan,
  });

  const isFiltered = !!(filters.search || status || plan);
  const pastTheEnd = page > 0 && (gyms.data?.totalElements ?? 0) > 0;

  return (
    <>
      <PageHeader
        title="Gyms"
        description="Every gym on Fitora: register new ones and manage their status."
        actions={
          <Button
            onClick={() => setRegistering(true)}
            leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
          >
            Register gym
          </Button>
        }
      />

      <div
        role="search"
        aria-label="Filter gyms"
        className={cn(
          'mb-4 grid gap-3 sm:grid-cols-2',
          isFiltered ? 'lg:grid-cols-[2fr_1fr_1fr_auto]' : 'lg:grid-cols-[2fr_1fr_1fr]',
        )}
      >
        <SearchField
          aria-label="Search by name, gym ID or owner email"
          placeholder="Search name, gym ID or owner email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onClear={() => setSearch('')}
        />
        <Select
          aria-label="Status"
          value={status ?? ''}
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
          value={plan ?? ''}
          onChange={(e) => setFilter('plan', e.target.value)}
        >
          <option value="">All plans</option>
          {PLAN_CODES.map((p) => (
            <option key={p} value={p}>
              {PLAN_LABEL[p]}
            </option>
          ))}
        </Select>
        {isFiltered && (
          <Button variant="tertiary" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
      </div>

      <DataTable
        caption="Gyms"
        columns={columns}
        rows={gyms.data?.content}
        getRowId={(gym) => gym.id}
        loading={gyms.isPending}
        error={gyms.isError ? getErrorMessage(gyms.error) : undefined}
        onRetry={() => void gyms.refetch()}
        sort={sort}
        onSortChange={(next) => setFilter('sort', `${next.id},${next.direction}`)}
        pagination={
          gyms.data && {
            page: gyms.data.page,
            size: gyms.data.size,
            totalElements: gyms.data.totalElements,
            onPageChange: setPage,
          }
        }
        emptyState={
          pastTheEnd ? (
            <EmptyState
              icon={Building2}
              title="No gyms on this page"
              action={
                <Button variant="secondary" onClick={() => setPage(0)}>
                  Go to the first page
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={Building2}
              title={isFiltered ? 'No gyms match these filters' : 'No gyms yet'}
              description={
                isFiltered
                  ? 'Try a different search or clear the filters.'
                  : 'Register the first gym to get started.'
              }
            />
          )
        }
      />

      <RegisterGymModal
        open={registering}
        onClose={() => setRegistering(false)}
        onRegistered={(gym) => navigate(tenantPath(gym.id))}
      />
    </>
  );
}
