// CONTRACT: actions and entity types listed in docs/api/auth.md (auth module).
// Other modules add their own; unknown values still display via humanize().

export const AUDIT_ACTIONS = [
  'LOGIN_SUCCEEDED',
  'LOGIN_FAILED',
  'LOGOUT',
  'LOGOUT_ALL',
  'PASSWORD_CHANGED',
  'PASSWORD_RESET',
  'SESSION_REVOKED',
  'USER_INVITED',
  'USER_UPDATED',
  'USER_ACTIVATED',
  'USER_DEACTIVATED',
  'INVITATION_ACCEPTED',
  'EMAIL_VERIFIED',
] as const;

export const AUDIT_ENTITY_TYPES = ['USER', 'SESSION', 'MEMBER', 'PAYMENT'] as const;

/** "USER_INVITED" → "User invited" */
export function humanize(code: string): string {
  const words = code.toLowerCase().split('_').filter(Boolean).join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
