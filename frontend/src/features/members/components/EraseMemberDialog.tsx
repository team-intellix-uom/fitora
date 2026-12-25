import { useId, useRef, useState, type FormEvent } from 'react';

import { Button, FormField, Input, Modal } from '@/components/ui';

import { memberFullName } from '../display';
import type { Member } from '../types';

interface EraseMemberDialogProps {
  member: Member;
  open: boolean;
  loading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirms erasing for good: the owner has to type the member number first. */
export function EraseMemberDialog({ open, ...props }: EraseMemberDialogProps) {
  // Remount on open so the typed number never carries over.
  return open ? <EraseForm {...props} /> : null;
}

function EraseForm({ member, loading, onConfirm, onCancel }: Omit<EraseMemberDialogProps, 'open'>) {
  const formId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [typed, setTyped] = useState('');
  const matches = typed.trim() === member.memberNumber;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (matches && !loading) onConfirm();
  }

  return (
    <Modal
      open
      onClose={loading ? () => undefined : onCancel}
      role="alertdialog"
      initialFocusRef={cancelRef}
      title={`Erase personal data of ${memberFullName(member)}?`}
      description="This can't be undone."
      footer={
        <>
          <Button ref={cancelRef} variant="secondary" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="destructive"
            disabled={!matches}
            loading={loading}
          >
            Erase personal data
          </Button>
        </>
      }
    >
      <form id={formId} noValidate className="flex flex-col gap-4" onSubmit={onSubmit}>
        <p className="text-sm text-carbon-800">
          Their name, ID, contact details, date of birth, photo, emergency contacts, health
          warnings, notes and documents are deleted for good. Only the member number and history
          such as payments and attendance stay. They can&apos;t be restored, but can register again
          as a new member.
        </p>
        <FormField
          label={
            <>
              Type <span className="font-mono">{member.memberNumber}</span> to confirm
            </>
          }
          required
        >
          <Input
            autoComplete="off"
            spellCheck={false}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </FormField>
      </form>
    </Modal>
  );
}
