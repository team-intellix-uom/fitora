import { GitBranch, Plus } from 'lucide-react';
import { useState } from 'react';

import { PageHeader } from '@/components/common';
import { Badge, Button, ConfirmDialog, EmptyState, Input, toast } from '@/components/ui';
import type { PageResponse } from '@/lib/api/types';

import { useBranchesQuery, useUpdateBranchMutation } from '../api';
import { BranchFormModal } from '../components/BranchFormModal';
import { DataTable, type Column } from '../components/DataTable';
import { Select } from '../components/Select';
import type { Branch } from '../types';
import { useFilterParams } from '../useFilterParams';

const FILTER_KEYS = ['search', 'status'] as const;
const PAGE_SIZE = 10;

/** GET /branches is not paged (a gym has a handful); search and paging happen here. */
function toPage(rows: Branch[], page: number): PageResponse<Branch> {
  const totalPages = Math.ceil(rows.length / PAGE_SIZE);
  const current = Math.min(page, Math.max(totalPages - 1, 0));
  return {
    content: rows.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE),
    page: current,
    size: PAGE_SIZE,
    totalElements: rows.length,
    totalPages,
  };
}

function matches(branch: Branch, search: string | undefined, status: string | undefined) {
  if (status === 'ACTIVE' && !branch.active) return false;
  if (status === 'INACTIVE' && branch.active) return false;
  if (!search) return true;
  const q = search.toLowerCase();
  return [branch.name, branch.code, branch.address].some((v) => v.toLowerCase().includes(q));
}

export default function BranchesPage() {
  const branches = useBranchesQuery();
  const update = useUpdateBranchMutation();
  const { filters, page, setFilter, setPage, clearFilters, hasFilters } =
    useFilterParams(FILTER_KEYS);
  // null = closed, 'new' = add, otherwise the branch being edited.
  const [editing, setEditing] = useState<Branch | 'new' | null>(null);
  const [deactivating, setDeactivating] = useState<Branch | null>(null);

  const rows = branches.data?.filter((b) => matches(b, filters.search, filters.status));

  const setActive = (branch: Branch, active: boolean) =>
    update.mutate(
      { id: branch.id, body: { active } },
      {
        onSuccess: (saved) => {
          toast.success(`${saved.name} ${active ? 'activated' : 'deactivated'}`);
          setDeactivating(null);
        },
        onError: () => setDeactivating(null),
      },
    );

  const columns: Column<Branch>[] = [
    {
      id: 'name',
      header: 'Branch',
      cell: (b) => (
        <div className="min-w-0">
          <p className="font-medium text-carbon-900">{b.name}</p>
          <p className="font-mono text-xs text-muted">{b.code}</p>
        </div>
      ),
    },
    { id: 'address', header: 'Address', cell: (b) => b.address },
    {
      id: 'contact',
      header: 'Contact',
      className: 'whitespace-nowrap',
      cell: (b) => (
        <>
          <p>{b.phone}</p>
          {b.email && <p className="text-xs text-muted">{b.email}</p>}
        </>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (b) => (
        <Badge variant={b.active ? 'active' : 'neutral'}>{b.active ? 'Active' : 'Inactive'}</Badge>
      ),
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'whitespace-nowrap text-right',
      cell: (b) => (
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            variant="secondary"
            aria-label={`Edit ${b.name}`}
            onClick={() => setEditing(b)}
          >
            Edit
          </Button>
          {b.active ? (
            <Button
              size="sm"
              variant="tertiary"
              aria-label={`Deactivate ${b.name}`}
              onClick={() => setDeactivating(b)}
            >
              Deactivate
            </Button>
          ) : (
            <Button
              size="sm"
              variant="tertiary"
              aria-label={`Activate ${b.name}`}
              disabled={update.isPending}
              onClick={() => setActive(b, true)}
            >
              Activate
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Branches"
        description="Locations of your gym. Staff and members belong to a branch."
        actions={
          <Button
            leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
            onClick={() => setEditing('new')}
          >
            Add branch
          </Button>
        }
      />

      <div
        role="search"
        aria-label="Filter branches"
        className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_auto]"
      >
        <Input
          type="search"
          aria-label="Search by name, code or address"
          placeholder="Search name, code or address"
          value={filters.search ?? ''}
          onChange={(e) => setFilter('search', e.target.value)}
        />
        <Select
          aria-label="Status"
          value={filters.status ?? ''}
          onChange={(e) => setFilter('status', e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </Select>
        {hasFilters && (
          <Button variant="tertiary" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
      </div>

      {branches.isError ? (
        <EmptyState
          icon={GitBranch}
          title="Branches could not be loaded"
          description="Check your connection and try again."
          action={
            <Button variant="secondary" onClick={() => void branches.refetch()}>
              Try again
            </Button>
          }
        />
      ) : (
        <DataTable
          caption="Branches"
          columns={columns}
          page={rows && toPage(rows, page)}
          getRowId={(b) => b.id}
          isLoading={branches.isPending}
          onPageChange={setPage}
          empty={
            <EmptyState
              icon={GitBranch}
              title={hasFilters ? 'No branches match these filters' : 'No branches yet'}
              description={
                hasFilters
                  ? 'Try a different search or clear the filters.'
                  : 'Add your first branch to get started.'
              }
            />
          }
        />
      )}

      <BranchFormModal
        open={editing !== null}
        branch={editing === 'new' ? null : editing}
        onClose={() => setEditing(null)}
      />

      <ConfirmDialog
        open={!!deactivating}
        title={`Deactivate ${deactivating?.name ?? 'branch'}?`}
        description="Staff can no longer switch to this branch. Its members and history are kept, and you can activate it again later."
        confirmLabel="Deactivate"
        destructive
        loading={update.isPending}
        onConfirm={() => deactivating && setActive(deactivating, false)}
        onCancel={() => setDeactivating(null)}
      />
    </>
  );
}
