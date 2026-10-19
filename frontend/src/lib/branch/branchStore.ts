import type { UUID } from '@/lib/api/types';

/**
 * Module-level mirror of the selected branch so non-React code (the axios
 * interceptor) can read it. BranchProvider is the only writer.
 */
let selectedBranchId: UUID | null = null;

export const branchStore = {
  get(): UUID | null {
    return selectedBranchId;
  },
  set(id: UUID | null): void {
    selectedBranchId = id;
  },
};
