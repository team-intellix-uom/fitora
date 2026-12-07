import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId, useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button, FormField, Input, Modal, Switch, toast, WarningBanner } from '@/components/ui';
import { applyFieldErrors, getErrorMessage, isApiError } from '@/lib/api/errors';
import { cn } from '@/lib/utils/cn';

import { useSaveClassTypeMutation } from '../../api';
import { CLASS_COLOR_CLASSES, CLASS_COLOR_LABEL } from '../../labels';
import { CLASS_COLORS, CLASSES_ERROR_CODES, type ClassType } from '../../types';
import { Textarea } from '../Textarea';

import {
  CAPACITY_RANGE,
  classTypeSchema,
  classTypeToValues,
  classTypeValuesToRequest,
  DESCRIPTION_MAX_LENGTH,
  DURATION_RANGE,
  emptyClassTypeValues,
  type ClassTypeFormValues,
} from './settingsSchemas';

export interface ClassTypeFormDialogProps {
  open: boolean;
  onClose: () => void;
  /** The type to edit; omit to create one. */
  type?: ClassType | null;
}

/** Create or edit a class type (OWNER). docs/api/classes.md#class-types-tenant-wide. */
export function ClassTypeFormDialog({ open, onClose, type }: ClassTypeFormDialogProps) {
  const formId = useId();
  const colorLabelId = useId();
  const save = useSaveClassTypeMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ClassTypeFormValues>({
    resolver: zodResolver(classTypeSchema),
    defaultValues: type ? classTypeToValues(type) : emptyClassTypeValues(),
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
    reset(type ? classTypeToValues(type) : emptyClassTypeValues());
    setFormError(null);
  }, [open, type, reset]);

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    save.mutate(
      { id: type?.id, body: classTypeValuesToRequest(values) },
      {
        onSuccess: (saved) => {
          toast.success(type ? `${saved.name} saved` : `${saved.name} created`);
          onClose();
        },
        onError: (error) => {
          if (isApiError(error) && error.code === CLASSES_ERROR_CODES.classTypeNameTaken) {
            setError(
              'name',
              { message: 'A class type with this name already exists' },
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
      title={type ? `Edit ${type.name}` : 'New class type'}
      description={
        type ? 'Defaults apply to new schedules; existing classes keep their settings.' : undefined
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={save.isPending}>
            {type ? 'Save changes' : 'Create class type'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError && (
          <WarningBanner variant="danger" title="Could not save the class type">
            {formError}
          </WarningBanner>
        )}
        <FormField label="Name" required error={errors.name?.message}>
          <Input {...register('name')} autoComplete="off" />
        </FormField>
        <FormField
          label="Description"
          error={errors.description?.message}
          hint={`Up to ${DESCRIPTION_MAX_LENGTH} characters`}
        >
          <Textarea {...register('description')} />
        </FormField>

        <fieldset aria-describedby={errors.color ? `${colorLabelId}-error` : undefined}>
          <legend id={colorLabelId} className="mb-2 text-sm font-medium text-carbon-900">
            Colour on the timetable
          </legend>
          <div className="flex flex-wrap gap-2">
            {CLASS_COLORS.map((color) => (
              <label
                key={color}
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm',
                  'has-[:checked]:border-carbon-900 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-carbon-900',
                )}
              >
                <input type="radio" value={color} className="sr-only" {...register('color')} />
                <span
                  aria-hidden="true"
                  className={cn('h-3 w-3 rounded-full', CLASS_COLOR_CLASSES[color].swatch)}
                />
                {CLASS_COLOR_LABEL[color]}
              </label>
            ))}
          </div>
          {errors.color && (
            <p id={`${colorLabelId}-error`} className="mt-1 text-sm text-danger">
              {errors.color.message}
            </p>
          )}
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            label="Default duration (minutes)"
            required
            error={errors.defaultDurationMinutes?.message}
          >
            <Input
              type="number"
              inputMode="numeric"
              min={DURATION_RANGE.min}
              max={DURATION_RANGE.max}
              step={5}
              {...register('defaultDurationMinutes', { valueAsNumber: true })}
            />
          </FormField>
          <FormField label="Default capacity" required error={errors.defaultCapacity?.message}>
            <Input
              type="number"
              inputMode="numeric"
              min={CAPACITY_RANGE.min}
              max={CAPACITY_RANGE.max}
              step={1}
              {...register('defaultCapacity', { valueAsNumber: true })}
            />
          </FormField>
        </div>
        <Switch
          label="Active"
          description="Inactive types keep their classes but cannot be scheduled again."
          checked={watch('active')}
          onCheckedChange={(checked) => setValue('active', checked, { shouldDirty: true })}
        />
      </form>
    </Modal>
  );
}
