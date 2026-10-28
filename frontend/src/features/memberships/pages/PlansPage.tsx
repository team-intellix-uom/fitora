import { BadgeCheck, Plus, SearchX } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  FilterButton,
  FilterDrawer,
  FormField,
  Pagination,
  SearchField,
  Select,
  SkeletonCard,
  toast,
} from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';
import { useBranch } from '@/lib/branch';
import { useDebounce } from '@/lib/hooks/useDebounce';

import { usePlanCategoriesQuery, usePlansQuery, useSetPlanArchivedMutation } from '../api';
import { PlanCard } from '../components/PlanCard';
import { PlanDrawer } from '../components/PlanDrawer';
import { PLAN_STATUS_LABEL } from '../labels';
import { featureMeta } from '../meta';
import { PLAN_STATUSES, type MembershipPlan, type PlanListParams } from '../types';

export const PLANS_PAGE_SIZE = 12;

type StatusFilter = PlanListParams['status'];
const STATUS_FILTERS = [...PLAN_STATUSES, 'ALL'] as const;

function readParams(sp: URLSearchParams): PlanListParams {
  const status = sp.get('status');
  const page = Number.parseInt(sp.get('page') ?? '0', 10);
  return {
    search: sp.get('search') || undefined,
    categoryId: sp.get('categoryId') || undefined,
    status: (STATUS_FILTERS as readonly string[]).includes(status ?? '')
      ? (status as StatusFilter)
      : 'ACTIVE',
    page: Number.isFinite(page) && page > 0 ? page : 0,
    size: PLANS_PAGE_SIZE,
  };
}

