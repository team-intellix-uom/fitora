import { Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { DataTable, EmptyState, type DataTableColumn } from '@/components/ui';
import { memberProfilePath, type MemberSummary } from '@/features/members';
import { getErrorMessage } from '@/lib/api/errors';
import type { UUID } from '@/lib/api/types';

import { useAssignedMembersQuery } from '../api';

const fullName = (m: MemberSummary) => `${m.firstName} ${m.lastName}`;

const COLUMNS: DataTableColumn<MemberSummary>[] = [
  {
    id: 'member',
    header: 'Member',
    cell: (m) => (
      <div>
        <Link
          to={memberProfilePath(m.id)}
          className="font-medium text-brand-primary-hover hover:underline"
        >
          {fullName(m)}
        </Link>
        <p className="text-xs text-muted">{m.memberNumber}</p>
      </div>
    ),
  },
  { id: 'phone', header: 'Phone', hideBelow: 'sm', cell: (m) => m.phone ?? '—' },
  { id: 'branch', header: 'Home branch', hideBelow: 'md', cell: (m) => m.homeBranchName },
];

/** Members whose assigned trainer is this trainer (members API). */
export function AssignedMembers({ trainerId }: { trainerId: UUID }) {
  const [page, setPage] = useState(0);
  const query = useAssignedMembersQuery(trainerId, page);
  return (
    <DataTable
      caption="Assigned members"
      showCaption
      columns={COLUMNS}
      rows={query.data?.content}
      getRowId={(m) => m.id}
      loading={query.isPending}
      skeletonRows={3}
      error={query.isError ? getErrorMessage(query.error) : undefined}
      onRetry={() => void query.refetch()}
      emptyState={
        <EmptyState
          icon={Users}
          title="No assigned members"
          description="Assign this trainer from a member's profile."
        />
      }
      pagination={
        query.data && query.data.totalPages > 1
          ? {
              page: query.data.page,
              size: query.data.size,
              totalElements: query.data.totalElements,
              onPageChange: setPage,
            }
          : undefined
      }
    />
  );
}
