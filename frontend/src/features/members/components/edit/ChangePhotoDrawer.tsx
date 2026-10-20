import { useState } from 'react';

import { Button, toast } from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';

import { useDeleteMemberPhotoMutation, useUploadMemberPhotoMutation } from '../../api';
import type { Member } from '../../types';
import { Drawer } from '../Drawer';
import { MemberAvatar } from '../MemberAvatar';
import { PhotoPicker } from '../PhotoPicker';

interface ChangePhotoDrawerProps {
  member: Member;
  open: boolean;
  onClose: () => void;
}

/** Upload (file or webcam), replace or remove the member photo. */
export function ChangePhotoDrawer({ member, open, onClose }: ChangePhotoDrawerProps) {
  return open ? <PhotoForm member={member} onClose={onClose} /> : null;
}

function PhotoForm({ member, onClose }: Omit<ChangePhotoDrawerProps, 'open'>) {
  const [file, setFile] = useState<File | null>(null);
  const upload = useUploadMemberPhotoMutation();
  const remove = useDeleteMemberPhotoMutation(member.id);
  const busy = upload.isPending || remove.isPending;

  function save() {
    if (!file) return;
    upload.mutate(
      { id: member.id, file },
      {
        onSuccess: () => {
          toast.success('Photo updated');
          onClose();
        },
        // The upload mutation is silent (the wizard explains failures in place).
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title="Member photo"
      description="Shown on the profile and the digital member card."
      footer={
        <>
          {member.photoUrl && !file && (
            <Button
              variant="tertiary"
              className="mr-auto"
              loading={remove.isPending}
              disabled={busy}
              onClick={() =>
                remove.mutate(undefined, {
                  onSuccess: () => {
                    toast.success('Photo removed');
                    onClose();
                  },
                })
              }
            >
              Remove current photo
            </Button>
          )}
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button disabled={!file || busy} loading={upload.isPending} onClick={save}>
            Save photo
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {member.photoUrl && !file && (
          <div className="flex items-center gap-3 text-sm text-muted">
            <MemberAvatar member={member} className="h-16 w-16" />
            Current photo
          </div>
        )}
        <PhotoPicker value={file} onChange={setFile} />
      </div>
    </Drawer>
  );
}
