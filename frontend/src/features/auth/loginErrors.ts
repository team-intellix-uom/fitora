import { getErrorMessage, toApiError } from '@/lib/api/errors';
import { AUTH_ERROR, isAuthApiError } from '@/lib/auth';
import { formatDateTime } from '@/lib/utils/date';

import { TOKEN_ERROR, type LoginFailureCode } from './types';

export interface ErrorMessage {
  title: string;
  detail?: string;
}

/** Login error → user-facing message, chosen by `code` (docs/api/auth.md). */
export function loginErrorMessage(error: unknown, platform: boolean): ErrorMessage {
  const { code } = toApiError(error);
  switch (code) {
    case AUTH_ERROR.INVALID_CREDENTIALS:
      return {
        title: 'Sign-in failed',
        detail: platform
          ? 'The email or password is incorrect.'
          : 'The gym ID, email or password is incorrect.',
      };
    case AUTH_ERROR.ACCOUNT_LOCKED: {
      const lockedUntil = isAuthApiError(error) ? error.lockedUntil : undefined;
      return {
        title: 'Account temporarily locked',
        detail: lockedUntil
          ? `Too many failed attempts. Try again after ${formatDateTime(lockedUntil)} (Sri Lanka time).`
          : 'Too many failed attempts. Try again later.',
      };
    }
    case AUTH_ERROR.ACCOUNT_DISABLED:
      return {
        title: 'Account deactivated',
        detail: 'Your account has been deactivated. Contact your gym owner to restore access.',
      };
    case AUTH_ERROR.TENANT_NOT_OPERATIONAL:
      return {
        title: 'Gym not active',
        detail:
          "This gym's Fitora account isn't active right now. Contact the gym owner or Fitora support.",
      };
    default:
      return { title: 'Sign-in failed', detail: getErrorMessage(error) };
  }
}

/** Errors of the token links (reset password, invitation, email verification). */
export function tokenErrorMessage(error: unknown): ErrorMessage | null {
  switch (toApiError(error).code) {
    case TOKEN_ERROR.TOKEN_EXPIRED:
      return { title: 'Link expired', detail: 'This link has expired. Request a new one.' };
    case TOKEN_ERROR.TOKEN_INVALID:
      return {
        title: 'Invalid link',
        detail: 'This link is invalid or has already been used.',
      };
    case TOKEN_ERROR.INVITATION_ALREADY_ACCEPTED:
      return {
        title: 'Invitation already accepted',
        detail: 'This invitation has already been used. Sign in with your password.',
      };
    default:
      return null;
  }
}

/** Short reason shown in login-history tables. */
export const LOGIN_FAILURE_LABEL: Record<LoginFailureCode, string> = {
  INVALID_CREDENTIALS: 'Wrong password',
  ACCOUNT_LOCKED: 'Account locked',
  ACCOUNT_DISABLED: 'Account deactivated',
  TENANT_NOT_OPERATIONAL: 'Gym not active',
};
