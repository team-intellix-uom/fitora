import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { z } from 'zod';

import { ROUTES } from '@/app/router/routes';
import { Button, FormField, Input } from '@/components/ui';
import { applyFieldErrors, getErrorMessage } from '@/lib/api/errors';

import { useForgotPasswordMutation } from '../api';
import { AuthHeading } from '../components/AuthHeading';
import { AuthLink } from '../components/AuthLink';
import { FormAlert } from '../components/FormAlert';
import { PLATFORM_LOGIN_PATH } from '../paths';
import { PLATFORM_PARAM, readRememberedSlug } from '../tenantSlug';

const schema = z.object({
  tenantSlug: z.string().trim().toLowerCase(),
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
});

type Values = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const [params] = useSearchParams();
  const platform = params.get(PLATFORM_PARAM) === '1';
  const headingId = useId();
  const request = useForgotPasswordMutation();
  const form = useForm<Values>({
    resolver: zodResolver(
      platform
        ? schema
        : schema.extend({ tenantSlug: schema.shape.tenantSlug.min(1, 'Gym ID is required') }),
    ),
    defaultValues: { tenantSlug: platform ? '' : readRememberedSlug(), email: '' },
  });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = form;
  const loginHref = platform ? PLATFORM_LOGIN_PATH : ROUTES.auth.login;

  const onSubmit = handleSubmit(({ tenantSlug, email }) =>
    request.mutate(platform ? { email } : { tenantSlug, email }, {
      onError: (error) => applyFieldErrors(form, error),
    }),
  );

  if (request.isSuccess) {
    return (
      <div className="flex flex-col gap-6">
        <AuthHeading title="Check your email" />
        <FormAlert tone="success">
          If an account exists for <strong>{request.variables.email}</strong>, we&apos;ve sent a
          link to reset your password. The link expires in 1 hour.
        </FormAlert>
        <AuthLink to={loginHref} className="self-center">
          Back to sign in
        </AuthLink>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <AuthHeading
        id={headingId}
        title="Forgot your password?"
        description="Enter your email and we'll send you a link to set a new one."
      />
      <form
        onSubmit={(e) => void onSubmit(e)}
        noValidate
        aria-labelledby={headingId}
        className="flex flex-col gap-4"
      >
        {request.isError && !errors.email && (
          <FormAlert title="Couldn't send the email">{getErrorMessage(request.error)}</FormAlert>
        )}
        {!platform && (
          <FormField label="Gym ID" error={errors.tenantSlug?.message} required>
            <Input autoComplete="organization" spellCheck={false} {...register('tenantSlug')} />
          </FormField>
        )}
        <FormField label="Email" error={errors.email?.message} required>
          <Input type="email" autoComplete="email" {...register('email')} />
        </FormField>
        <Button type="submit" fullWidth loading={request.isPending}>
          Send reset link
        </Button>
        <AuthLink to={loginHref} className="self-center">
          Back to sign in
        </AuthLink>
      </form>
    </div>
  );
}
