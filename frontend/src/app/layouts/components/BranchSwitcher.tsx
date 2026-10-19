import { useId } from 'react';

import { useBranch } from '@/lib/branch';

/**
 * PLACEHOLDER UI: native select over BranchContext. The tenant module will
 * replace the data source; switching already re-scopes every query.
 */
export function BranchSwitcher() {
  const { branches, selectedBranchId, setBranch } = useBranch();
  const id = useId();

  if (branches.length === 0) return null;

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="sr-only">
        Branch
      </label>
      <select
        id={id}
        value={selectedBranchId ?? ''}
        onChange={(e) => setBranch(e.target.value)}
        className="h-9 max-w-[12rem] rounded-lg border border-border bg-surface px-2 text-sm text-carbon-900"
      >
        {branches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </div>
  );
}
