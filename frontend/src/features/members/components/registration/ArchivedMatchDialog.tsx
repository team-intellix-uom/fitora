import { useRef } from 'react';

import { Button, Modal } from '@/components/ui';
import { formatDate } from '@/lib/utils/date';

import { memberFullName } from '../../display';
import type { Member } from '../../types';

interface ArchivedMatchDialogProps {
  /** The archived member with the entered ID; the dialog is open while set. */
  match: Member | null;
  restoring: boolean;
  /** Why the last restore failed, shown in the dialog. */
  error: string | null;
  /** Restore can't succeed (e.g. another member now holds the ID). */
  restoreBlocked: boolean;
  onRestore: () => void;
  onRegisterNew: () => void;
  onCancel: () => void;
}

/**
 * Asked before registering when an archived member already has the entered ID:
 * restore them, register a new member anyway, or go back to the form.
 */
export function ArchivedMatchDialog({
  match,
  restoring,
  error,
  restoreBlocked,
  onRestore,
  onRegisterNew,
  onCancel,
}: ArchivedMatchDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const cancel = restoring ? () => undefined : onCancel;

  return (
    <Modal
      open={match !== null}
      onClose={cancel}
      role="alertdialog"
      initialFocusRef={cancelRef}
      title="An archived member with this ID exists"
      description={
        match && (
          <>
            <span className="font-mono text-carbon-900">{match.memberNumber}</span>{' '}
            {memberFullName(match)}
            {match.archivedAt && ` (archived ${formatDate(match.archivedAt)})`}
          </>
        )
      }
      footer={
        <>
          <Button ref={cancelRef} variant="tertiary" onClick={onCancel} disabled={restoring}>
            Cancel
          </Button>
          <Button variant="secondary" onClick={onRegisterNew} disabled={restoring}>
            Register as new member
          </Button>
          <Button onClick={onRestore} loading={restoring} disabled={restoreBlocked}>
            Restore member
          </Button>
        </>
      }
    >
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : (
        <p className="text-sm text-muted">
          Restore them to keep their history, member number and QR code, or register a new member
          anyway.
        </p>
      )}
    </Modal>
  );
}
