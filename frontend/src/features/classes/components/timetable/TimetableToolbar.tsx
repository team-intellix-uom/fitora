import { ChevronLeft, ChevronRight } from 'lucide-react';

import { Button, FormField, Select } from '@/components/ui';
import { formatDate } from '@/lib/utils/date';

import { MAX_PAGE_SIZE, useClassTypesQuery, useInstructorsQuery, useRoomsQuery } from '../../api';
import { addDays } from '../../lib/dates';

import type { TimetableFilter, TimetableParams } from './useTimetableParams';

// Inactive types and rooms stay selectable: their existing classes are still listed.
const ALL = { size: MAX_PAGE_SIZE };

/** Week navigation and the type / instructor / room filters. */
export function TimetableToolbar({ params }: { params: TimetableParams }) {
  const types = useClassTypesQuery(ALL);
  const instructors = useInstructorsQuery();
  const rooms = useRoomsQuery(ALL);

  const selects: {
    key: TimetableFilter;
    label: string;
    all: string;
    options: { id: string; name: string }[];
  }[] = [
    {
      key: 'type',
      label: 'Class type',
      all: 'All class types',
      options: types.data?.content ?? [],
    },
    {
      key: 'instructor',
      label: 'Instructor',
      all: 'All instructors',
      options: (instructors.data ?? []).map((i) => ({ id: i.id, name: i.fullName })),
    },
    { key: 'room', label: 'Room', all: 'All rooms', options: rooms.data?.content ?? [] },
  ];

  return (
    <div className="mb-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          onClick={params.previousWeek}
          leftIcon={<ChevronLeft aria-hidden="true" className="h-4 w-4" />}
        >
          Previous
        </Button>
        <Button variant="secondary" onClick={params.thisWeek} disabled={params.isCurrentWeek}>
          This week
        </Button>
        <Button variant="secondary" onClick={params.nextWeek}>
          Next
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </Button>
        <p aria-live="polite" className="text-body font-semibold text-carbon-900 sm:ml-2">
          {formatDate(params.monday)} – {formatDate(addDays(params.monday, 6))}
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        {selects.map(({ key, label, all, options }) => (
          <FormField key={key} label={label} className="sm:w-52">
            <Select
              value={params.filters[key]}
              onChange={(e) => params.setFilter(key, e.target.value)}
            >
              <option value="">{all}</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          </FormField>
        ))}
        {params.filtered && (
          <Button variant="tertiary" onClick={params.clearFilters}>
            Clear all
          </Button>
        )}
      </div>
    </div>
  );
}
