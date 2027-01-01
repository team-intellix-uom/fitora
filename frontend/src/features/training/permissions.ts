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

export interface PackagePermissions {
  /** Create, edit, archive, restore and delete packages. */
  canManage: boolean;
  /** Sell a package to a member. */
  canSell: boolean;
}

/** FINANCE (and anyone else who can open the page) only reads. */
export function packagePermissions(
  user: Pick<AuthUser, 'role'> | null | undefined,
): PackagePermissions {
  const role = user?.role;
  return {
    canManage: role === 'OWNER',
    canSell: role === 'OWNER' || role === 'RECEPTIONIST',
  };
}

export interface SessionPermissions {
  canBook: boolean;
  canReschedule: boolean;
  canCancel: boolean;
}

/** Booking, rescheduling and cancelling are front-desk actions (docs/api/training.md#roles). */
export function sessionPermissions(
  user: Pick<AuthUser, 'role'> | null | undefined,
): SessionPermissions {
  const frontDesk = user?.role === 'OWNER' || user?.role === 'RECEPTIONIST';
  return { canBook: frontDesk, canReschedule: frontDesk, canCancel: frontDesk };
}
