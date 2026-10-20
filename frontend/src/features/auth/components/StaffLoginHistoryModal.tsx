import { Modal } from '@/components/ui';

import { useStaffLoginHistoryQuery } from '../api';
import type { StaffUser } from '../types';

import { LoginHistoryTable } from './LoginHistoryTable';

const HISTORY_PAGE = { page: 0, size: 20 };

interface StaffLoginHistoryModalProps {
  staffUser: StaffUser | null;
  onClose: () => void;
}

export function StaffLoginHistoryModal({ staffUser, onClose }: StaffLoginHistoryModalProps) {
  const history = useStaffLoginHistoryQuery(staffUser?.id ?? null, HISTORY_PAGE);

  return (
    <Modal
      open={staffUser !== null}
      onClose={onClose}
      size="lg"
      title={staffUser ? `Sign-in history: ${staffUser.fullName}` : 'Sign-in history'}
      description="The last 20 sign-in attempts."
    >
      <LoginHistoryTable
        items={history.data?.content}
        isLoading={history.isPending}
        caption={staffUser ? `Sign-ins of ${staffUser.fullName}` : 'Sign-ins'}
      />
    </Modal>
  );
}
