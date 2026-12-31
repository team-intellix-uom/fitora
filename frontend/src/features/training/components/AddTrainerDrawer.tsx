import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';

import { Button, FormField, Select, toast, WarningBanner } from '@/components/ui';
import { getErrorMessage, isApiError } from '@/lib/api/errors';
import { useBranch } from '@/lib/branch';

import { useCreateTrainerMutation, useTrainerCandidatesQuery } from '../api';
import { TRAINING_PATHS } from '../paths';
import { TRAINING_ERROR_CODES } from '../types';

import { Drawer } from './Drawer';
import { applyTrainerFieldErrors } from './trainerErrors';
import { TrainerFormFields } from './TrainerFormFields';
import {
  emptyTrainerValues,
  trainerSchema,
  valuesToCreateRequest,
  type TrainerFormValues,
} from './trainerSchema';

export interface AddTrainerDrawerProps {
  open: boolean;
  onClose: () => void;
}

/**
 * OWNER: give a staff user with the Trainer role a trainer profile.
 * docs/api/training.md#trainers--trainers (GET /trainers/candidates, POST /trainers).
 */
export function AddTrainerDrawer({ open, onClose }: AddTrainerDrawerProps) {
  const formId = useId();
  const navigate = useNavigate();
  const { branches, selectedBranchId } = useBranch();
  const candidates = useTrainerCandidatesQuery(open);
  const create = useCreateTrainerMutation();
  const [userId, setUserId] = useState('');
  const [userError, setUserError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<TrainerFormValues>({
    resolver: zodResolver(trainerSchema),
    defaultValues: emptyTrainerValues(),
  });
  const { reset, handleSubmit } = form;

  useEffect(() => {
    if (!open) return;
    reset(emptyTrainerValues(selectedBranchId ? [selectedBranchId] : []));
    setUserId('');
    setUserError(null);
    setFormError(null);
  }, [open, selectedBranchId, reset]);

  const noCandidates = candidates.isSuccess && candidates.data.length === 0;

  const onSubmit = handleSubmit(
    (values) => {
      setFormError(null);
      if (!userId) {
        setUserError('Choose the staff user to add');
        return;
      }
      create.mutate(valuesToCreateRequest(userId, values), {
        onSuccess: (trainer) => {
          toast.success(`${trainer.name} added as a trainer`);
          onClose();
          navigate(TRAINING_PATHS.profile(trainer.userId));
        },
        onError: (error) => {
          if (
            isApiError(error) &&
            (error.code === TRAINING_ERROR_CODES.trainerProfileExists ||
              error.code === TRAINING_ERROR_CODES.trainerUserNotEligible)
          ) {
            setUserError(getErrorMessage(error));
            void candidates.refetch();
            return;
          }
          if (!applyTrainerFieldErrors(form, error)) setFormError(getErrorMessage(error));
        },
      });
    },
    () => {
      if (!userId) setUserError('Choose the staff user to add');
    },
  );

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Add trainer"
      description="Create a trainer profile for a staff user with the Trainer role."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={create.isPending}
            disabled={!candidates.isSuccess || noCandidates}
          >
            Add trainer
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        {formError && (
          <WarningBanner variant="danger" title="Could not add the trainer">
            {formError}
          </WarningBanner>
        )}
        {candidates.isError && (
          <WarningBanner variant="danger" title="Couldn't load staff users">
            <div className="flex flex-wrap items-center gap-3">
              <span>{getErrorMessage(candidates.error)}</span>
              <Button variant="secondary" size="sm" onClick={() => void candidates.refetch()}>
                Try again
              </Button>
            </div>
          </WarningBanner>
        )}
        {noCandidates ? (
          <WarningBanner variant="info" title="Nobody to add">
            Every active staff user with the Trainer role already has a profile. Give a staff user
            the Trainer role first.
          </WarningBanner>
        ) : (
          <>
            <FormField
              label="Staff user"
              required
              error={userError ?? undefined}
              hint="Name, email and phone come from the staff account."
            >
              <Select
                value={userId}
                disabled={!candidates.isSuccess}
                placeholder={candidates.isPending ? 'Loading staff…' : 'Choose a staff user'}
                onChange={(e) => {
                  setUserId(e.target.value);
                  setUserError(null);
                }}
              >
                {candidates.data?.map((c) => (
                  <option key={c.userId} value={c.userId}>
                    {[c.name, c.email].filter(Boolean).join(' · ')}
                  </option>
                ))}
              </Select>
            </FormField>
            <TrainerFormFields form={form} showAdminFields branches={branches} />
          </>
        )}
      </form>
    </Drawer>
  );
}
