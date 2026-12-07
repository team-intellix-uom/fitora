import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId, useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button, FormField, Input, Modal, Switch, toast, WarningBanner } from '@/components/ui';
import { applyFieldErrors, getErrorMessage, isApiError } from '@/lib/api/errors';

import { useSaveRoomMutation } from '../../api';
import { CLASSES_ERROR_CODES, type Room } from '../../types';

import {
  CAPACITY_RANGE,
  emptyRoomValues,
  roomSchema,
  roomToValues,
  roomValuesToRequest,
  type RoomFormValues,
} from './settingsSchemas';

export interface RoomFormDialogProps {
  open: boolean;
  onClose: () => void;
  /** The room to edit; omit to create one in the current branch. */
  room?: Room | null;
  branchName?: string;
}

/** Create or edit a room of the current branch (OWNER). docs/api/classes.md#rooms-current-branch. */
export function RoomFormDialog({ open, onClose, room, branchName }: RoomFormDialogProps) {
  const formId = useId();
  const save = useSaveRoomMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<RoomFormValues>({
    resolver: zodResolver(roomSchema),
    defaultValues: room ? roomToValues(room) : emptyRoomValues(),
  });
  const {
    register,
    reset,
    watch,
    setValue,
    setError,
    handleSubmit,
    formState: { errors },
  } = form;

  useEffect(() => {
    if (!open) return;
    reset(room ? roomToValues(room) : emptyRoomValues());
    setFormError(null);
  }, [open, room, reset]);

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    save.mutate(
      { id: room?.id, body: roomValuesToRequest(values) },
      {
        onSuccess: (saved) => {
          toast.success(room ? `${saved.name} saved` : `${saved.name} created`);
          onClose();
        },
        onError: (error) => {
          if (isApiError(error) && error.code === CLASSES_ERROR_CODES.roomNameTaken) {
            setError(
              'name',
              { message: 'This branch already has a room with this name' },
              { shouldFocus: true },
            );
            return;
          }
          if (!applyFieldErrors(form, error)) setFormError(getErrorMessage(error));
        },
      },
    );
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={room ? `Edit ${room.name}` : 'New room'}
      description={
        room
          ? 'Existing classes keep their capacity.'
          : branchName && `The room is added to ${branchName}.`
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={save.isPending}>
            {room ? 'Save changes' : 'Create room'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError && (
          <WarningBanner variant="danger" title="Could not save the room">
            {formError}
          </WarningBanner>
        )}
        <FormField label="Name" required error={errors.name?.message}>
          <Input {...register('name')} autoComplete="off" />
        </FormField>
        <FormField
          label="Capacity"
          required
          error={errors.capacity?.message}
          hint={`People the room holds (${CAPACITY_RANGE.min}–${CAPACITY_RANGE.max})`}
        >
          <Input
            type="number"
            inputMode="numeric"
            min={CAPACITY_RANGE.min}
            max={CAPACITY_RANGE.max}
            step={1}
            {...register('capacity', { valueAsNumber: true })}
          />
        </FormField>
        <Switch
          label="Active"
          description="Inactive rooms keep their classes but cannot be scheduled again."
          checked={watch('active')}
          onCheckedChange={(checked) => setValue('active', checked, { shouldDirty: true })}
        />
      </form>
    </Modal>
  );
}
