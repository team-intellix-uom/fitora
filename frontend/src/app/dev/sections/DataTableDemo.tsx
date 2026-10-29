import { Pencil, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';

import {
  Badge,
  Checkbox,
  ConfirmDialog,
  DataTable,
  FilterButton,
  FilterDrawer,
  FormField,
  SearchField,
  Select,
  Switch,
  toast,
  type BadgeVariant,
  type DataTableColumn,
  type SortState,
} from '@/components/ui';
import { useDebounce } from '@/lib/hooks/useDebounce';

interface DemoMember {
  id: string;
  name: string;
  plan: 'Premium' | 'Standard' | 'Day pass';
  status: 'Active' | 'Expiring' | 'Expired';
  branch: 'Colombo' | 'Nugegoda';
}

const STATUS_BADGE: Record<DemoMember['status'], BadgeVariant> = {
  Active: 'active',
  Expiring: 'pending',
  Expired: 'expired',
};

const FIRST = ['Sarah', 'Mike', 'Nimali', 'Kasun', 'Ana', 'Jordan', 'Dilani', 'Ravi', 'Priya'];
const LAST = ['Johnson', 'Wilson', 'Perera', 'Silva', 'Carter', 'Lee', 'Fernando'];
const PLANS: DemoMember['plan'][] = ['Premium', 'Standard', 'Day pass'];
const STATUSES: DemoMember['status'][] = ['Active', 'Active', 'Expiring', 'Expired'];

const SEED: DemoMember[] = Array.from({ length: 47 }, (_, i) => ({
  id: String(i + 1),
  name: `${FIRST[i % FIRST.length]} ${LAST[(i * 3) % LAST.length]}`,
  plan: PLANS[i % PLANS.length]!,
  status: STATUSES[(i * 5) % STATUSES.length]!,
  branch: i % 3 === 0 ? 'Nugegoda' : 'Colombo',
}));

type Mode = 'data' | 'loading' | 'empty' | 'error';

/**
 * Reference list page: search + filters + sortable, paged DataTable with row actions,
 * a destructive action confirmed through ConfirmDialog, and toggles for every state.
 */
export function DataTableDemo() {
  const [members, setMembers] = useState(SEED);
  const [mode, setMode] = useState<Mode>('data');
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 250);
  const [sort, setSort] = useState<SortState>({ id: 'name', direction: 'asc' });
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [status, setStatus] = useState<'all' | DemoMember['status']>('all');
  const [draftStatus, setDraftStatus] = useState(status);
  const [nugegodaOnly, setNugegodaOnly] = useState(false);
  const [draftNugegoda, setDraftNugegoda] = useState(nugegodaOnly);
  const [toDelete, setToDelete] = useState<DemoMember | null>(null);

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const rows = members.filter(
      (m) =>
        (!q || m.name.toLowerCase().includes(q)) &&
        (status === 'all' || m.status === status) &&
        (!nugegodaOnly || m.branch === 'Nugegoda'),
    );
    const key = sort.id as keyof DemoMember;
    return [...rows].sort(
      (a, b) => a[key].localeCompare(b[key]) * (sort.direction === 'asc' ? 1 : -1),
    );
  }, [members, debouncedQuery, status, nugegodaOnly, sort]);

  const pageRows = filtered.slice(page * size, (page + 1) * size);
  const activeFilters = (status !== 'all' ? 1 : 0) + (nugegodaOnly ? 1 : 0);

  const columns: DataTableColumn<DemoMember>[] = [
    { id: 'name', header: 'Name', cell: (m) => m.name, sortable: true },
    { id: 'plan', header: 'Plan', cell: (m) => m.plan, sortable: true, hideBelow: 'sm' },
    { id: 'branch', header: 'Branch', cell: (m) => m.branch, sortable: true, hideBelow: 'lg' },
    {
      id: 'status',
      header: 'Status',
      cell: (m) => <Badge variant={STATUS_BADGE[m.status]}>{m.status}</Badge>,
      sortable: true,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-wrap items-center gap-4 text-body">
        <legend className="sr-only">Demo state</legend>
        {(['data', 'loading', 'empty', 'error'] as const).map((m) => (
          <label key={m} className="flex items-center gap-1.5">
            <input
              type="radio"
              name="datatable-mode"
              checked={mode === m}
              onChange={() => setMode(m)}
              className="accent-brand-primary"
            />
            {m}
          </label>
        ))}
      </fieldset>

      <DataTable
        caption="Member records"
        showCaption
        columns={columns}
        rows={mode === 'empty' ? [] : mode === 'data' ? pageRows : undefined}
        getRowId={(m) => m.id}
        getRowLabel={(m) => m.name}
        loading={mode === 'loading'}
        error={mode === 'error' ? 'The server did not respond (demo).' : undefined}
        onRetry={() => setMode('data')}
        sort={sort}
        onSortChange={(next) => {
          setSort(next);
          setPage(0);
        }}
        pagination={{
          page,
          size,
          totalElements: mode === 'data' ? filtered.length : 0,
          onPageChange: setPage,
          onSizeChange: (next) => {
            setSize(next);
            setPage(0);
          },
        }}
        rowActions={(m) => [
          { label: 'Edit', icon: Pencil, onSelect: () => toast.info(`Edit ${m.name}`) },
          { label: 'Delete', icon: Trash2, destructive: true, onSelect: () => setToDelete(m) },
        ]}
        toolbar={
          <>
            <div className="w-full sm:max-w-xs">
              <SearchField
                aria-label="Search members"
                placeholder="Search members…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
                onClear={() => setQuery('')}
              />
            </div>
            <FilterButton
              activeCount={activeFilters}
              onClick={() => {
                setDraftStatus(status);
                setDraftNugegoda(nugegodaOnly);
                setFiltersOpen(true);
              }}
            />
          </>
        }
      />

      <FilterDrawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        onApply={() => {
          setStatus(draftStatus);
          setNugegodaOnly(draftNugegoda);
          setPage(0);
          setFiltersOpen(false);
        }}
        onReset={() => {
          setDraftStatus('all');
          setDraftNugegoda(false);
        }}
      >
        <FormField label="Status">
          <Select
            value={draftStatus}
            onChange={(e) => setDraftStatus(e.target.value as typeof draftStatus)}
          >
            <option value="all">All statuses</option>
            <option value="Active">Active</option>
            <option value="Expiring">Expiring</option>
            <option value="Expired">Expired</option>
          </Select>
        </FormField>
        <Switch
          label="Nugegoda branch only"
          checked={draftNugegoda}
          onCheckedChange={setDraftNugegoda}
        />
        <Checkbox label="Include archived (demo, no effect)" />
      </FilterDrawer>

      <ConfirmDialog
        open={toDelete !== null}
        title={`Delete ${toDelete?.name ?? 'member'}?`}
        description="This removes the member from this demo table. It cannot be undone."
        confirmLabel="Delete"
        destructive
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          setMembers((all) => all.filter((m) => m.id !== toDelete?.id));
          toast.success(`${toDelete?.name ?? 'Member'} deleted`);
          setToDelete(null);
        }}
      />
    </div>
  );
}
