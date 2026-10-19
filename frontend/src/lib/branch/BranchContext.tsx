import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import type { UUID } from '@/lib/api/types';

import { branchStore } from './branchStore';

export interface Branch {
  id: UUID;
  name: string;
}

export interface BranchContextValue {
  branches: Branch[];
  selectedBranchId: UUID | null;
  selectedBranch: Branch | null;
  setBranch: (id: UUID) => void;
}

const STORAGE_KEY = 'fitora.selectedBranchId';

/**
 * TODO(tenant module): replace with GET /branches for the signed-in tenant.
 * Placeholder data so the branch switcher and X-Branch-Id header can be exercised.
 */
export const PLACEHOLDER_BRANCHES: Branch[] = [
  { id: '00000000-0000-0000-0000-0000000000b1', name: 'Colombo 03 (placeholder)' },
  { id: '00000000-0000-0000-0000-0000000000b2', name: 'Kandy (placeholder)' },
];

function readStoredBranchId(): UUID | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredBranchId(id: UUID): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // storage unavailable — selection just won't persist
  }
}

function pickInitial(branches: Branch[]): UUID | null {
  const stored = readStoredBranchId();
  if (stored && branches.some((b) => b.id === stored)) return stored;
  return branches[0]?.id ?? null;
}

const BranchContext = createContext<BranchContextValue | null>(null);

interface BranchProviderProps {
  children: ReactNode;
  branches?: Branch[];
}

export function BranchProvider({ children, branches = PLACEHOLDER_BRANCHES }: BranchProviderProps) {
  const queryClient = useQueryClient();
  const [selectedBranchId, setSelectedBranchId] = useState<UUID | null>(() => {
    const initial = pickInitial(branches);
    // Set synchronously so the very first requests already carry X-Branch-Id.
    branchStore.set(initial);
    return initial;
  });

  // Keep the module-level store (read by the axios interceptor) in sync.
  useEffect(() => {
    branchStore.set(selectedBranchId);
  }, [selectedBranchId]);

  const setBranch = useCallback(
    (id: UUID) => {
      if (id === branchStore.get()) return;
      branchStore.set(id);
      writeStoredBranchId(id);
      setSelectedBranchId(id);
      // All tenant data is branch-scoped: refetch everything under the new header.
      void queryClient.invalidateQueries();
    },
    [queryClient],
  );

  const value = useMemo<BranchContextValue>(
    () => ({
      branches,
      selectedBranchId,
      selectedBranch: branches.find((b) => b.id === selectedBranchId) ?? null,
      setBranch,
    }),
    [branches, selectedBranchId, setBranch],
  );

  return <BranchContext.Provider value={value}>{children}</BranchContext.Provider>;
}

export function useBranch(): BranchContextValue {
  const ctx = useContext(BranchContext);
  if (!ctx) throw new Error('useBranch must be used inside <BranchProvider>');
  return ctx;
}

/** Getter for non-React code (the axios interceptor uses branchStore directly). */
export const getSelectedBranchId = (): UUID | null => branchStore.get();
