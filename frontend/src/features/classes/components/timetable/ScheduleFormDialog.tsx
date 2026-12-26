import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';

import {
  Button,
  Checkbox,
  FormField,
  Input,
  Modal,
  Select,
  toast,
  WarningBanner,
} from '@/components/ui';
import { applyFieldErrors, getErrorMessage, isApiError } from '@/lib/api/errors';
import { cn } from '@/lib/utils/cn';

import {
  MAX_PAGE_SIZE,
  useClassTypesQuery,
  useCreateScheduleMutation,
  useInstructorsQuery,
  useRoomsQuery,
} from '../../api';
import { RECURRENCE_LABEL, WEEKDAY_LABEL } from '../../labels';
import { todayBusinessDate } from '../../lib/dates';
import { RECURRENCES, type IsoWeekday } from '../../types';
import { DURATION_RANGE } from '../settings/settingsSchemas';

import {
  emptyScheduleValues,
  MAX_SCHEDULE_WEEKS,
  scheduleDates,
  scheduleSchema,
  scheduleValuesToRequest,
  type ScheduleFormValues,
} from './scheduleSchema';

const WEEKDAYS: readonly IsoWeekday[] = [1, 2, 3, 4, 5, 6, 7];
const ACTIVE_ONLY = { active: true, size: MAX_PAGE_SIZE };

/** Business-rule errors that belong to one field (docs/api/classes.md#schedules-current-branch). */
const FIELD_OF_CODE: Record<string, keyof ScheduleFormValues> = {
  TYPE_INACTIVE: 'classTypeId',
  CLASS_TYPE_NOT_FOUND: 'classTypeId',
  ROOM_INACTIVE: 'roomId',
  ROOM_NOT_FOUND: 'roomId',
  INSTRUCTOR_NOT_FOUND: 'instructorId',
  CAPACITY_EXCEEDS_ROOM: 'capacity',
  NO_SESSIONS: 'daysOfWeek',
};

export interface ScheduleFormDialogProps {
  onClose: () => void;
  /** Called with the date of the first class created. */
  onCreated: (firstDate: string) => void;
  branchName?: string;
}

