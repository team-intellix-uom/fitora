import { Plus, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  Input,
  Select,
  type DataTableColumn,
} from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useBranch } from '@/lib/branch';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { formatDate, formatDateTime } from '@/lib/utils/date';

import { useLeadsQuery } from '../api';
import { FollowUpQueueCard } from '../components/FollowUpQueueCard';
import { LeadFormModal } from '../components/LeadFormModal';
import { LeadStatusBadge } from '../components/LeadStatusBadge';
import { LEAD_SOURCE_LABEL, LEAD_STATUS_BADGE } from '../display';
import { formatPhone } from '../fieldRules';
import { leadConvertPath, leadPath } from '../paths';
import {
  LEAD_SOURCES,
  LEAD_STATUSES,
  type Lead,
  type LeadFollowUpFilter,
  type LeadSearchParams,
  type LeadSource,
  type LeadStatus,
} from '../types';
import { useFilterParams } from '../useFilterParams';

const FILTER_KEYS = ['search', 'status', 'source', 'followUp', 'branchId'] as const;
const PAGE_SIZE = 20;
/** `status=ALL` = every status, closed leads included. */
const ALL = 'ALL';

const FOLLOW_UP_FILTER: Record<LeadFollowUpFilter, string> = {
  OVERDUE: 'Overdue',
  DUE: 'Due by today',
  NONE: 'Nothing scheduled',
};

const isIn =
  <T extends string>(values: readonly T[]) =>
  (value: string | undefined): value is T =>
    (values as readonly (string | undefined)[]).includes(value);
const isStatus = isIn<LeadStatus>(LEAD_STATUSES);
const isSource = isIn<LeadSource>(LEAD_SOURCES);
const isFollowUp = isIn<LeadFollowUpFilter>(['OVERDUE', 'DUE', 'NONE']);

function statusParam(value: string | undefined): LeadStatus[] | undefined {
  if (value === ALL) return [...LEAD_STATUSES];
  return isStatus(value) ? [value] : undefined; // undefined = server default (open leads)
}

