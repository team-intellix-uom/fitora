import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, Card, CardBody, CardFooter, CardHeader, FormField, toast } from '@/components/ui';
import { applyFieldErrors, getErrorMessage, toApiError } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth';

import { useChangePasswordMutation } from '../api';
import { CHANGE_PASSWORD_ERROR } from '../types';

import { NewPasswordFields, newPasswordShape, passwordsMatch } from './NewPasswordFields';
import { PasswordInput } from './PasswordInput';

function changePasswordSchema(email: string) {
  return z
    .object({
      currentPassword: z.string().min(1, 'Enter your current password'),
      ...newPasswordShape(email),
    })
    .refine(...passwordsMatch);
}

type Values = z.infer<ReturnType<typeof changePasswordSchema>>;

const EMPTY: Values = { currentPassword: '', newPassword: '', confirmPassword: '' };

export function ChangePasswordCard() {
  const { user } = useAuth();
  const email = user?.email ?? '';
  const change = useChangePasswordMutation();
  const form = useForm<Values>({
    resolver: zodResolver(changePasswordSchema(email)),
    defaultValues: EMPTY,
  });
  const {
    register,
    handleSubmit,
    watch,
    reset,
    setError,
    formState: { errors },
  } = form;

  const onSubmit = handleSubmit(({ currentPassword, newPassword }) =>
    change.mutate(
      { currentPassword, newPassword },
      {
        onSuccess: () => {
          reset(EMPTY);
          toast.success('Password changed. Your other devices have been signed out.');
        },
        onError: (error) => {
          if (applyFieldErrors(form, error)) return;
          const { code } = toApiError(error);
          if (code === CHANGE_PASSWORD_ERROR.INVALID_CURRENT_PASSWORD) {
            setError(
              'currentPassword',
              { message: 'Current password is incorrect' },
              { shouldFocus: true },
            );
          } else if (code === CHANGE_PASSWORD_ERROR.PASSWORD_UNCHANGED) {
            setError(
              'newPassword',
              { message: 'Choose a password different from the current one' },
              { shouldFocus: true },
            );
          } else {
            toast.error(getErrorMessage(error));
          }
        },
      },
    ),
  );

  return (
    <Card>
      <CardHeader
        title="Change password"
        description="Changing your password signs you out on every other device."
      />
      <form onSubmit={(e) => void onSubmit(e)} noValidate>
        <CardBody className="flex max-w-md flex-col gap-4">
          <FormField label="Current password" error={errors.currentPassword?.message} required>
            <PasswordInput
              autoComplete="current-password"
              toggleLabel="current password"
              {...register('currentPassword')}
            />
          </FormField>
          <NewPasswordFields
            newPassword={register('newPassword')}
            confirmPassword={register('confirmPassword')}
            value={watch('newPassword')}
            email={email}
            errors={errors}
          />
        </CardBody>
        <CardFooter>
          <Button type="submit" loading={change.isPending}>
            Change password
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
