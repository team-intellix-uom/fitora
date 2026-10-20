import { UserPlus, UsersRound } from 'lucide-react';
import { useEffect, useState } from 'react';

import { PageHeader } from '@/components/common';
import { Badge, Button, ConfirmDialog, EmptyState, Input, toast } from '@/components/ui';
import { ROLE_LABEL, STAFF_ROLES, isRole, useAuth } from '@/lib/auth';
import { useBranch } from '@/lib/branch';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { formatDateTime } from '@/lib/utils/date';

import { useSetStaffUserActiveMutation, useStaffUsersQuery } from '../api';
import { DataTable, type Column } from '../components/DataTable';
import { Select } from '../components/Select';
import { StaffLoginHistoryModal } from '../components/StaffLoginHistoryModal';
import { StaffUserFormModal } from '../components/StaffUserFormModal';
import { STAFF_STATUS_BADGE, branchNames } from '../staffDisplay';
import { STAFF_STATUSES, type StaffRole, type StaffStatus, type StaffUser } from '../types';
import { useFilterParams } from '../useFilterParams';

const FILTER_KEYS = ['search', 'role', 'branchId', 'status'] as const;
const PAGE_SIZE = 20;

const isStaffRole = (value: string | undefined): value is StaffRole =>
  isRole(value) && (STAFF_ROLES as readonly string[]).includes(value);
const isStaffStatus = (value: string | undefined): value is StaffStatus =>
  (STAFF_STATUSES as readonly (string | undefined)[]).includes(value);

type Dialog =
  | { kind: 'invite' }
  | { kind: 'edit'; user: StaffUser }
  | { kind: 'history'; user: StaffUser }
  | { kind: 'activate' | 'deactivate'; user: StaffUser }
  | null;

