import { Badge } from '@/components/ui';

export interface TrainerStatusBadgesProps {
  active: boolean;
  onLeaveToday?: boolean;
}

/** "Active" / "Inactive", plus "On leave" when the trainer is away today. */
export function TrainerStatusBadges({ active, onLeaveToday }: TrainerStatusBadgesProps) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge variant={active ? 'active' : 'neutral'}>{active ? 'Active' : 'Inactive'}</Badge>
      {onLeaveToday && <Badge variant="pending">On leave</Badge>}
    </span>
  );
}
