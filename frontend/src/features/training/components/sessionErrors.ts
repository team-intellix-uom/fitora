import { getErrorMessage, isApiError } from '@/lib/api/errors';

import { TRAINING_ERROR_CODES } from '../types';

export const SLOT_TAKEN_MESSAGE = 'That time was just taken. Choose another.';

/** TRAINER_SLOT_TAKEN or MEMBER_SLOT_TAKEN: someone booked the slot first. */
export function isSlotTaken(error: unknown): boolean {
  return (
    isApiError(error) &&
    (error.code === TRAINING_ERROR_CODES.trainerSlotTaken ||
      error.code === TRAINING_ERROR_CODES.memberSlotTaken)
  );
}

/** Banner text for a failed book, reschedule or cancel. */
export function sessionErrorMessage(error: unknown): string {
  if (isSlotTaken(error)) return SLOT_TAKEN_MESSAGE;
  if (isApiError(error) && error.code === TRAINING_ERROR_CODES.invalidStatusTransition)
    return 'This session has started or is no longer booked, so it cannot be changed.';
  return getErrorMessage(error);
}