/** Schedule a weekly or one-time class (OWNER). Mount it to open it. */
export function ScheduleFormDialog({ onClose, onCreated, branchName }: ScheduleFormDialogProps) {
  const formId = useId();
  const daysErrorId = useId();
  const typesQuery = useClassTypesQuery(ACTIVE_ONLY);
  const roomsQuery = useRoomsQuery(ACTIVE_ONLY);
  const instructorsQuery = useInstructorsQuery();
  const create = useCreateScheduleMutation();
  const [formError, setFormError] = useState<string | null>(null);

  const types = typesQuery.data?.content ?? [];
  const roomPage = roomsQuery.data;
  const rooms = useMemo(() => roomPage?.content ?? [], [roomPage]);
  const schema = useMemo(() => scheduleSchema(rooms), [rooms]);

  const form = useForm<ScheduleFormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyScheduleValues(),
  });
  const {
    register,
    watch,
    setValue,
    setError,
    handleSubmit,
    formState: { errors, isSubmitted },
  } = form;

  const values = watch();
  const weekly = values.recurrence === 'WEEKLY';
  const room = rooms.find((r) => r.id === values.roomId);
  const classCount = scheduleDates(values).length;
  const failedOptions = [typesQuery, roomsQuery, instructorsQuery].filter((q) => q.isError);

  function onTypeChange(id: string) {
    const type = types.find((t) => t.id === id);
    if (!type) return;
    setValue('durationMinutes', type.defaultDurationMinutes, { shouldValidate: isSubmitted });
    setValue('capacity', type.defaultCapacity, { shouldValidate: isSubmitted });
  }

  function toggleDay(day: IsoWeekday, checked: boolean) {
    const others = values.daysOfWeek.filter((d) => d !== day);
    setValue('daysOfWeek', checked ? [...others, day] : others, {
      shouldDirty: true,
      shouldValidate: isSubmitted,
    });
  }

  const onSubmit = handleSubmit((submitted) => {
    setFormError(null);
    create.mutate(scheduleValuesToRequest(submitted), {
      onSuccess: (schedule) => {
        const n = schedule.sessionCount;
        toast.success(
          `${schedule.classType.name} scheduled: ${n} ${n === 1 ? 'class' : 'classes'} created`,
        );
        onCreated(scheduleDates(submitted)[0] ?? submitted.startDate);
        onClose();
      },
      onError: (error) => {
        const field = isApiError(error) ? FIELD_OF_CODE[error.code] : undefined;
        if (field) setError(field, { message: getErrorMessage(error) }, { shouldFocus: true });
        else if (!applyFieldErrors(form, error)) setFormError(getErrorMessage(error));
      },
    });
  });

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="New class"
      description={branchName && `The class is added to ${branchName}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={create.isPending}>
            Schedule class
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError && (
          <WarningBanner variant="danger" title="Could not schedule the class">
            {formError}
          </WarningBanner>
        )}
        {failedOptions.length > 0 && (
          <WarningBanner
            variant="danger"
            title="Could not load the form’s options"
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => failedOptions.forEach((q) => void q.refetch())}
              >
                Try again
              </Button>
            }
          />
        )}

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-carbon-900">Repeats</legend>
          <div className="flex flex-wrap gap-2">
            {RECURRENCES.map((recurrence) => (
              <label
                key={recurrence}
                className={cn(
                  'cursor-pointer rounded-lg border border-border px-4 py-2 text-sm',
                  'has-[:checked]:border-carbon-900 has-[:checked]:font-semibold',
                  'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-carbon-900',
                )}
              >
                <input
                  type="radio"
                  value={recurrence}
                  className="sr-only"
                  {...register('recurrence')}
                />
                {RECURRENCE_LABEL[recurrence]}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Class type" required error={errors.classTypeId?.message}>
            <Select
              placeholder="Choose a class type"
              {...register('classTypeId', {
                onChange: (e: { target: { value: string } }) => onTypeChange(e.target.value),
              })}
            >
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Instructor" required error={errors.instructorId?.message}>
            <Select placeholder="Choose an instructor" {...register('instructorId')}>
              {instructorsQuery.data?.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.fullName}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField
            label="Room"
            required
            error={errors.roomId?.message}
            hint={
              roomsQuery.isSuccess && rooms.length === 0
                ? 'This branch has no active rooms. Add one in Settings first.'
                : undefined
            }
          >
            <Select placeholder="Choose a room" {...register('roomId')}>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField
            label="Capacity"
            required
            error={errors.capacity?.message}
            hint={room && `${room.name} holds at most ${room.capacity} people`}
          >
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={room?.capacity}
              step={1}
              {...register('capacity', { valueAsNumber: true })}
            />
          </FormField>
        </div>

        {weekly && (
          <fieldset aria-describedby={errors.daysOfWeek ? daysErrorId : undefined}>
            <legend className="mb-2 text-sm font-medium text-carbon-900">Days</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-3">
              {WEEKDAYS.map((day) => (
                <Checkbox
                  key={day}
                  label={WEEKDAY_LABEL[day]}
                  checked={values.daysOfWeek.includes(day)}
                  invalid={!!errors.daysOfWeek}
                  onChange={(e) => toggleDay(day, e.target.checked)}
                />
              ))}
            </div>
            {errors.daysOfWeek && (
              <p id={daysErrorId} role="alert" className="mt-1.5 text-xs font-medium text-danger">
                {errors.daysOfWeek.message}
              </p>
            )}
          </fieldset>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label={weekly ? 'Start date' : 'Class date'}
            required
            error={errors.startDate?.message}
          >
            <Input type="date" min={todayBusinessDate()} {...register('startDate')} />
          </FormField>
          {weekly && (
            <FormField
              label="End date"
              required
              error={errors.endDate?.message}
              hint={`At most ${MAX_SCHEDULE_WEEKS} weeks after the start date`}
            >
              <Input type="date" min={values.startDate} {...register('endDate')} />
            </FormField>
          )}
          <FormField label="Start time" required error={errors.startTime?.message}>
            <Input type="time" {...register('startTime', { deps: ['durationMinutes'] })} />
          </FormField>
          <FormField label="Duration (minutes)" required error={errors.durationMinutes?.message}>
            <Input
              type="number"
              inputMode="numeric"
              min={DURATION_RANGE.min}
              max={DURATION_RANGE.max}
              step={5}
              {...register('durationMinutes', { valueAsNumber: true })}
            />
          </FormField>
        </div>
        {weekly && classCount > 0 && (
          <p aria-live="polite" className="text-sm text-muted">
            Creates {classCount} {classCount === 1 ? 'class' : 'classes'}.
          </p>
        )}
      </form>
    </Modal>
  );
}
