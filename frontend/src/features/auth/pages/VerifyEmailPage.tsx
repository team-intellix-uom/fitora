import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { Spinner } from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';
import { ROLE_HOME, useAuth } from '@/lib/auth';

import { useVerifyEmailQuery } from '../api';
import { AuthHeading } from '../components/AuthHeading';
import { AuthLink } from '../components/AuthLink';
import { FormAlert } from '../components/FormAlert';
import { tokenErrorMessage } from '../loginErrors';
import { accountPathFor } from '../paths';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const { user, updateUser } = useAuth();
  const verification = useVerifyEmailQuery(token);
  const verifiedEmail = verification.data?.email;

  // A signed-in user verifying their own address: drop the banner straight away.
  useEffect(() => {
    if (verifiedEmail && user && !user.emailVerified && user.email === verifiedEmail) {
      updateUser({ emailVerified: true });
    }
  }, [verifiedEmail, user, updateUser]);

  const continueLink = (
    <AuthLink to={user ? ROLE_HOME[user.role] : ROUTES.auth.login} className="self-center">
      {user ? 'Continue to Fitora' : 'Go to sign in'}
    </AuthLink>
  );

  if (token && verification.isPending) {
    return (
      <div className="flex flex-col items-center gap-4 py-6">
        <Spinner size="lg" label="Verifying your email" />
        <p className="text-sm text-muted">Verifying your email…</p>
      </div>
    );
  }

  if (verification.isSuccess) {
    return (
      <div className="flex flex-col gap-6">
        <AuthHeading title="Email verified" />
        <FormAlert tone="success">
          <strong>{verification.data.email}</strong> is verified. Thanks!
        </FormAlert>
        {continueLink}
      </div>
    );
  }

  const failure = verification.isError
    ? (tokenErrorMessage(verification.error) ?? {
        title: "Couldn't verify your email",
        detail: getErrorMessage(verification.error),
      })
    : { title: 'Invalid link', detail: 'This verification link is incomplete.' };

  return (
    <div className="flex flex-col gap-6">
      <AuthHeading title="Email not verified" />
      <FormAlert title={failure.title}>
        {failure.detail}{' '}
        {user
          ? 'You can send a new verification email from your account page.'
          : 'Sign in to send a new verification email.'}
      </FormAlert>
      {user ? (
        <AuthLink to={accountPathFor(user.role)} className="self-center">
          Go to my account
        </AuthLink>
      ) : (
        continueLink
      )}
    </div>
  );
}
