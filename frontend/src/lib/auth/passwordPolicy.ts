import { z } from 'zod';

// CONTRACT: password policy from docs/api/auth.md. Rule ids match the backend's
// PASSWORD_POLICY fieldErrors[].code.

export const PASSWORD_MIN_LENGTH = 8;

export type PasswordRuleId = 'TOO_SHORT' | 'NEEDS_LETTER' | 'NEEDS_NUMBER' | 'EQUALS_EMAIL';

interface PasswordRule {
  id: PasswordRuleId;
  /** Checklist wording (what a good password does). */
  label: string;
  /** Validation message when the rule fails. */
  message: string;
  test: (password: string, email: string) => boolean;
}

const sameAsEmail = (password: string, email: string) =>
  password.trim().toLowerCase() === email.trim().toLowerCase();

export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: 'TOO_SHORT',
    label: `At least ${PASSWORD_MIN_LENGTH} characters`,
    message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
    test: (password) => password.length >= PASSWORD_MIN_LENGTH,
  },
  {
    id: 'NEEDS_LETTER',
    label: 'Contains a letter',
    message: 'Password must contain a letter',
    test: (password) => /\p{L}/u.test(password),
  },
  {
    id: 'NEEDS_NUMBER',
    label: 'Contains a number',
    message: 'Password must contain a number',
    test: (password) => /\d/.test(password),
  },
  {
    id: 'EQUALS_EMAIL',
    label: 'Is not your email address',
    message: 'Password must not be your email address',
    test: (password, email) => password.length > 0 && !sameAsEmail(password, email),
  },
];

export interface PasswordRuleResult {
  id: PasswordRuleId;
  label: string;
  passed: boolean;
}

/**
 * Live checklist state. The email rule is only listed when the email is known
 * (it is not on the reset-password screen; the server still enforces it).
 */
export function evaluatePassword(password: string, email?: string): PasswordRuleResult[] {
  return PASSWORD_RULES.filter((rule) => rule.id !== 'EQUALS_EMAIL' || !!email).map((rule) => ({
    id: rule.id,
    label: rule.label,
    passed: rule.test(password, email ?? ''),
  }));
}

/** Zod schema for a new password; reports the first failing rule. */
export function passwordSchema(email?: string) {
  return z.string().superRefine((password, ctx) => {
    const failed = PASSWORD_RULES.find(
      (rule) => (rule.id !== 'EQUALS_EMAIL' || !!email) && !rule.test(password, email ?? ''),
    );
    if (failed) ctx.addIssue({ code: z.ZodIssueCode.custom, message: failed.message });
  });
}
