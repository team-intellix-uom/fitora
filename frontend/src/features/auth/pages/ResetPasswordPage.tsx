import { Link, useSearchParams } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';

import { useResetPasswordMutation } from '../api';
import { AuthHeading } from '../components/AuthHeading';
import { FormAlert } from '../components/FormAlert';
import { InvalidLink } from '../components/InvalidLink';
import { SetPasswordForm } from '../components/SetPasswordForm';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const reset = useResetPasswordMutation();

  if (!token) {
    return (
      <InvalidLink
        title="Invalid reset link"
        detail="This password reset link is incomplete. Open the link from the email again, or request a new one."
        actionHref={ROUTES.auth.forgotPassword}
        actionLabel="Request a new link"
      />
    );
  }

  if (reset.isSuccess) {
    return (
      <div className="flex flex-col gap-6">
        <AuthHeading title="Password updated" />
        <FormAlert tone="success">
          Your password has been changed and you have been signed out of all devices. Sign in with
          your new password.
        </FormAlert>
        <Link
          to={ROUTES.auth.login}
          className="text-center text-sm font-medium text-brand-primary hover:underline"
        >
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <AuthHeading
        title="Set a new password"
        description="Choose a password you don't use elsewhere."
      />
      <SetPasswordForm
        submitLabel="Update password"
        pending={reset.isPending}
        error={reset.error}
        onSubmit={(newPassword, onError) => reset.mutate({ token, newPassword }, { onError })}
        tokenErrorAction={
          <Link to={ROUTES.auth.forgotPassword} className="font-medium underline">
            Request a new link
          </Link>
        }
      />
    </div>
  );
}
