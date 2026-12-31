import type { UUID } from '@/lib/api/types';
import type { AuthUser } from '@/lib/auth';

/** What the signed-in user may change on a trainer (docs/api/training.md#roles). */
export interface TrainerPermissions {
  /** Bio, photo, qualifications, specialisations. */
  canEditProfile: boolean;
  /** Branches and active; OWNER only. */
  canEditAdminFields: boolean;
  canDeactivate: boolean;
  /** Weekly availability and leave. */
  canEditSchedule: boolean;
}

const NONE: TrainerPermissions = {
  canEditProfile: false,
  canEditAdminFields: false,
  canDeactivate: false,
  canEditSchedule: false,
};

export function trainerPermissions(
  user: Pick<AuthUser, 'id' | 'role'> | null | undefined,
  trainerId: UUID,
): TrainerPermissions {
  if (user?.role === 'OWNER') {
    return {
      canEditProfile: true,
      canEditAdminFields: true,
      canDeactivate: true,
      canEditSchedule: true,
    };
  }
  if (user?.role === 'TRAINER' && user.id === trainerId) {
    return { ...NONE, canEditProfile: true, canEditSchedule: true };
  }
  return NONE;
}

/** Only the owner adds trainer profiles. */
export const canAddTrainer = (user: Pick<AuthUser, 'role'> | null | undefined) =>
  user?.role === 'OWNER';
