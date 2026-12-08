import { CalendarCheck, Download, RefreshCw, SearchX, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import {
  Button,
  DataTable,
  EmptyState,
  FormField,
  SearchField,
  Select,
  toast,
  type DataTableColumn,
  type RowAction,
} from '@/components/ui';
import { memberProfilePath } from '@/features/members';
import { getErrorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth';
import { useBranch } from '@/lib/branch';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { cn } from '@/lib/utils/cn';
import { formatDate } from '@/lib/utils/date';
import { formatLKR, formatNumber } from '@/lib/utils/format';

import { downloadExpiringCsv, useExpiringQuery } from '../api';
import { RenewDialog, type RenewTarget } from '../components/dialogs/RenewDialog';
import { MembershipStatusBadge } from '../components/MembershipStatusBadge';
import { todayBusinessDate } from '../lib/dates';
import { EXPIRING_WINDOWS, type ExpiringMembership, type ExpiringWindow } from '../types';

export const EXPIRING_PAGE_SIZE = 20;
const DEFAULT_WINDOW: ExpiringWindow = 30;
/** Ends this soon (days) gets the brand colour. */
const URGENT_DAYS = 3;

interface Filters {
  days: ExpiringWindow;
  branchId?: string;
  search?: string;
  page: number;
}

function readFilters(sp: URLSearchParams): Filters {
  const days = Number(sp.get('days'));
  const page = Number.parseInt(sp.get('page') ?? '0', 10);
  return {
    days: (EXPIRING_WINDOWS as readonly number[]).includes(days)
      ? (days as ExpiringWindow)
      : DEFAULT_WINDOW,
    branchId: sp.get('branchId') || undefined,
    search: sp.get('search') || undefined,
    page: Number.isFinite(page) && page > 0 ? page : 0,
  };
}

const endsIn = (days: number) =>
  days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;

const COLUMNS: DataTableColumn<ExpiringMembership>[] = [
  {
    id: 'member',
    header: 'Member',
    cell: (r) => (
      <div className="min-w-[10rem]">
        <Link
          to={memberProfilePath(r.member.id)}
          className="font-medium text-brand-primary-hover hover:underline"
        >
          {r.member.fullName}
        </Link>
        <p className="text-xs text-muted">{r.member.memberNumber}</p>
      </div>
    ),
  },
  { id: 'phone', header: 'Phone', cell: (r) => r.member.phone ?? '—', hideBelow: 'md' },
  { id: 'plan', header: 'Plan', cell: (r) => r.planName },
  { id: 'branch', header: 'Branch', cell: (r) => r.branchName, hideBelow: 'md' },
  { id: 'status', header: 'Status', cell: (r) => <MembershipStatusBadge status={r.status} /> },
  {
    id: 'ends',
    header: 'Ends',
    className: 'whitespace-nowrap',
    cell: (r) => (
      <div>
        <p className="text-carbon-900">{formatDate(r.endDate)}</p>
        <p
          className={cn(
            'text-xs',
            r.daysLeft <= URGENT_DAYS ? 'font-semibold text-brand-primary-hover' : 'text-muted',
          )}
        >
          {endsIn(r.daysLeft)}
        </p>
      </div>
    ),
  },
  {
    id: 'balance',
    header: 'Balance due',
    align: 'right',
    cell: (r) => (
      <span className={r.balanceDue > 0 ? 'font-semibold text-danger' : undefined}>
        {formatLKR(r.balanceDue)}
      </span>
    ),
  },
];

/**
 * Memberships ending in the next 7, 14 or 30 days, not yet renewed
 * (docs/api/memberships.md#expiring-memberships). Filters live in the URL.
 */
export function ExpiringMemberships() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { branches } = useBranch();
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readFilters(searchParams);
  const params = {
    days: filters.days,
    branchId: filters.branchId,
    search: filters.search,
    page: filters.page,
    size: EXPIRING_PAGE_SIZE,
  };
  const query = useExpiringQuery(params);
  const [renewing, setRenewing] = useState<RenewTarget | null>(null);
  const [exporting, setExporting] = useState(false);

  const canRenew = user?.role === 'OWNER' || user?.role === 'RECEPTIONIST';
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

  const filtered = !!filters.branchId || !!filters.search;

  function clear() {
    setSearch('');
    setSearchParams(
      filters.days === DEFAULT_WINDOW ? new URLSearchParams() : { days: String(filters.days) },
      { replace: true },
    );
  }

  async function exportCsv() {
    setExporting(true);
    try {
      await downloadExpiringCsv(
        { days: filters.days, branchId: filters.branchId, search: filters.search },
        todayBusinessDate(),
      );
    } catch (error) {
      toast.error(`Export failed: ${getErrorMessage(error)}`);
    } finally {
      setExporting(false);
    }
  }

  const rowActions = (r: ExpiringMembership): RowAction[] => [
    ...(canRenew
      ? [
          {
            label: 'Renew',
            icon: RefreshCw,
            onSelect: () =>
              setRenewing({
                membershipId: r.membershipId,
                memberName: r.member.fullName,
                planId: r.planId,
                planName: r.planName,
                endDate: r.endDate,
                status: r.status,
              }),
          },
        ]
      : []),
    {
      label: 'Open profile',
      icon: UserRound,
      onSelect: () => navigate(memberProfilePath(r.member.id)),
    },
  ];

  const total = query.data?.totalElements;

  return (
    <section aria-labelledby="expiring-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="expiring-title" className="text-section font-semibold text-carbon-900">
            Expiring memberships
          </h2>
          <p className="text-sm text-muted" aria-live="polite">
            {total === undefined
              ? 'Loading…'
              : `${formatNumber(total)} membership${total === 1 ? '' : 's'} end in the next ${filters.days} days and are not renewed yet.`}
          </p>
        </div>
        <Button
          variant="secondary"
          leftIcon={<Download aria-hidden="true" className="h-4 w-4" />}
          loading={exporting}
          onClick={() => void exportCsv()}
        >
          Export CSV
        </Button>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div role="group" aria-label="Ends within" className="flex shrink-0 gap-1">
          {EXPIRING_WINDOWS.map((days) => (
            <Button
              key={days}
              variant={filters.days === days ? 'primary' : 'secondary'}
              aria-pressed={filters.days === days}
              onClick={() => update({ days: days === DEFAULT_WINDOW ? null : String(days) })}
            >
              {days} days
            </Button>
          ))}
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
        <div className="lg:max-w-sm lg:flex-1">
          <SearchField
            aria-label="Search expiring memberships"
            placeholder="Name, member number or phone"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
          />
        </div>
        {filtered && (
          <Button variant="tertiary" onClick={clear}>
            Clear filters
          </Button>
        )}
      </div>

      <DataTable
        caption="Expiring memberships"
        columns={COLUMNS}
        rows={query.data?.content}
        getRowId={(r) => r.membershipId}
        getRowLabel={(r) => r.member.fullName}
        rowActions={rowActions}
        loading={query.isPending}
        error={query.isError ? getErrorMessage(query.error) : undefined}
        onRetry={() => void query.refetch()}
        emptyState={
          filtered ? (
            <EmptyState
              icon={SearchX}
              title="Nothing matches"
              description="Try another name or branch."
              action={
                <Button variant="secondary" onClick={clear}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={CalendarCheck}
              title={`No memberships end in the next ${filters.days} days`}
              description="Everyone due in this window has renewed."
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

      <RenewDialog target={renewing} onClose={() => setRenewing(null)} />
    </section>
  );
}
