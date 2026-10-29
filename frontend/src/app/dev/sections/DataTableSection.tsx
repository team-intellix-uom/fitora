import { useState } from 'react';

import { Pagination } from '@/components/ui';

import { DataTableDemo } from './DataTableDemo';
import { Group, Section, State } from './Section';

function PaginationExample({ start, label }: { start: number; label: string }) {
  const [page, setPage] = useState(start);
  return (
    <Pagination
      page={page}
      size={20}
      totalElements={312}
      onPageChange={setPage}
      label={label}
    />
  );
}

/** Figma 32:43 Data table. The demo doubles as the reference list page. */
export function DataTableSection() {
  return (
    <Section
      id="datatable"
      note="Reference list page: search, filters, sorting, paging, row actions and every state."
    >
      <Group title="DataTable · SearchField · FilterDrawer · ConfirmDialog">
        <DataTableDemo />
      </Group>

      <Group title="Pagination on its own">
        <div className="grid gap-6">
          <State label="First page">
            <PaginationExample start={0} label="First page example" />
          </State>
          <State label="Middle page">
            <PaginationExample start={1} label="Middle page example" />
          </State>
          <State label="Last page">
            <PaginationExample start={15} label="Last page example" />
          </State>
        </div>
      </Group>
    </Section>
  );
}
