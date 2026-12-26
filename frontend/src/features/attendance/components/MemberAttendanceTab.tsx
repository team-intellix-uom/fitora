import { useState } from 'react';

import { Button, FormField, Input } from '@/components/ui';
import type { MemberProfileTabProps } from '@/features/members';

import { useVisitsQuery } from '../api';

import { VisitTable } from './VisitTable';

const PAGE_SIZE = 20;

/**
 * Member profile tab (registered in attendance's profileTab.ts): the member's
 * visits at the selected branch, newest first, with a date range.
 */
export default function MemberAttendanceTab({ memberId }: MemberProfileTabProps) {
  const [page, setPage] = useState(0);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const rangeInvalid = !!from && !!to && from > to;
  const hasFilters = !!from || !!to;
  const visits = useVisitsQuery({
    memberId,
    page,
    size: PAGE_SIZE,
    from: from || undefined,
    // An impossible range would just return 400; ignore `to` until fixed.
    to: rangeInvalid ? undefined : to || undefined,
  });

  function changeDate(set: (value: string) => void, value: string) {
    set(value);
    setPage(0);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        Visits at the selected branch. Times are Sri Lanka time.
      </p>

      <div
        role="search"
        aria-label="Filter member attendance"
        className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
      >
        <FormField label="From">
          <Input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(e) => changeDate(setFrom, e.target.value)}
          />
        </FormField>
        <FormField label="To" error={rangeInvalid ? "'To' must be on or after 'From'" : undefined}>
          <Input
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => changeDate(setTo, e.target.value)}
          />
        </FormField>
        {hasFilters && (
          <Button
            variant="tertiary"
            onClick={() => {
              setFrom('');
              setTo('');
              setPage(0);
            }}
          >
            Clear filters
          </Button>
        )}
      </div>

      <VisitTable
        caption="Member attendance"
        showMember={false}
        page={visits.data}
        isLoading={visits.isPending}
        isError={visits.isError}
        onRetry={() => void visits.refetch()}
        onPageChange={setPage}
        emptyTitle={hasFilters ? 'No visits match these dates' : 'No visits recorded yet'}
        emptyDescription={hasFilters ? 'Try a wider date range or clear the filters.' : undefined}
      />
    </div>
  );
}