export default function StaffUsersPage() {
  const { user: me } = useAuth();
  const { branches } = useBranch();
  const { filters, page, setFilter, setPage, clearFilters, hasFilters } =
    useFilterParams(FILTER_KEYS);
  const [dialog, setDialog] = useState<Dialog>(null);
  const setActive = useSetStaffUserActiveMutation();

  // Search box: type freely, push to the URL once typing pauses.
  const [search, setSearch] = useState(filters.search ?? '');
  const debouncedSearch = useDebounce(search.trim(), 300);
  useEffect(() => {
    if (debouncedSearch !== (filters.search ?? '')) setFilter('search', debouncedSearch);
  }, [debouncedSearch, filters.search, setFilter]);

  const users = useStaffUsersQuery({
    page,
    size: PAGE_SIZE,
    sort: 'fullName,asc',
    search: filters.search,
    role: isStaffRole(filters.role) ? filters.role : undefined,
    branchId: filters.branchId,
    status: isStaffStatus(filters.status) ? filters.status : undefined,
  });

  function confirmStatusChange() {
    if (dialog?.kind !== 'activate' && dialog?.kind !== 'deactivate') return;
    const { user, kind } = dialog;
    // The server refuses this too (CANNOT_DEACTIVATE_SELF); never send it.
    if (kind === 'deactivate' && user.id === me?.id) return;
    setActive.mutate(
      { id: user.id, active: kind === 'activate' },
      {
        onSuccess: (saved) =>
          toast.success(`${saved.fullName} ${kind === 'activate' ? 'activated' : 'deactivated'}`),
        onSettled: () => setDialog(null),
      },
    );
  }

  const columns: Column<StaffUser>[] = [
    {
      id: 'name',
      header: 'Name',
      cell: (u) => (
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-medium text-carbon-900">
            {u.fullName}
            {u.id === me?.id && <Badge variant="neutral">You</Badge>}
          </p>
          <p className="truncate text-xs text-muted">{u.email}</p>
        </div>
      ),
    },
    { id: 'role', header: 'Role', cell: (u) => ROLE_LABEL[u.role] },
    { id: 'branches', header: 'Branches', cell: (u) => branchNames(u.branchIds, branches) },
    {
      id: 'status',
      header: 'Status',
      cell: (u) => (
        <Badge variant={STAFF_STATUS_BADGE[u.status].variant}>
          {STAFF_STATUS_BADGE[u.status].label}
        </Badge>
      ),
    },
    {
      id: 'lastLogin',
      header: 'Last sign-in',
      className: 'whitespace-nowrap',
      cell: (u) => (u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'),
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'text-right',
      cell: (u) => <RowActions user={u} isSelf={u.id === me?.id} onAction={setDialog} />,
    },
  ];

  return (
    <>
      <PageHeader
        title="Staff users"
        description="Invite staff, choose their role and branches, and control their access."
        actions={
          <Button
            leftIcon={<UserPlus aria-hidden="true" className="h-4 w-4" />}
            onClick={() => setDialog({ kind: 'invite' })}
          >
            Invite staff
          </Button>
        }
      />

      <div
        role="search"
        aria-label="Filter staff users"
        className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]"
      >
        <Input
          type="search"
          aria-label="Search by name, email or phone"
          placeholder="Search name, email or phone"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          aria-label="Role"
          value={filters.role ?? ''}
          onChange={(e) => setFilter('role', e.target.value)}
        >
          <option value="">All roles</option>
          {STAFF_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Branch"
          value={filters.branchId ?? ''}
          onChange={(e) => setFilter('branchId', e.target.value)}
        >
          <option value="">All branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Status"
          value={filters.status ?? ''}
          onChange={(e) => setFilter('status', e.target.value)}
        >
          <option value="">All statuses</option>
          {STAFF_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STAFF_STATUS_BADGE[s].label}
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

      <DataTable
        caption="Staff users"
        columns={columns}
        page={users.data}
        getRowId={(u) => u.id}
        isLoading={users.isPending}
        onPageChange={setPage}
        empty={
          <EmptyState
            icon={UsersRound}
            title={hasFilters ? 'No staff users match these filters' : 'No staff users yet'}
            description={
              hasFilters
                ? 'Try a different search or clear the filters.'
                : 'Invite your team to get started.'
            }
          />
        }
      />

      <StaffUserFormModal
        open={dialog?.kind === 'invite' || dialog?.kind === 'edit'}
        staffUser={dialog?.kind === 'edit' ? dialog.user : null}
        onClose={() => setDialog(null)}
      />
      <StaffLoginHistoryModal
        staffUser={dialog?.kind === 'history' ? dialog.user : null}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog?.kind === 'deactivate'}
        title={dialog?.kind === 'deactivate' ? `Deactivate ${dialog.user.fullName}?` : ''}
        description="They will be signed out everywhere and can't sign in until you activate them again."
        confirmLabel="Deactivate"
        destructive
        loading={setActive.isPending}
        onConfirm={confirmStatusChange}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog?.kind === 'activate'}
        title={dialog?.kind === 'activate' ? `Activate ${dialog.user.fullName}?` : ''}
        description="They will be able to sign in again with their existing password."
        confirmLabel="Activate"
        loading={setActive.isPending}
        onConfirm={confirmStatusChange}
        onCancel={() => setDialog(null)}
      />
    </>
  );
}

function RowActions({
  user,
  isSelf,
  onAction,
}: {
  user: StaffUser;
  isSelf: boolean;
  onAction: (dialog: Dialog) => void;
}) {
  const canActivate = user.status === 'INACTIVE';
  return (
    <div className="flex justify-end gap-1">
      <Button
        variant="tertiary"
        size="sm"
        aria-label={`Edit ${user.fullName}`}
        onClick={() => onAction({ kind: 'edit', user })}
      >
        Edit
      </Button>
      <Button
        variant="tertiary"
        size="sm"
        aria-label={`Sign-in history of ${user.fullName}`}
        onClick={() => onAction({ kind: 'history', user })}
      >
        History
      </Button>
      {canActivate ? (
        <Button
          variant="tertiary"
          size="sm"
          aria-label={`Activate ${user.fullName}`}
          onClick={() => onAction({ kind: 'activate', user })}
        >
          Activate
        </Button>
      ) : (
        <Button
          variant="tertiary"
          size="sm"
          aria-label={`Deactivate ${user.fullName}`}
          disabled={isSelf}
          title={isSelf ? "You can't deactivate your own account" : undefined}
          onClick={() => !isSelf && onAction({ kind: 'deactivate', user })}
        >
          Deactivate
        </Button>
      )}
      {isSelf && <span className="sr-only">You can&apos;t deactivate your own account.</span>}
    </div>
  );
}
