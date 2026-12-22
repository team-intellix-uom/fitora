import { ClipboardList } from 'lucide-react';

import { Badge, DataTable, EmptyState, type DataTableColumn } from '@/components/ui';
import type { PageResponse } from '@/lib/api/types';
import { formatDate } from '@/lib/utils/date';

import { formatTime } from '../dates';
import type { CheckInMethod, Visit } from '../types';

export const METHOD_LABEL: Record<CheckInMethod, string> = {
  QR: 'QR scan',
  MANUAL: 'Manual',
};

function minutesBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 60_000);
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
}

interface VisitTableProps {
  caption: string;
  page: PageResponse<Visit> | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  /** Hide on a single member's history. */
  showMember?: boolean;
  emptyTitle: string;
  emptyDescription?: string;
}

export function VisitTable({
  caption,
  page,
  isLoading,
  isError,
  onRetry,
  onPageChange,
  showMember = true,
  emptyTitle,
  emptyDescription,
}: VisitTableProps) {
  const columns: DataTableColumn<Visit>[] = [
    ...(showMember
      ? [
          {
            id: 'member',
            header: 'Member',
            cell: (v: Visit) => (
              <div className="min-w-0">
                <p className="font-medium text-carbon-900">{v.member.fullName}</p>
                <p className="text-xs text-muted">{v.member.memberNumber}</p>
              </div>
            ),
          },
        ]
      : []),
    {
      id: 'date',
      header: 'Date',
      className: 'whitespace-nowrap',
      cell: (v) => formatDate(v.checkedInAt),
    },
    { id: 'in', header: 'In', cell: (v) => formatTime(v.checkedInAt) },
    {
      id: 'out',
      header: 'Out',
      cell: (v) =>
        v.checkedOutAt ? formatTime(v.checkedOutAt) : <Badge variant="active">In the gym</Badge>,
    },
    {
      id: 'duration',
      header: 'Duration',
      className: 'whitespace-nowrap',
      cell: (v) =>
        v.checkedOutAt ? formatDuration(minutesBetween(v.checkedInAt, v.checkedOutAt)) : '—',
    },
    { id: 'method', header: 'Method', cell: (v) => METHOD_LABEL[v.method] },
    { id: 'branch', header: 'Branch', cell: (v) => v.branchName },
  ];

  return (
    <DataTable
      caption={caption}
      columns={columns}
      rows={page?.content}
      getRowId={(v) => v.id}
      loading={isLoading}
      pagination={
        page && {
          page: page.page,
          size: page.size,
          totalElements: page.totalElements,
          onPageChange,
        }
      }
      // Only without data: a failed refetch keeps the previous page on screen.
      error={isError && !page ? 'Check your connection and try again.' : undefined}
      onRetry={onRetry}
      emptyState={
        <EmptyState
          icon={ClipboardList}
          title={emptyTitle}
          description={emptyDescription}
          className="border-0 p-0"
        />
      }
    />
  );
}
