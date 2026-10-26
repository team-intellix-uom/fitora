import { useId } from 'react';
import type { FieldError, UseFormRegisterReturn } from 'react-hook-form';
import { z } from 'zod';

import { FormField } from '@/components/ui';
import { passwordSchema } from '@/lib/auth';

import { PasswordInput } from './PasswordInput';
import { PasswordPolicyChecklist } from './PasswordPolicyChecklist';

/** Zod shape for "new password + confirm"; combine with `passwordsMatch`. */
export function newPasswordShape(email?: string) {
  return {
    newPassword: passwordSchema(email),
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  };
}

/** Refinement for schemas built with `newPasswordShape`: `.refine(...passwordsMatch)`. */
export const passwordsMatch: [
  (values: { newPassword: string; confirmPassword: string }) => boolean,
  z.CustomErrorParams,
] = [
  (values) => values.newPassword === values.confirmPassword,
  { path: ['confirmPassword'], message: 'Passwords do not match' },
];

interface NewPasswordFieldsProps {
  newPassword: UseFormRegisterReturn;
  confirmPassword: UseFormRegisterReturn;
  /** Current value of the new password, for the live checklist. */
  value: string;
  email?: string;
  errors: { newPassword?: FieldError; confirmPassword?: FieldError };
}

/** New + confirm password inputs with the live policy checklist under the first one. */
export function NewPasswordFields({
  newPassword,
  confirmPassword,
  value,
  email,
  errors,
}: NewPasswordFieldsProps) {
  const checklistId = useId();
  return (
    <>
      <div className="flex flex-col gap-2">
        <FormField label="New password" error={errors.newPassword?.message} required>
          <PasswordInput autoComplete="new-password" toggleLabel="new password" {...newPassword} />
        </FormField>
        <PasswordPolicyChecklist id={checklistId} password={value} email={email} />
      </div>
      <FormField label="Confirm new password" error={errors.confirmPassword?.message} required>
        <PasswordInput
          autoComplete="new-password"
          toggleLabel="password confirmation"
          {...confirmPassword}
        />
      </FormField>
    </>
  );
}
