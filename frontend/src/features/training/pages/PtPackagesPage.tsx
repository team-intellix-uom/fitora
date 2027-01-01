import { Package, Plus, SearchX, ShoppingCart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import {
  Button,
  buttonVariants,
  ConfirmDialog,
  EmptyState,
  FormField,
  Pagination,
  SearchField,
  Select,
  SkeletonCard,
  toast,
} from '@/components/ui';
import { getErrorMessage, isApiError } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { formatNumber } from '@/lib/utils/format';

import {
  useDeletePtPackageMutation,
  usePtPackagesQuery,
  useSetPtPackageArchivedMutation,
} from '../api';
import { PtPackageCard } from '../components/PtPackageCard';
import { PtPackageDrawer } from '../components/PtPackageDrawer';
import { featureMeta } from '../meta';
import { TRAINING_PATHS } from '../paths';
import { packagePermissions } from '../permissions';
import { TRAINING_ERROR_CODES, type PtPackage, type PtPackageListParams } from '../types';

export const PT_PACKAGES_PAGE_SIZE = 12;

/** URL value -> the API's `active` query. Active is the default (no URL value). */
const STATUS_FILTERS = { archived: false, all: 'ALL' } as const;
type StatusFilter = keyof typeof STATUS_FILTERS;

interface Filters {
  search?: string;
  status?: StatusFilter;
  page: number;
}

function readFilters(sp: URLSearchParams): Filters {
  const status = sp.get('status');
  const page = Number.parseInt(sp.get('page') ?? '0', 10);
  return {
    search: sp.get('search') || undefined,
    status: status === 'archived' || status === 'all' ? status : undefined,
    page: Number.isFinite(page) && page > 0 ? page : 0,
  };
}

/** /app/trainers/packages: the PT packages the gym sells. docs/api/training.md#packages. */
export default function PtPackagesPage() {
  const { user } = useAuth();
  const permissions = packagePermissions(user);
  const { canManage, canSell } = permissions;
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readFilters(searchParams);
  const params: PtPackageListParams = {
    search: filters.search,
    active: filters.status ? STATUS_FILTERS[filters.status] : true,
    page: filters.page,
    size: PT_PACKAGES_PAGE_SIZE,
  };
  const query = usePtPackagesQuery(params);
  const archive = useSetPtPackageArchivedMutation();
  const remove = useDeletePtPackageMutation();

  const [drawer, setDrawer] = useState<{ open: boolean; pkg: PtPackage | null }>({
    open: false,
    pkg: null,
  });
  const [archiving, setArchiving] = useState<PtPackage | null>(null);
  const [deleting, setDeleting] = useState<PtPackage | null>(null);

  const update = (changes: Record<string, string | null>) =>
    setSearchParams(
      (sp) => {
        const next = new URLSearchParams(sp);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (!('page' in changes)) next.delete('page');
        return next;
      },
      { replace: true },
    );

  // Search is typed locally and pushed to the URL once the user pauses.
  const [search, setSearch] = useState(filters.search ?? '');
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

  const filtered = !!filters.search || !!filters.status;

  function clear() {
    setSearch('');
    setSearchParams(new URLSearchParams(), { replace: true });
  }

  function confirmArchive() {
    if (!archiving) return;
    const archived = archiving.active;
    archive.mutate(
      { id: archiving.id, archived },
      {
        onSuccess: (pkg) => {
          toast.success(archived ? `${pkg.name} archived` : `${pkg.name} restored`);
          setArchiving(null);
        },
        onError: () => setArchiving(null),
      },
    );
  }

  function confirmDelete() {
    if (!deleting) return;
    const { name } = deleting;
    remove.mutate(deleting.id, {
      onSuccess: () => {
        toast.success(`${name} deleted`);
        setDeleting(null);
      },
      onError: (error) => {
        setDeleting(null);
        toast.error(
          isApiError(error) && error.code === TRAINING_ERROR_CODES.packageInUse
            ? `${name} has been sold, so it can't be deleted. Archive it instead.`
            : getErrorMessage(error),
        );
      },
    });
  }

  const total = query.data?.totalElements;
  const openNew = () => setDrawer({ open: true, pkg: null });

  return (
    <>
      <PageHeader
        title="PT packages"
        eyebrow={`Module ${featureMeta.module} · ${featureMeta.name}`}
        description="Personal training bundles: sessions, how long they stay valid and the price."
        actions={
          (canSell || canManage) && (
            <div className="flex flex-wrap gap-2">
              {canSell && (
                <Link
                  to={TRAINING_PATHS.sellPackage}
                  className={buttonVariants({ variant: canManage ? 'secondary' : 'primary' })}
                >
                  <ShoppingCart aria-hidden="true" className="h-4 w-4" />
                  Sell PT package
                </Link>
              )}
              {canManage && (
                <Button
                  leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
                  onClick={openNew}
                >
                  New package
                </Button>
              )}
            </div>
          )
        }
      />

      <section aria-label="Package list" className="flex flex-col gap-4">
        <p className="text-sm text-muted" aria-live="polite">
          {total === undefined
            ? 'Loading…'
            : `${formatNumber(total)} package${total === 1 ? '' : 's'}`}
        </p>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="lg:max-w-sm lg:flex-1">
            <SearchField
              aria-label="Search packages"
              placeholder="Name or description"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
            />
          </div>
          <FormField label="Status" className="lg:w-44">
            <Select
              value={filters.status ?? ''}
              onChange={(e) => update({ status: e.target.value || null })}
            >
              <option value="">Active</option>
              <option value="archived">Archived</option>
              <option value="all">All</option>
            </Select>
          </FormField>
          {filtered && (
            <Button variant="tertiary" onClick={clear}>
              Clear filters
            </Button>
          )}
        </div>

        {query.isPending ? (
          <div
            role="status"
            aria-label="Loading packages"
            className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          >
            {Array.from({ length: 3 }, (_, i) => (
              <SkeletonCard key={i} title="Loading package…" rows={4} />
            ))}
          </div>
        ) : query.isError ? (
          <EmptyState
            title="Packages could not be loaded"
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
              title="No packages match"
              description="Try another name or status."
              action={
                <Button variant="secondary" onClick={clear}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={Package}
              title="No PT packages yet"
              description={
                canManage
                  ? 'Create the first package so reception can sell personal training.'
                  : 'Packages appear here once the owner sets them up.'
              }
              action={canManage ? <Button onClick={openNew}>New package</Button> : undefined}
            />
          )
        ) : (
          <>
            <div
              className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
              aria-busy={query.isFetching || undefined}
            >
              {query.data.content.map((pkg) => (
                <PtPackageCard
                  key={pkg.id}
                  pkg={pkg}
                  permissions={permissions}
                  onEdit={(p) => setDrawer({ open: true, pkg: p })}
                  onToggleArchived={setArchiving}
                  onDelete={setDeleting}
                />
              ))}
            </div>
            <Pagination
              label="Package pages"
              page={query.data.page}
              size={query.data.size}
              totalElements={query.data.totalElements}
              onPageChange={(page) => update({ page: page ? String(page) : null })}
            />
          </>
        )}
      </section>

      {canManage && (
        <>
          <PtPackageDrawer
            open={drawer.open}
            pkg={drawer.pkg}
            onClose={() => setDrawer((d) => ({ ...d, open: false }))}
          />
          <ConfirmDialog
            open={!!archiving}
            title={
              archiving?.active
                ? `Archive ${archiving.name}?`
                : `Restore ${archiving?.name ?? 'package'}?`
            }
            description={
              archiving?.active
                ? 'It will no longer be sold. Members who already have it keep their sessions until it expires.'
                : 'It can be sold again.'
            }
            confirmLabel={archiving?.active ? 'Archive package' : 'Restore package'}
            destructive={!!archiving?.active}
            loading={archive.isPending}
            onConfirm={confirmArchive}
            onCancel={() => setArchiving(null)}
          />
          <ConfirmDialog
            open={!!deleting}
            title={`Delete ${deleting?.name ?? 'package'}?`}
            description="It has never been sold. This cannot be undone."
            confirmLabel="Delete package"
            destructive
            loading={remove.isPending}
            onConfirm={confirmDelete}
            onCancel={() => setDeleting(null)}
          />
        </>
      )}
    </>
  );
}
