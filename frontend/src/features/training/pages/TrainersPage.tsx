import { CalendarClock, Package, SearchX, UserCog, UserPlus, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import {
  Avatar,
  Button,
  buttonVariants,
  DataTable,
  EmptyState,
  FormField,
  SearchField,
  Select,
  type DataTableColumn,
  type RowAction,
} from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth';
import { useBranch } from '@/lib/branch';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { formatNumber } from '@/lib/utils/format';

import { useTrainersQuery } from '../api';
import { AddTrainerDrawer } from '../components/AddTrainerDrawer';
import { TrainerStatusBadges } from '../components/TrainerStatusBadges';
import { featureMeta } from '../meta';
import { TRAINING_PATHS } from '../paths';
import { canAddTrainer } from '../permissions';
import type { TrainerSummary } from '../types';

export const TRAINERS_PAGE_SIZE = 20;

const STATUS_FILTERS = { active: true, inactive: false } as const;
type StatusFilter = keyof typeof STATUS_FILTERS;

interface Filters {
  search?: string;
  branchId?: string;
  status?: StatusFilter;
  page: number;
}

function readFilters(sp: URLSearchParams): Filters {
  const status = sp.get('status');
  const page = Number.parseInt(sp.get('page') ?? '0', 10);
  return {
    search: sp.get('search') || undefined,
    branchId: sp.get('branchId') || undefined,
    status: status === 'active' || status === 'inactive' ? status : undefined,
    page: Number.isFinite(page) && page > 0 ? page : 0,
  };
}

const COLUMNS: DataTableColumn<TrainerSummary>[] = [
  {
    id: 'trainer',
    header: 'Trainer',
    cell: (t) => (
      <div className="flex min-w-[12rem] items-center gap-3">
        <Avatar name={t.name} src={t.photoUrl} size="sm" decorative />
        <div>
          <Link
            to={TRAINING_PATHS.profile(t.userId)}
            className="font-medium text-brand-primary-hover hover:underline"
          >
            {t.name}
          </Link>
          <p className="text-xs text-muted">{t.phone ?? '—'}</p>
        </div>
      </div>
    ),
  },
  {
    id: 'specialisations',
    header: 'Specialisations',
    hideBelow: 'md',
    cell: (t) => (t.specialisations.length ? t.specialisations.join(', ') : '—'),
  },
  { id: 'branches', header: 'Branches', cell: (t) => t.branchNames.join(', ') },
  {
    id: 'status',
    header: 'Status',
    cell: (t) => <TrainerStatusBadges active={t.active} onLeaveToday={t.onLeaveToday} />,
  },
];

/** /app/trainers: every trainer of the gym, filtered in the URL. */
export default function TrainersPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { branches } = useBranch();
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readFilters(searchParams);
  const query = useTrainersQuery({
    search: filters.search,
    branchId: filters.branchId,
    active: filters.status ? STATUS_FILTERS[filters.status] : undefined,
    page: filters.page,
    size: TRAINERS_PAGE_SIZE,
  });

  // [] in the user = every branch (the owner); otherwise only theirs.
  const allowedBranches = user?.branchIds.length
    ? branches.filter((b) => user.branchIds.includes(b.id))
    : branches;

  const update = (changes: Record<string, string | null>) =>
    setSearchParams(
      (sp) => {
        const next = new URLSearchParams(sp);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (!('page' in changes)) next.delete('page');
        return next;
      },
      { replace: true },
    );

  // Search is typed locally and pushed to the URL once the user pauses.
  const [search, setSearch] = useState(filters.search ?? '');
  const [adding, setAdding] = useState(false);
  const debouncedSearch = useDebounce(search, 300);
  useEffect(() => {
    setSearchParams(
      (sp) => {
        const value = debouncedSearch.trim();
        if ((sp.get('search') ?? '') === value) return sp;
        const next = new URLSearchParams(sp);
        if (value) next.set('search', value);
        else next.delete('search');
        next.delete('page');
        return next;
      },
      { replace: true },
    );
  }, [debouncedSearch, setSearchParams]);

  const filtered = !!filters.search || !!filters.branchId || !!filters.status;

  function clear() {
    setSearch('');
    setSearchParams(new URLSearchParams(), { replace: true });
  }

  const rowActions = (t: TrainerSummary): RowAction[] => [
    {
      label: 'Open profile',
      icon: UserRound,
      onSelect: () => navigate(TRAINING_PATHS.profile(t.userId)),
    },
  ];

  const total = query.data?.totalElements;
  const canAdd = canAddTrainer(user);

  return (
    <>
      <PageHeader
        title="Trainers"
        eyebrow={`Module ${featureMeta.module} · ${featureMeta.name}`}
        description="Personal trainers, where they work and who is away today."
        actions={
          <div className="flex flex-wrap gap-2">
            {/* Until the sidebar has them (PT_*_NAV_ITEM in routes.tsx). */}
            <Link to={TRAINING_PATHS.sessions} className={buttonVariants({ variant: 'secondary' })}>
              <CalendarClock aria-hidden="true" className="h-4 w-4" />
              PT sessions
            </Link>
            <Link to={TRAINING_PATHS.packages} className={buttonVariants({ variant: 'secondary' })}>
              <Package aria-hidden="true" className="h-4 w-4" />
              PT packages
            </Link>
            {canAdd && (
              <Button
                leftIcon={<UserPlus aria-hidden="true" className="h-4 w-4" />}
                onClick={() => setAdding(true)}
              >
                Add trainer
              </Button>
            )}
          </div>
        }
      />
      <section aria-label="Trainer list" className="flex flex-col gap-4">
        <p className="text-sm text-muted" aria-live="polite">
          {total === undefined
            ? 'Loading…'
            : `${formatNumber(total)} trainer${total === 1 ? '' : 's'}`}
        </p>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="lg:max-w-sm lg:flex-1">
            <SearchField
              aria-label="Search trainers"
              placeholder="Name, phone or specialisation"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
            />
          </div>
          <FormField label="Branch" className="lg:w-56">
            <Select
              value={filters.branchId ?? ''}
              onChange={(e) => update({ branchId: e.target.value || null })}
            >
              <option value="">All branches</option>
              {allowedBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Status" className="lg:w-44">
            <Select
              value={filters.status ?? ''}
              onChange={(e) => update({ status: e.target.value || null })}
            >
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </FormField>
          {filtered && (
            <Button variant="tertiary" onClick={clear}>
              Clear filters
            </Button>
          )}
        </div>

        <DataTable
          caption="Trainers"
          columns={COLUMNS}
          rows={query.data?.content}
          getRowId={(t) => t.userId}
          getRowLabel={(t) => t.name}
          rowActions={rowActions}
          loading={query.isPending}
          error={query.isError ? getErrorMessage(query.error) : undefined}
          onRetry={() => void query.refetch()}
          emptyState={
            filtered ? (
              <EmptyState
                icon={SearchX}
                title="No trainers match"
                description="Try another name, branch or status."
                action={
                  <Button variant="secondary" onClick={clear}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={UserCog}
                title="No trainers yet"
                description={
                  canAdd
                    ? 'Add a trainer profile for a staff user with the Trainer role.'
                    : 'Trainer profiles appear here once they are set up.'
                }
              />
            )
          }
          pagination={
            query.data
              ? {
                  page: query.data.page,
                  size: query.data.size,
                  totalElements: query.data.totalElements,
                  onPageChange: (page) => update({ page: page ? String(page) : null }),
                }
              : undefined
          }
        />
      </section>
      {canAdd && <AddTrainerDrawer open={adding} onClose={() => setAdding(false)} />}
    </>
  );
}
