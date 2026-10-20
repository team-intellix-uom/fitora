import { ScrollText } from 'lucide-react';
import { useState } from 'react';

import { PageHeader } from '@/components/common';
import { Button, EmptyState, FormField, Input } from '@/components/ui';
import { formatDateTime } from '@/lib/utils/date';

import { useAuditLogsQuery, useStaffUsersQuery } from '../api';
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES, humanize } from '../auditDisplay';
import { AuditLogDetailsModal } from '../components/AuditLogDetailsModal';
import { DataTable, type Column } from '../components/DataTable';
import { Select } from '../components/Select';
import type { AuditLogEntry } from '../types';
import { useFilterParams } from '../useFilterParams';

const FILTER_KEYS = ['from', 'to', 'userId', 'action', 'entityType'] as const;
const PAGE_SIZE = 25;
/** Enough for the user filter of any single gym. */
const ALL_STAFF = { page: 0, size: 100, sort: 'fullName,asc' };

export default function AuditLogPage() {
  const { filters, page, setFilter, setPage, clearFilters, hasFilters } =
    useFilterParams(FILTER_KEYS);
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);
  const staff = useStaffUsersQuery(ALL_STAFF);

  const rangeInvalid = !!filters.from && !!filters.to && filters.from > filters.to;
  const logs = useAuditLogsQuery({
    page,
    size: PAGE_SIZE,
    ...filters,
    // An impossible range would just return nothing; ignore `to` until fixed.
    to: rangeInvalid ? undefined : filters.to,
  });

  const columns: Column<AuditLogEntry>[] = [
    {
      id: 'at',
      header: 'When',
      className: 'whitespace-nowrap',
      cell: (e) => formatDateTime(e.at),
    },
    {
      id: 'user',
      header: 'User',
      cell: (e) => e.userName ?? <span className="text-muted">System</span>,
    },
    { id: 'action', header: 'Action', cell: (e) => humanize(e.action) },
    { id: 'entity', header: 'Entity', cell: (e) => humanize(e.entityType) },
    {
      id: 'ip',
      header: 'IP address',
      cell: (e) => <span className="font-mono text-xs">{e.ip ?? '—'}</span>,
    },
    {
      id: 'details',
      header: <span className="sr-only">Details</span>,
      className: 'text-right',
      cell: (e) => (
        <Button
          variant="tertiary"
          size="sm"
          aria-label={`View details of ${humanize(e.action)} at ${formatDateTime(e.at)}`}
          onClick={() => setSelected(e)}
        >
          View
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Who did what in your gym's Fitora account. Times are Sri Lanka time."
      />

      <div
        role="search"
        aria-label="Filter audit log"
        className="mb-4 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.5fr_1.5fr_1fr_auto]"
      >
        <FormField label="From">
          <Input
            type="date"
            value={filters.from ?? ''}
            max={filters.to}
            onChange={(e) => setFilter('from', e.target.value)}
          />
        </FormField>
        <FormField label="To" error={rangeInvalid ? "'To' must be on or after 'From'" : undefined}>
          <Input
            type="date"
            value={filters.to ?? ''}
            min={filters.from}
            onChange={(e) => setFilter('to', e.target.value)}
          />
        </FormField>
        <FormField label="User">
          <Select
            value={filters.userId ?? ''}
            onChange={(e) => setFilter('userId', e.target.value)}
          >
            <option value="">All users</option>
            {staff.data?.content.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Action">
          <Select
            value={filters.action ?? ''}
            onChange={(e) => setFilter('action', e.target.value)}
          >
            <option value="">All actions</option>
            {AUDIT_ACTIONS.map((a) => (
              <option key={a} value={a}>
                {humanize(a)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Entity">
          <Select
            value={filters.entityType ?? ''}
            onChange={(e) => setFilter('entityType', e.target.value)}
          >
            <option value="">All entities</option>
            {AUDIT_ENTITY_TYPES.map((t) => (
              <option key={t} value={t}>
                {humanize(t)}
              </option>
            ))}
          </Select>
        </FormField>
        {hasFilters && (
          <Button variant="tertiary" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
      </div>

      <DataTable
        caption="Audit log"
        columns={columns}
        page={logs.data}
        getRowId={(e) => e.id}
        isLoading={logs.isPending}
        onPageChange={setPage}
        empty={
          <EmptyState
            icon={ScrollText}
            title={hasFilters ? 'No entries match these filters' : 'No activity recorded yet'}
            description={hasFilters ? 'Try a wider date range or clear the filters.' : undefined}
          />
        }
      />

      <AuditLogDetailsModal entry={selected} onClose={() => setSelected(null)} />
    </>
  );
}
