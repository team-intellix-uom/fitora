import { Camera, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';

import { Avatar, Button, ConfirmDialog, toast } from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';

import { useTrainerPhotoMutation } from '../api';
import type { Trainer } from '../types';

/** docs/api/training.md#trainers--trainers (PUT /trainers/{userId}/photo). */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const PHOTO_MAX_BYTES = 2 * 1024 * 1024;

/** The same checks as the server, so a bad file never leaves the browser. */
export function photoProblem(file: File): string | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type))
    return 'Use a JPEG, PNG or WebP image';
  if (file.size > PHOTO_MAX_BYTES) return 'The photo is larger than 2 MB';
  return null;
}

/** Avatar with Change / Remove photo, for whoever may edit the profile. */
export function TrainerPhotoControl({ trainer }: { trainer: Trainer }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const photo = useTrainerPhotoMutation();
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const upload = (file: File | undefined) => {
    if (!file) return;
    const problem = photoProblem(file);
    setError(problem);
    if (problem) return;
    photo.mutate(
      { id: trainer.userId, file },
      {
        onSuccess: () => toast.success('Photo updated'),
        onError: (e) => setError(getErrorMessage(e)),
      },
    );
  };

  const remove = () =>
    photo.mutate(
      { id: trainer.userId, file: null },
      {
        onSuccess: () => {
          setConfirmRemove(false);
          toast.success('Photo removed');
        },
        onError: (e) => {
          setConfirmRemove(false);
          setError(getErrorMessage(e));
        },
      },
    );

  return (
    <div className="flex flex-col gap-2">
      <Avatar name={trainer.name} src={trainer.photoUrl} size="lg" decorative />
      <input
        ref={inputRef}
        type="file"
        accept={PHOTO_TYPES.join(',')}
        className="sr-only"
        aria-label="Photo file"
        tabIndex={-1}
        onChange={(e) => {
          upload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <div className="flex flex-wrap gap-1">
        <Button
          variant="tertiary"
          size="sm"
          leftIcon={<Camera aria-hidden="true" className="h-4 w-4" />}
          loading={photo.isPending && !confirmRemove}
          onClick={() => inputRef.current?.click()}
        >
          Change photo
        </Button>
        {trainer.photoUrl && (
          <Button
            variant="tertiary"
            size="sm"
            leftIcon={<Trash2 aria-hidden="true" className="h-4 w-4" />}
            onClick={() => setConfirmRemove(true)}
          >
            Remove photo
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={confirmRemove}
        title="Remove the photo?"
        description="The profile shows initials instead."
        confirmLabel="Remove photo"
        destructive
        loading={photo.isPending}
        onConfirm={remove}
        onCancel={() => setConfirmRemove(false)}
      />
    </div>
  );
}
