import { useBranch } from '@/lib/branch';

// TODO(billing): swap after F8 merges (shared Select from components/ui).
import { NativeSelect } from '../NativeSelect';

export interface BranchSelectProps {
  id?: string;
  value: string | undefined;
  onChange: (branchId: string | null) => void;
}

/** "All branches" or one of the user's branches. FormField wires id/aria. */
export function BranchSelect({ value, onChange, ...rest }: BranchSelectProps) {
  const { branches } = useBranch();
  return (
    <NativeSelect {...rest} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">All branches</option>
      {branches.map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
    </NativeSelect>
  );
}
