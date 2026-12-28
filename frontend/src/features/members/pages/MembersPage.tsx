import { HeartPulse, UserPlus, UsersRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { PageHeader } from '@/components/common';
import { Badge, Button, EmptyState, Input, buttonVariants } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useBranch } from '@/lib/branch';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { cn } from '@/lib/utils/cn';

import { canManageMembers } from '../access';
import { useMembersQuery } from '../api';
import { DataTable, type Column } from '../components/DataTable';
import { MemberAvatar } from '../components/MemberAvatar';
import { Select } from '../components/Select';
import { GENDER_LABEL, MEMBER_STATUS_BADGE, SEVERITY_LABEL, memberFullName } from '../display';
import { formatPhone } from '../fieldRules';
import { memberProfilePath } from '../paths';
import {
  GENDERS,
  MEMBER_STATUSES,
  type Gender,
  type MemberSearchParams,
  type MemberStatus,
  type MemberSummary,
} from '../types';
import { useFilterParams } from '../useFilterParams';

const FILTER_KEYS = ['search', 'status', 'branchId', 'gender', 'warnings'] as const;
const PAGE_SIZE = 20;
/** `status=ALL` in the URL = every status, archived and erased included. */
const ALL = 'ALL';

const isStatus = (value: string | undefined): value is MemberStatus =>
  (MEMBER_STATUSES as readonly (string | undefined)[]).includes(value);
const isGender = (value: string | undefined): value is Gender =>
  (GENDERS as readonly (string | undefined)[]).includes(value);

function statusParam(value: string | undefined): MemberStatus[] | undefined {
  if (value === ALL) return [...MEMBER_STATUSES];
  return isStatus(value) ? [value] : undefined; // undefined = server default (active + inactive)
}