/** Membership plans grouped by category (OWNER). docs/api/memberships.md#plans. */
export default function PlansPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const params = readParams(searchParams);
  const query = usePlansQuery(params);
  const categories = usePlanCategoriesQuery();
  const archive = useSetPlanArchivedMutation();
  const { branches } = useBranch();

  const [drawer, setDrawer] = useState<{ open: boolean; plan: MembershipPlan | null }>({
    open: false,
    plan: null,
  });
  const [confirming, setConfirming] = useState<MembershipPlan | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draft, setDraft] = useState({ categoryId: '', status: 'ACTIVE' });

  const update = (changes: Record<string, string | null>, resetPage = true) =>
    setSearchParams(
      (sp) => {
        const next = new URLSearchParams(sp);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (resetPage) next.delete('page');
        return next;
      },
      { replace: true },
    );

  // Search is typed locally and pushed to the URL once the user pauses.
  const [search, setSearch] = useState(params.search ?? '');
  const debouncedSearch = useDebounce(search, 300);
  useEffect(() => {
    setSearchParams(
      (sp) => {
        const value = debouncedSearch.trim();
        if ((sp.get('search') ?? '') === value) return sp;
        const next = new URLSearchParams(sp);
        if (value) next.set('search', value);
        else next.delete('search');
        next.delete('page');
        return next;
      },
      { replace: true },
    );
  }, [debouncedSearch, setSearchParams]);

  const activeFilterCount =
    (params.categoryId ? 1 : 0) + (params.status && params.status !== 'ACTIVE' ? 1 : 0);
  const filtered = activeFilterCount > 0 || !!params.search;

  const branchName = (id: string) => branches.find((b) => b.id === id)?.name ?? 'Unknown branch';

  // Groups keep the server's order (category, then name).
  const groups = useMemo(() => {
    const map = new Map<string, MembershipPlan[]>();
    for (const plan of query.data?.content ?? []) {
      map.set(plan.categoryName, [...(map.get(plan.categoryName) ?? []), plan]);
    }
    return [...map];
  }, [query.data]);

  function openFilters() {
    setDraft({ categoryId: params.categoryId ?? '', status: params.status ?? 'ACTIVE' });
    setFiltersOpen(true);
  }

  function clearAll() {
    setSearch('');
    setSearchParams(new URLSearchParams(), { replace: true });
  }

  function confirmToggle() {
    if (!confirming) return;
    const archived = confirming.status === 'ACTIVE';
    archive.mutate(
      { id: confirming.id, archived },
      {
        onSuccess: (plan) => {
          toast.success(archived ? `${plan.name} archived` : `${plan.name} restored`);
          setConfirming(null);
        },
        onError: () => setConfirming(null),
      },
    );
  }

  return (
    <>
      <PageHeader
        title="Membership plans"
        eyebrow={`Module ${featureMeta.module} · ${featureMeta.name}`}
        description="What the gym sells: price, duration, freezing and where each plan is valid."
        actions={
          <Button
            leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
            onClick={() => setDrawer({ open: true, plan: null })}
            disabled={!categories.data?.length}
          >
            New plan
          </Button>
        }
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="sm:max-w-sm sm:flex-1">
          <SearchField
            aria-label="Search plans"
            placeholder="Search plans by name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
          />
        </div>
        <FilterButton activeCount={activeFilterCount} onClick={openFilters} />
        {filtered && (
          <Button variant="tertiary" onClick={clearAll}>
            Clear all
          </Button>
        )}
      </div>

      <FilterDrawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filter plans"
        onApply={() => {
          update({
            categoryId: draft.categoryId || null,
            status: draft.status === 'ACTIVE' ? null : draft.status,
          });
          setFiltersOpen(false);
        }}
        onReset={() => setDraft({ categoryId: '', status: 'ACTIVE' })}
      >
        <FormField label="Category">
          <Select
            value={draft.categoryId}
            onChange={(e) => setDraft((d) => ({ ...d, categoryId: e.target.value }))}
          >
            <option value="">All categories</option>
            {categories.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Status">
          <Select
            value={draft.status}
            onChange={(e) => setDraft((d) => ({ ...d, status: e.target.value }))}
          >
            {PLAN_STATUSES.map((s) => (
              <option key={s} value={s}>
                {PLAN_STATUS_LABEL[s]}
              </option>
            ))}
            <option value="ALL">All plans</option>
          </Select>
        </FormField>
      </FilterDrawer>

      {query.isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading plans">
          {Array.from({ length: 3 }, (_, i) => (
            <SkeletonCard key={i} title="Loading plan…" rows={4} />
          ))}
        </div>
      ) : query.isError ? (
        <EmptyState
          title="Plans could not be loaded"
          description={getErrorMessage(query.error)}
          action={
            <Button variant="secondary" onClick={() => void query.refetch()}>
              Try again
            </Button>
          }
        />
      ) : !query.data.content.length ? (
        filtered ? (
          <EmptyState
            icon={SearchX}
            title="No plans match"
            description="Try another name or clear the filters."
            action={
              <Button variant="secondary" onClick={clearAll}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={BadgeCheck}
            title="No plans yet"
            description="Create the first plan so reception can sell memberships."
            action={<Button onClick={() => setDrawer({ open: true, plan: null })}>New plan</Button>}
          />
        )
      ) : (
        <>
          <div className="flex flex-col gap-8" aria-busy={query.isFetching || undefined}>
            {groups.map(([category, plans], index) => (
              <section key={category} aria-labelledby={`plan-category-${index}`}>
                <h2
                  id={`plan-category-${index}`}
                  className="mb-3 text-section font-semibold text-carbon-900"
                >
                  {category}
                </h2>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {plans.map((plan) => (
                    <PlanCard
                      key={plan.id}
                      plan={plan}
                      branchName={branchName}
                      onEdit={(p) => setDrawer({ open: true, plan: p })}
                      onToggleArchived={setConfirming}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
          <Pagination
            className="mt-6"
            label="Plans pages"
            page={query.data.page}
            size={query.data.size}
            totalElements={query.data.totalElements}
            onPageChange={(page) => update({ page: page ? String(page) : null }, false)}
          />
        </>
      )}

      <PlanDrawer
        open={drawer.open}
        plan={drawer.plan}
        categories={categories.data ?? []}
        defaultCategoryId={params.categoryId}
        onClose={() => setDrawer((d) => ({ ...d, open: false }))}
      />

      <ConfirmDialog
        open={!!confirming}
        title={
          confirming?.status === 'ACTIVE'
            ? `Archive ${confirming.name}?`
            : `Restore ${confirming?.name ?? 'plan'}?`
        }
        description={
          confirming?.status === 'ACTIVE'
            ? 'It will no longer be sold or renewed. Members who already have it keep it until it ends.'
            : 'It can be sold and renewed again.'
        }
        confirmLabel={confirming?.status === 'ACTIVE' ? 'Archive plan' : 'Restore plan'}
        destructive={confirming?.status === 'ACTIVE'}
        loading={archive.isPending}
        onConfirm={confirmToggle}
        onCancel={() => setConfirming(null)}
      />
    </>
  );
}