export default function LeadsPage() {
  const { user } = useAuth();
  const { branches, selectedBranch } = useBranch();
  const navigate = useNavigate();
  const { filters, page, setFilter, setPage, clearFilters, hasFilters } =
    useFilterParams(FILTER_KEYS);
  const isOwner = user?.role === 'OWNER';
  const [creating, setCreating] = useState(false);

  const [search, setSearch] = useState(filters.search ?? '');
  const debouncedSearch = useDebounce(search.trim(), 300);
  useEffect(() => {
    if (debouncedSearch !== (filters.search ?? '')) setFilter('search', debouncedSearch);
  }, [debouncedSearch, filters.search, setFilter]);

  // Only the owner may look beyond the current branch (X-Branch-Id).
  const branchId = isOwner && filters.branchId ? filters.branchId : undefined;
  const params: LeadSearchParams = {
    page,
    size: PAGE_SIZE,
    sort: 'createdAt,desc',
    search: filters.search,
    status: statusParam(filters.status),
    source: isSource(filters.source) ? [filters.source] : undefined,
    followUp: isFollowUp(filters.followUp) ? filters.followUp : undefined,
    branchId,
  };
  const leads = useLeadsQuery(params);
  const branchLabel = selectedBranch?.name ?? 'this branch';

  const columns: DataTableColumn<Lead>[] = [
    {
      id: 'name',
      header: 'Lead',
      cell: (l) => (
        <div className="min-w-0">
          <Link
            to={leadPath(l.id)}
            className="font-medium text-carbon-900 hover:text-brand-primary hover:underline"
          >
            {l.fullName}
          </Link>
          {l.interest && <p className="truncate text-xs text-muted">{l.interest}</p>}
        </div>
      ),
    },
    {
      id: 'phone',
      header: 'Phone',
      className: 'whitespace-nowrap',
      cell: (l) => formatPhone(l.phone),
    },
    { id: 'source', header: 'Source', hideBelow: 'md', cell: (l) => LEAD_SOURCE_LABEL[l.source] },
    { id: 'status', header: 'Status', cell: (l) => <LeadStatusBadge status={l.status} /> },
    {
      id: 'next',
      header: 'Next follow-up',
      cell: (l) =>
        l.nextFollowUpAt ? (
          <span className="flex flex-wrap items-center gap-2 whitespace-nowrap">
            {formatDateTime(l.nextFollowUpAt)}
            {l.overdue && <Badge variant="expired">Overdue</Badge>}
          </span>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    { id: 'branch', header: 'Branch', hideBelow: 'lg', cell: (l) => l.branchName ?? '—' },
    {
      id: 'created',
      header: 'Added',
      hideBelow: 'lg',
      className: 'whitespace-nowrap',
      cell: (l) => formatDate(l.createdAt),
    },
  ];

  return (
    <>
      <PageHeader
        title="Leads"
        description={`People interested in joining ${branchLabel}: follow them up and convert them to members.`}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            New lead
          </Button>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="min-w-0">
          <div
            role="search"
            aria-label="Filter leads"
            className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]"
          >
            <Input
              type="search"
              aria-label="Search by name, phone or email"
              placeholder="Search name, phone or email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              aria-label="Status"
              value={filters.status ?? ''}
              onChange={(e) => setFilter('status', e.target.value)}
            >
              <option value="">Open leads</option>
              {LEAD_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {LEAD_STATUS_BADGE[s].label}
                </option>
              ))}
              <option value={ALL}>All statuses</option>
            </Select>
            <Select
              aria-label="Source"
              value={filters.source ?? ''}
              onChange={(e) => setFilter('source', e.target.value)}
            >
              <option value="">All sources</option>
              {LEAD_SOURCES.map((s) => (
                <option key={s} value={s}>
                  {LEAD_SOURCE_LABEL[s]}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Follow-up"
              value={filters.followUp ?? ''}
              onChange={(e) => setFilter('followUp', e.target.value)}
            >
              <option value="">Any follow-up</option>
              {(Object.keys(FOLLOW_UP_FILTER) as LeadFollowUpFilter[]).map((f) => (
                <option key={f} value={f}>
                  {FOLLOW_UP_FILTER[f]}
                </option>
              ))}
            </Select>
            {hasFilters ? (
              <Button
                variant="tertiary"
                onClick={() => {
                  setSearch('');
                  clearFilters();
                }}
              >
                Clear filters
              </Button>
            ) : (
              <span className="hidden lg:block" />
            )}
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
          </div>

          <DataTable
            caption="Leads"
            columns={columns}
            rows={leads.data?.content}
            getRowId={(l) => l.id}
            getRowLabel={(l) => l.fullName}
            loading={leads.isPending}
            error={leads.isError ? 'Could not load leads.' : undefined}
            onRetry={() => void leads.refetch()}
            rowActions={(l) => [
              { label: 'Open', onSelect: () => navigate(leadPath(l.id)) },
              ...(l.status !== 'CONVERTED'
                ? [{ label: 'Convert to member', onSelect: () => navigate(leadConvertPath(l.id)) }]
                : []),
            ]}
            pagination={
              leads.data && {
                page: leads.data.page,
                size: leads.data.size,
                totalElements: leads.data.totalElements,
                onPageChange: setPage,
              }
            }
            emptyState={
              <EmptyState
                icon={UserPlus}
                title={hasFilters ? 'No leads match these filters' : 'No open leads'}
                description={
                  hasFilters
                    ? 'Try a different search or clear the filters.'
                    : 'Add walk-ins, callers and referrals so nobody is forgotten.'
                }
              />
            }
          />
        </div>

        <aside>
          <FollowUpQueueCard branchId={branchId} />
        </aside>
      </div>

      <LeadFormModal
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={(lead) => navigate(leadPath(lead.id))}
      />
    </>
  );
}
