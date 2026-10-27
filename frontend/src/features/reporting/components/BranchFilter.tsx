import { FormField } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useBranch } from '@/lib/branch';

import { useDashboardFilters } from '../useDashboardFilters';

import { Select } from './Select';

export interface BranchFilterProps {
  className?: string;
}

/**
 * "All branches" plus the tenant's branches the user may see (no branchIds on
 * the user = all, the owner). Reads and writes the URL like DateRangeFilter.
 * TODO(tenant module): branches come from the placeholder list in @/lib/branch
 * until GET /branches exists (docs/contracts.md › Requests).
 */
export function BranchFilter({ className }: BranchFilterProps) {
  const { user } = useAuth();
  const { branches } = useBranch();
  const { filters, setBranch } = useDashboardFilters();

  const allowed = user?.branchIds.length
    ? branches.filter((b) => user.branchIds.includes(b.id))
    : branches;

  return (
    <FormField label="Branch" className={className}>
      <Select
        value={filters.branchId ?? ''}
        onChange={(e) => setBranch(e.target.value || undefined)}
      >
        <option value="">All branches</option>
        {allowed.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </Select>
    </FormField>
  );
}
