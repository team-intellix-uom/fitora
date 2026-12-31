import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';

import { Button, FormField, Input, Select, toast, WarningBanner } from '@/components/ui';
import { applyFieldErrors, getErrorMessage } from '@/lib/api/errors';

import { useSaveAvailabilityMutation } from '../api';
import { DAY_LABEL, timeRange } from '../labels';
import { openingHoursFor, SLOT_STEP_MINUTES } from '../lib/rules';
import { fromMinutes, toMinutes } from '../lib/time';
import { DAYS_OF_WEEK, type DayOfWeek, type Trainer, type TrainerAvailability } from '../types';

import {
  availabilitySchema,
  MAX_SLOTS,
  sortSlots,
  type AvailabilityFormValues,
} from './availabilitySchema';
import { Drawer } from './Drawer';

export interface AvailabilityEditorProps {
  open: boolean;
  onClose: () => void;
  trainer: Trainer;
  availability: TrainerAvailability;
}

/** A new slot: the first four hours the branch is open that day (or 06:00–10:00). */
const DEFAULT_SLOT_MINUTES = 240;

/**
 * Weekly availability, replaced as a whole (PUT /trainers/{userId}/availability).
 * Overlaps and opening hours are checked here first; server 422s land on the same rows.
 */
export function AvailabilityEditor({
  open,
  onClose,
  trainer,
  availability,
}: AvailabilityEditorProps) {
  const formId = useId();
  const save = useSaveAvailabilityMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const { openingHours } = availability;
  const schema = useMemo(() => availabilitySchema(openingHours), [openingHours]);
  const form = useForm<AvailabilityFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { slots: sortSlots(availability.slots) },
  });
  const {
    control,
    register,
    reset,
    handleSubmit,
    formState: { errors, isDirty },
  } = form;
  const slots = useFieldArray({ control, name: 'slots' });

  useEffect(() => {
    if (!open) return;
    reset({ slots: sortSlots(availability.slots) });
    setFormError(null);
  }, [open, availability.slots, reset]);

  const branchName = (id: string) =>
    trainer.branchNames[trainer.branchIds.indexOf(id)] ?? 'Unknown branch';
  const singleBranch = trainer.branchIds.length === 1;
  const firstBranch = trainer.branchIds[0] ?? '';

  const hoursHint = (day: DayOfWeek) => {
    const parts = trainer.branchIds.map((id) => {
      const h = openingHoursFor(openingHours, id, day);
      const hours = h ? timeRange(h.open, h.close) : 'closed';
      return singleBranch ? hours : `${branchName(id)} ${hours}`;
    });
    return `Open ${parts.join(' · ')}`;
  };

  const addSlot = (day: DayOfWeek) => {
    const h = openingHoursFor(openingHours, firstBranch, day);
    const start = h ? toMinutes(h.open) : 6 * 60;
    const end = Math.min(start + DEFAULT_SLOT_MINUTES, h ? toMinutes(h.close) : 22 * 60);
    slots.append({
      dayOfWeek: day,
      start: fromMinutes(start),
      end: fromMinutes(end),
      branchId: firstBranch,
    });
  };

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    save.mutate(
      { id: trainer.userId, body: { slots: values.slots } },
      {
        onSuccess: () => {
          toast.success('Availability saved');
          onClose();
        },
        onError: (error) => {
          if (!applyFieldErrors(form, error)) setFormError(getErrorMessage(error));
        },
      },
    );
  });

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Edit weekly availability"
      description="Times are Colombo time. Existing bookings are not changed."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={save.isPending} disabled={!isDirty}>
            Save availability
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        {formError && (
          <WarningBanner variant="danger" title="Could not save the availability">
            {formError}
          </WarningBanner>
        )}
        {DAYS_OF_WEEK.map((day) => {
          const rows = slots.fields
            .map((field, index) => ({ field, index }))
            .filter(({ field }) => field.dayOfWeek === day);
          return (
            <fieldset key={day} className="flex flex-col gap-2 border-b border-border pb-4">
              <legend className="text-sm font-semibold text-carbon-900">{DAY_LABEL[day]}</legend>
              <p className="text-xs text-muted">{hoursHint(day)}</p>
              {rows.length === 0 && <p className="text-sm text-muted">Not available</p>}
              {rows.map(({ field, index }, n) => {
                const e = errors.slots?.[index];
                // Row-level: the resolver files it under `root`, setError (server) on the row.
                const rowError = e?.root?.message ?? e?.message;
                const label = `${DAY_LABEL[day]} slot ${n + 1}`;
                return (
                  <div
                    key={field.id}
                    role="group"
                    aria-label={label}
                    className="flex flex-col gap-1"
                  >
                    <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 sm:grid-cols-[1fr_1fr_1.4fr_auto]">
                      <FormField label="From" error={e?.start?.message}>
                        <Input
                          type="time"
                          step={SLOT_STEP_MINUTES * 60}
                          {...register(`slots.${index}.start`)}
                        />
                      </FormField>
                      <FormField label="To" error={e?.end?.message}>
                        <Input
                          type="time"
                          step={SLOT_STEP_MINUTES * 60}
                          {...register(`slots.${index}.end`)}
                        />
                      </FormField>
                      {singleBranch ? (
                        <p className="hidden pb-2 text-sm text-muted sm:block">
                          {branchName(firstBranch)}
                        </p>
                      ) : (
                        <FormField
                          label="Branch"
                          error={e?.branchId?.message}
                          className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto"
                        >
                          <Select {...register(`slots.${index}.branchId`)}>
                            {trainer.branchIds.map((id) => (
                              <option key={id} value={id}>
                                {branchName(id)}
                              </option>
                            ))}
                          </Select>
                        </FormField>
                      )}
                      <Button
                        variant="tertiary"
                        size="icon"
                        aria-label={`Remove ${label}`}
                        onClick={() => slots.remove(index)}
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </Button>
                    </div>
                    {rowError && (
                      <p role="alert" className="text-xs font-medium text-danger">
                        {rowError}
                      </p>
                    )}
                  </div>
                );
              })}
              <Button
                variant="tertiary"
                size="sm"
                leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
                disabled={slots.fields.length >= MAX_SLOTS || !firstBranch}
                onClick={() => addSlot(day)}
                className="self-start"
                aria-label={`Add ${DAY_LABEL[day]} slot`}
              >
                Add slot
              </Button>
            </fieldset>
          );
        })}
        {errors.slots?.message && (
          <p role="alert" className="text-sm text-danger">
            {errors.slots.message}
          </p>
        )}
      </form>
    </Drawer>
  );
}
