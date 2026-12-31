import { Badge } from '@/components/ui';

export function BranchStatusBadge({ active }: { active: boolean }) {
  return <Badge variant={active ? 'active' : 'neutral'}>{active ? 'Active' : 'Inactive'}</Badge>;
}
