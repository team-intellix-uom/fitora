import { ConfirmDialog, toast } from '@/components/ui';
import { formatDate } from '@/lib/utils/date';

import { useUnfreezeMembershipMutation } from '../../api';
import type { Membership } from '../../types';

export interface UnfreezeDialogProps {
  membership: Pick<Membership, 'id' | 'currentFreeze'> | null;
  onClose: () => void;
}

/** POST /memberships/{id}/unfreeze after a confirmation. */
export function UnfreezeDialog({ membership, onClose }: UnfreezeDialogProps) {
  const unfreeze = useUnfreezeMembershipMutation();
  const freeze = membership?.currentFreeze;

  return (
    <ConfirmDialog
      open={!!membership}
      title="End the freeze now?"
      description={
        freeze
          ? `The freeze from ${formatDate(freeze.startDate)} to ${formatDate(freeze.endDate)} ends today. Unused days are taken off the end date again.`
          : undefined
      }
      confirmLabel="End freeze"
      loading={unfreeze.isPending}
      onConfirm={() =>
        membership &&
        unfreeze.mutate(membership.id, {
          onSuccess: (m) => {
            toast.success(`Freeze ended; membership now ends ${formatDate(m.endDate)}`);
            onClose();
          },
          onError: onClose,
        })
      }
      onCancel={onClose}
    />
  );
}
