import { z } from 'zod';

import {
  CLASS_COLORS,
  type ClassType,
  type Room,
  type SaveClassTypeRequest,
  type SaveRoomRequest,
} from '../../types';

/** Limits from docs/api/classes.md#rooms-current-branch and #class-types-tenant-wide. */
export const NAME_MAX_LENGTH = 60;
export const DESCRIPTION_MAX_LENGTH = 500;
export const CAPACITY_RANGE = { min: 1, max: 500 } as const;
export const DURATION_RANGE = { min: 15, max: 240 } as const;

const name = z
  .string()
  .trim()
  .min(1, 'Name is required')
  .max(NAME_MAX_LENGTH, `Use ${NAME_MAX_LENGTH} characters or fewer`);

const wholeNumber = ({ min, max }: { min: number; max: number }, message: string) =>
  z.number({ invalid_type_error: message }).int(message).min(min, message).max(max, message);

const capacity = wholeNumber(
  CAPACITY_RANGE,
  `Enter a whole number from ${CAPACITY_RANGE.min} to ${CAPACITY_RANGE.max}`,
);

// ---------------------------------------------------------------------------
// Room
// ---------------------------------------------------------------------------

export const roomSchema = z.object({ name, capacity, active: z.boolean() });
export type RoomFormValues = z.infer<typeof roomSchema>;

export const emptyRoomValues = (): RoomFormValues => ({ name: '', capacity: 20, active: true });

export const roomToValues = ({ name, capacity, active }: Room): RoomFormValues => ({
  name,
  capacity,
  active,
});

export const roomValuesToRequest = (values: RoomFormValues): SaveRoomRequest => ({
  name: values.name.trim(),
  capacity: values.capacity,
  active: values.active,
});

// ---------------------------------------------------------------------------
// Class type
// ---------------------------------------------------------------------------

export const classTypeSchema = z.object({
  name,
  description: z
    .string()
    .max(DESCRIPTION_MAX_LENGTH, `Use ${DESCRIPTION_MAX_LENGTH} characters or fewer`),
  color: z.enum(CLASS_COLORS, { message: 'Choose a colour' }),
  defaultDurationMinutes: wholeNumber(
    DURATION_RANGE,
    `Enter ${DURATION_RANGE.min} to ${DURATION_RANGE.max} minutes`,
  ),
  defaultCapacity: capacity,
  active: z.boolean(),
});
export type ClassTypeFormValues = z.infer<typeof classTypeSchema>;

export const emptyClassTypeValues = (): ClassTypeFormValues => ({
  name: '',
  description: '',
  color: 'BRAND',
  defaultDurationMinutes: 60,
  defaultCapacity: 20,
  active: true,
});

export const classTypeToValues = (type: ClassType): ClassTypeFormValues => ({
  name: type.name,
  description: type.description ?? '',
  color: type.color,
  defaultDurationMinutes: type.defaultDurationMinutes,
  defaultCapacity: type.defaultCapacity,
  active: type.active,
});

export const classTypeValuesToRequest = (values: ClassTypeFormValues): SaveClassTypeRequest => ({
  name: values.name.trim(),
  description: values.description.trim() || null,
  color: values.color,
  defaultDurationMinutes: values.defaultDurationMinutes,
  defaultCapacity: values.defaultCapacity,
  active: values.active,
});
