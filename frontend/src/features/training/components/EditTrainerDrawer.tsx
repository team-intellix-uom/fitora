import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId, useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button, toast, WarningBanner } from '@/components/ui';
import { getErrorMessage, isApiError } from '@/lib/api/errors';
import { useBranch } from '@/lib/branch';

import { useUpdateTrainerMutation } from '../api';
import { TRAINING_ERROR_CODES, type Trainer } from '../types';

import { Drawer } from './Drawer';
import { applyTrainerFieldErrors } from './trainerErrors';
import { TrainerFormFields } from './TrainerFormFields';
import {
  trainerSchema,
  trainerToValues,
  valuesToRequest,
  type TrainerFormValues,
} from './trainerSchema';

export interface EditTrainerDrawerProps {
  open: boolean;
  onClose: () => void;
  trainer: Trainer;
  /** Branches and Active (OWNER). A trainer editing themselves sends them back unchanged. */
  showAdminFields: boolean;
}

/** Edit a trainer profile. docs/api/training.md#trainers--trainers (PUT). */
export function EditTrainerDrawer({
  open,
  onClose,
  trainer,
  showAdminFields,
}: EditTrainerDrawerProps) {
  const formId = useId();
  const { branches } = useBranch();
  const save = useUpdateTrainerMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<TrainerFormValues>({
    resolver: zodResolver(trainerSchema),
    defaultValues: trainerToValues(trainer),
  });
  const {
    reset,
    handleSubmit,
    formState: { isDirty },
  } = form;

  // Every opening starts from the saved profile.
  useEffect(() => {
    if (!open) return;
    reset(trainerToValues(trainer));
    setFormError(null);
  }, [open, trainer, reset]);

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    const body = valuesToRequest(values);
    if (!showAdminFields) {
      // TRAINER: the contract wants branches and active unchanged.
      body.branchIds = trainer.branchIds;
      body.active = trainer.active;
    }
    save.mutate(
      { id: trainer.userId, body },
      {
        onSuccess: () => {
          toast.success('Profile saved');
          onClose();
        },
        onError: (error) => {
          if (isApiError(error) && error.code === TRAINING_ERROR_CODES.trainerHasBookings) {
            setFormError(
              `${trainer.name} has booked sessions that need this branch or an active trainer. Reschedule or cancel them first.`,
            );
            return;
          }
          if (!applyTrainerFieldErrors(form, error)) setFormError(getErrorMessage(error));
        },
      },
    );
  });

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Edit profile"
      description={trainer.name}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={save.isPending} disabled={!isDirty}>
            Save changes
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        {formError && (
          <WarningBanner variant="danger" title="Could not save the profile">
            {formError}
          </WarningBanner>
        )}
        <TrainerFormFields form={form} showAdminFields={showAdminFields} branches={branches} />
      </form>
    </Drawer>
  );
}