export default function MembersPage() {
  const { user } = useAuth();
  const { branches, selectedBranch } = useBranch();
  const { filters, page, setFilter, setPage, clearFilters, hasFilters } =
    useFilterParams(FILTER_KEYS);
  const isOwner = user?.role === 'OWNER';
  const isTrainer = user?.role === 'TRAINER';
  const canManage = canManageMembers(user?.role);

  // Search box: type freely, push to the URL once typing pauses.
  const [search, setSearch] = useState(filters.search ?? '');
  const debouncedSearch = useDebounce(search.trim(), 300);
  useEffect(() => {
    if (debouncedSearch !== (filters.search ?? '')) setFilter('search', debouncedSearch);
  }, [debouncedSearch, filters.search, setFilter]);

  const params: MemberSearchParams = {
    page,
    size: PAGE_SIZE,
    sort: 'createdAt,desc',
    search: filters.search,
    status: statusParam(filters.status),
    // Only the owner may look beyond the current branch (X-Branch-Id).
    branchId: isOwner && filters.branchId ? filters.branchId : undefined,
    gender: isGender(filters.gender) ? filters.gender : undefined,
    hasHealthWarnings: filters.warnings === 'true' ? true : undefined,
  };
  const members = useMembersQuery(params);

  const columns: Column<MemberSummary>[] = [
    {
      id: 'name',
      header: 'Member',
      cell: (m) => (
        <div className="flex min-w-0 items-center gap-3">
          <MemberAvatar member={m} />
          <div className="min-w-0">
            <p className="font-medium text-carbon-900">
              <Link
                to={memberProfilePath(m.id)}
                className="hover:text-brand-primary hover:underline"
              >
                {memberFullName(m)}
              </Link>
              {m.preferredName && (
                <span className="font-normal text-muted"> ({m.preferredName})</span>
              )}
            </p>
            {m.highestActiveSeverity && (
              <p
                className={cn(
                  'flex items-center gap-1 text-xs',
                  m.highestActiveSeverity === 'HIGH' ? 'text-danger' : 'text-warning',
                )}
              >
                <HeartPulse aria-hidden="true" className="h-3.5 w-3.5" />
                {m.activeHealthWarningCount === 1
                  ? '1 health warning'
                  : `${m.activeHealthWarningCount} health warnings`}{' '}
                ({SEVERITY_LABEL[m.highestActiveSeverity].toLowerCase()})
              </p>
            )}
          </div>
        </div>
      ),
    },
    {
      id: 'number',
      header: 'Number',
      className: 'whitespace-nowrap font-mono text-xs',
      cell: (m) => m.memberNumber,
    },
    {
      id: 'phone',
      header: 'Phone',
      className: 'whitespace-nowrap',
      cell: (m) => (m.phone ? formatPhone(m.phone) : '—'),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (m) => (
        <Badge variant={MEMBER_STATUS_BADGE[m.status].variant}>
          {MEMBER_STATUS_BADGE[m.status].label}
        </Badge>
      ),
    },
    {
      id: 'membership',
      header: 'Membership',
      // TODO(memberships): show the current plan once Member 3 exports a hook from
      // @/features/memberships (e.g. useCurrentMembership(memberId)).
      cell: () => (
        <span className="text-muted" title="Membership details are coming soon">
          —
        </span>
      ),
    },
    { id: 'branch', header: 'Branch', cell: (m) => m.homeBranchName },
  ];

  const branchLabel = selectedBranch?.name ?? 'this branch';

  return (
    <>
      <PageHeader
        title="Members"
        description={
          isTrainer
            ? `Members assigned to you at ${branchLabel}.`
            : `Find members by name, number, phone, email or ID at ${branchLabel}.`
        }
        actions={
          canManage && (
            <Link to={ROUTES.app.memberNew} className={buttonVariants()}>
              <UserPlus aria-hidden="true" className="h-4 w-4" />
              Register member
            </Link>
          )
        }
      />

      <div
        role="search"
        aria-label="Filter members"
        className={cn(
          'mb-4 grid gap-3 sm:grid-cols-2',
          isOwner
            ? 'lg:grid-cols-[2fr_1fr_1fr_1fr_auto_auto]'
            : 'lg:grid-cols-[2fr_1fr_1fr_auto_auto]',
        )}
      >
        <Input
          type="search"
          aria-label="Search by name, number, phone, email or ID"
          placeholder="Search name, MEM number, phone, email or ID"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          aria-label="Status"
          value={filters.status ?? ''}
          onChange={(e) => setFilter('status', e.target.value)}
        >
          <option value="">Active and inactive</option>
          {MEMBER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {MEMBER_STATUS_BADGE[s].label}
            </option>
          ))}
          <option value={ALL}>All statuses</option>
        </Select>
        {isOwner && (
          <Select
            aria-label="Filter by branch"
            value={filters.branchId ?? ''}
            onChange={(e) => setFilter('branchId', e.target.value)}
          >
            <option value="">Current branch ({branchLabel})</option>
            <option value={ALL}>All branches</option>
            {branches
              .filter((b) => b.id !== selectedBranch?.id)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
          </Select>
        )}
        <Select
          aria-label="Gender"
          value={filters.gender ?? ''}
          onChange={(e) => setFilter('gender', e.target.value)}
        >
          <option value="">All genders</option>
          {GENDERS.map((g) => (
            <option key={g} value={g}>
              {GENDER_LABEL[g]}
            </option>
          ))}
        </Select>
        <label className="flex h-10 items-center gap-2 whitespace-nowrap text-sm text-carbon-900">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-border text-brand-primary focus-visible:ring-2 focus-visible:ring-brand-primary"
            checked={filters.warnings === 'true'}
            onChange={(e) => setFilter('warnings', e.target.checked ? 'true' : undefined)}
          />
          Health warnings only
        </label>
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

      <DataTable
        caption="Members"
        columns={columns}
        page={members.data}
        getRowId={(m) => m.id}
        isLoading={members.isPending}
        onPageChange={setPage}
        empty={
          <EmptyState
            icon={UsersRound}
            title={hasFilters ? 'No members match these filters' : 'No members yet'}
            description={
              hasFilters
                ? 'Try a different search or clear the filters.'
                : isTrainer
                  ? 'Members appear here once they are assigned to you.'
                  : 'Registered members of this branch will appear here.'
            }
          />
        }
      />
    </>
  );
}
