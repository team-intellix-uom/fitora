import { MapPin, Plus } from 'lucide-react';
import { useCallback, useState } from 'react';

import { ROUTES } from '@/app/router/routes';
import { PageHeader } from '@/components/common';
import {
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  SearchField,
  Select,
  toast,
  type DataTableColumn,
} from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';
import { cn } from '@/lib/utils/cn';

import { useBranchesQuery, useUpdateBranchMutation } from '../api';
import { BackLink } from '../components/BackLink';
import { BranchFormModal } from '../components/BranchFormModal';
import { BranchStatusBadge } from '../components/BranchStatusBadge';
import { formatPhone } from '../fieldRules';
import type { Branch } from '../types';
import { useFilterParams } from '../useFilterParams';
import { useUrlSearch } from '../useUrlSearch';

const FILTER_KEYS = ['search', 'status'] as const;
const PAGE_SIZE = 10;

type StatusFilter = 'ACTIVE' | 'INACTIVE';
const toStatusFilter = (value: string | undefined): StatusFilter | undefined =>
  value === 'ACTIVE' || value === 'INACTIVE' ? value : undefined;

type Dialog = { kind: 'new' } | { kind: 'edit' | 'deactivate'; branch: Branch } | null;

const columns: DataTableColumn<Branch>[] = [
  { id: 'name', header: 'Branch', cell: (b) => <span className="font-medium">{b.name}</span> },
  { id: 'code', header: 'Code', cell: (b) => b.code },
  { id: 'address', header: 'Address', hideBelow: 'md', cell: (b) => b.address },
  {
    id: 'phone',
    header: 'Phone',
    hideBelow: 'sm',
    className: 'whitespace-nowrap',
    cell: (b) => formatPhone(b.phone),
  },
  { id: 'email', header: 'Email', hideBelow: 'lg', cell: (b) => b.email ?? '—' },
  { id: 'status', header: 'Status', cell: (b) => <BranchStatusBadge active={b.active} /> },
];

function matches(branch: Branch, search: string, status: StatusFilter | undefined): boolean {
  if (status && branch.active !== (status === 'ACTIVE')) return false;
  const text = search.toLowerCase();
  return [branch.name, branch.code, branch.address].some((v) => v.toLowerCase().includes(text));
}

/** The signed-in gym's branches. GET /branches isn't paged, so filters and pages work here. */
export default function BranchesPage() {
  const { filters, page, setFilter, setPage, clearFilters } = useFilterParams(FILTER_KEYS);
  const [dialog, setDialog] = useState<Dialog>(null);
  const branches = useBranchesQuery();
  const update = useUpdateBranchMutation();
  const close = () => setDialog(null);

  const commitSearch = useCallback((value: string) => setFilter('search', value), [setFilter]);
  const [search, setSearch] = useUrlSearch(filters.search ?? '', commitSearch);

  const status = toStatusFilter(filters.status);
  const isFiltered = !!(filters.search || status);
  const rows = branches.data?.filter((b) => matches(b, filters.search ?? '', status)) ?? [];
  const lastPage = Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1);
  const shownPage = Math.min(page, lastPage);

  function setActive(branch: Branch, active: boolean) {
    update.mutate(
      { id: branch.id, body: { active } },
      {
        onSuccess: () => toast.success(`${branch.name} is now ${active ? 'active' : 'inactive'}`),
        // A refusal (the last active branch) is shown as a toast.
        onSettled: close,
      },
    );
  }

  return (
    <>
      <BackLink to={ROUTES.app.settings}>Settings</BackLink>
      <PageHeader
        title="Branches"
        description="The places your gym runs."
        actions={
          <Button
            onClick={() => setDialog({ kind: 'new' })}
            leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
          >
            New branch
          </Button>
        }
      />

      <div
        role="search"
        aria-label="Filter branches"
        className={cn(
          'mb-4 grid gap-3 sm:grid-cols-2',
          isFiltered ? 'lg:grid-cols-[2fr_1fr_auto]' : 'lg:grid-cols-[2fr_1fr]',
        )}
      >
        <SearchField
          aria-label="Search by name, code or address"
          placeholder="Search name, code or address"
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
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </Select>
        {isFiltered && (
          <Button variant="tertiary" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
      </div>

      <DataTable
        caption="Branches"
        columns={columns}
        rows={rows.slice(shownPage * PAGE_SIZE, (shownPage + 1) * PAGE_SIZE)}
        getRowId={(b) => b.id}
        getRowLabel={(b) => b.name}
        loading={branches.isPending}
        error={branches.isError ? getErrorMessage(branches.error) : undefined}
        onRetry={() => void branches.refetch()}
        rowActions={(branch) => [
          { label: 'Edit', onSelect: () => setDialog({ kind: 'edit', branch }) },
          branch.active
            ? {
                label: 'Deactivate',
                destructive: true,
                onSelect: () => setDialog({ kind: 'deactivate', branch }),
              }
            : { label: 'Activate', onSelect: () => setActive(branch, true) },
        ]}
        pagination={
          rows.length > PAGE_SIZE
            ? {
                page: shownPage,
                size: PAGE_SIZE,
                totalElements: rows.length,
                onPageChange: setPage,
              }
            : undefined
        }
        emptyState={
          <EmptyState
            icon={MapPin}
            title={isFiltered ? 'No branches match these filters' : 'No branches yet'}
            description={
              isFiltered
                ? 'Try a different search or clear the filters.'
                : 'Add the first place your gym runs.'
            }
          />
        }
      />

      <BranchFormModal
        open={dialog?.kind === 'new' || dialog?.kind === 'edit'}
        branch={dialog?.kind === 'edit' ? dialog.branch : undefined}
        onClose={close}
      />
      {dialog?.kind === 'deactivate' && (
        <ConfirmDialog
          open
          title={`Deactivate ${dialog.branch.name}?`}
          description="It is marked inactive and its records are kept. You can activate it again at any time."
          confirmLabel="Deactivate branch"
          destructive
          loading={update.isPending}
          onCancel={close}
          onConfirm={() => setActive(dialog.branch, false)}
        />
      )}
    </>
  );
}
