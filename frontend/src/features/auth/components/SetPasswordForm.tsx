import { zodResolver } from '@hookform/resolvers/zod';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';

import { ROUTES } from '@/app/router/routes';
import { Button } from '@/components/ui';
import { applyFieldErrors, getErrorMessage } from '@/lib/api/errors';

import { tokenErrorMessage } from '../loginErrors';

import { FormAlert } from './FormAlert';
import { NewPasswordFields, newPasswordShape, passwordsMatch } from './NewPasswordFields';

const schema = z.object(newPasswordShape()).refine(...passwordsMatch);

type Values = z.infer<typeof schema>;

interface SetPasswordFormProps {
  submitLabel: string;
  pending: boolean;
  /** Last submit error (token errors get their own message). */
  error: unknown;
  /** Called with the new password; call `onError` with the request error. */
  onSubmit: (newPassword: string, onError: (error: unknown) => void) => void;
  /** Link under a token error, e.g. "Request a new link". */
  tokenErrorAction?: ReactNode;
}

/** New password + confirm with the live policy checklist, for token links. */
export function SetPasswordForm({
  submitLabel,
  pending,
  error,
  onSubmit,
  tokenErrorAction,
}: SetPasswordFormProps) {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = form;

  const submit = handleSubmit(({ newPassword }) =>
    onSubmit(newPassword, (err) => applyFieldErrors(form, err)),
  );

  const tokenError = error ? tokenErrorMessage(error) : null;
  const showGenericError = !!error && !tokenError && !errors.newPassword;

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
      {tokenError && (
        <FormAlert title={tokenError.title}>
          {tokenError.detail} {tokenErrorAction}
        </FormAlert>
      )}
      {showGenericError && <FormAlert>{getErrorMessage(error)}</FormAlert>}
      <NewPasswordFields
        newPassword={register('newPassword')}
        confirmPassword={register('confirmPassword')}
        value={watch('newPassword')}
        errors={errors}
      />
      <Button type="submit" fullWidth loading={pending}>
        {submitLabel}
      </Button>
      <Link
        to={ROUTES.auth.login}
        className="text-center text-sm font-medium text-brand-primary hover:underline"
      >
        Back to sign in
      </Link>
    </form>
  );
}
