import { Button, Modal } from '@/components/ui';

import type { MemberSummary } from '../types';

interface CollectPaymentDialogProps {
  member: MemberSummary | null;
  onClose: () => void;
}

/**
 * Placeholder until Billing ships its payment dialog.
 * TODO(Member 4: RecordPaymentDialog): render RecordPaymentDialog from
 * '@/features/billing' with memberId={member.id} instead.
 */
export function CollectPaymentDialog({ member, onClose }: CollectPaymentDialogProps) {
  return (
    <Modal
      open={!!member}
      onClose={onClose}
      title="Collect payment"
      description={member ? `${member.fullName} · ${member.memberNumber}` : undefined}
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <p className="text-sm text-carbon-700">
        Recording payments here is coming with the Billing module. For now, take the payment at the
        finance counter and note the receipt number.
      </p>
    </Modal>
  );
}
