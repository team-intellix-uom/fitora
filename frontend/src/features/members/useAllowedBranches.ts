import { useAuth } from '@/lib/auth';
import { useBranch, type Branch } from '@/lib/branch';

/**
 * Branches the signed-in user may put a member in ([] in the user = all, the
 * owner), plus the best default: the selected branch if allowed.
 */
export function useAllowedBranches(): { branches: Branch[]; defaultBranchId: string } {
  const { user } = useAuth();
  const { branches, selectedBranchId } = useBranch();
  const allowed = user?.branchIds.length
    ? branches.filter((b) => user.branchIds.includes(b.id))
    : branches;
  const defaultBranchId =
    allowed.find((b) => b.id === selectedBranchId)?.id ?? allowed[0]?.id ?? '';
  return { branches: allowed, defaultBranchId };
}
