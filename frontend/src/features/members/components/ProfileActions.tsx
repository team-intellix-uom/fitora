import { Archive, ArchiveRestore, Eraser, IdCard, Pencil, RefreshCw } from 'lucide-react';
import { useState } from 'react';

import { Button, ConfirmDialog, Modal, toast } from '@/components/ui';
import { useAuth } from '@/lib/auth';

import { canEraseMembers } from '../access';
import {
  useArchiveMemberMutation,
  useEraseMemberMutation,
  useRegenerateQrMutation,
  useRestoreMemberMutation,
} from '../api';
import { memberFullName } from '../display';
import type { Member } from '../types';

import { DigitalMemberCard } from './DigitalMemberCard';
import { EditDetailsDrawer } from './edit/EditDetailsDrawer';
import { EraseMemberDialog } from './EraseMemberDialog';

type Dialog = 'card' | 'edit' | 'archive' | 'restore' | 'erase' | null;

/** Profile header actions for OWNER/RECEPTIONIST (the page checks the role). */
export function ProfileActions({ member }: { member: Member }) {
  const { user } = useAuth();
  const [dialog, setDialog] = useState<Dialog>(null);
  const archive = useArchiveMemberMutation(member.id);
  const restore = useRestoreMemberMutation(member.id);
  const erase = useEraseMemberMutation(member.id);
  const name = memberFullName(member);
  const close = () => setDialog(null);

  if (member.status === 'ERASED') return null;

  if (member.status === 'ARCHIVED') {
    return (
      <>
        <Button
          leftIcon={<ArchiveRestore aria-hidden="true" className="h-4 w-4" />}
          onClick={() => setDialog('restore')}
        >
          Restore member
        </Button>
        {canEraseMembers(user?.role) && (
          <>
            <Button
              variant="destructive"
              leftIcon={<Eraser aria-hidden="true" className="h-4 w-4" />}
              onClick={() => setDialog('erase')}
            >
              Erase personal data
            </Button>
            <EraseMemberDialog
              member={member}
              open={dialog === 'erase'}
              loading={erase.isPending}
              onConfirm={() =>
                erase.mutate(undefined, {
                  onSuccess: () => toast.success(`Personal data of ${member.memberNumber} erased`),
                  onSettled: close,
                })
              }
              onCancel={close}
            />
          </>
        )}
        <ConfirmDialog
          open={dialog === 'restore'}
          title={`Restore ${name}?`}
          description="They become active again, show up in the members list and can be edited. Portal access is re-enabled."
          confirmLabel="Restore member"
          loading={restore.isPending}
          onConfirm={() =>
            restore.mutate(undefined, {
              onSuccess: () => toast.success(`${name} restored`),
              onSettled: close,
            })
          }
          onCancel={close}
        />
      </>
    );
  }

  return (
    <>
      <Button
        variant="secondary"
        leftIcon={<IdCard aria-hidden="true" className="h-4 w-4" />}
        onClick={() => setDialog('card')}
      >
        Member card
      </Button>
      <Button
        variant="secondary"
        leftIcon={<Pencil aria-hidden="true" className="h-4 w-4" />}
        onClick={() => setDialog('edit')}
      >
        Edit details
      </Button>
      <Button
        variant="tertiary"
        leftIcon={<Archive aria-hidden="true" className="h-4 w-4" />}
        onClick={() => setDialog('archive')}
      >
        Archive
      </Button>

      <Modal open={dialog === 'card'} onClose={close} title="Member card" size="md">
        <DigitalMemberCard member={member} />
        <RegenerateQr memberId={member.id} />
      </Modal>

      <EditDetailsDrawer member={member} open={dialog === 'edit'} onClose={close} />

      <ConfirmDialog
        open={dialog === 'archive'}
        title={`Archive ${name}?`}
        description="They are hidden from the members list, their portal access is turned off and their record becomes read-only. You can restore them later."
        confirmLabel="Archive member"
        destructive
        loading={archive.isPending}
        onConfirm={() =>
          archive.mutate(undefined, {
            onSuccess: () => toast.success(`${name} archived`),
            onSettled: close,
          })
        }
        onCancel={close}
      />
    </>
  );
}

/**
 * Inline two-step confirmation (a ConfirmDialog would open a second modal on
 * top of the card's, and two focus traps fight each other).
 */
function RegenerateQr({ memberId }: { memberId: string }) {
  const [confirming, setConfirming] = useState(false);
  const regenerate = useRegenerateQrMutation(memberId);

  if (!confirming) {
    return (
      <div className="mt-4 flex justify-center">
        <Button
          variant="tertiary"
          size="sm"
          leftIcon={<RefreshCw aria-hidden="true" className="h-4 w-4" />}
          onClick={() => setConfirming(true)}
        >
          Issue a new QR code
        </Button>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="mt-4 rounded-lg border border-warning bg-warning-subtle p-3 text-sm"
    >
      <p className="text-carbon-900">
        The current QR code stops working at once, including on printed cards. Use this when a card
        is lost or shared.
      </p>
      <div className="mt-3 flex gap-2">
        <Button
          size="sm"
          variant="destructive"
          loading={regenerate.isPending}
          onClick={() =>
            regenerate.mutate(undefined, {
              onSuccess: () => {
                toast.success('New QR code issued');
                setConfirming(false);
              },
            })
          }
        >
          Issue new QR code
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setConfirming(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
