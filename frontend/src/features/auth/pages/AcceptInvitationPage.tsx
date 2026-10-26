import { useId } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { ROLE_HOME, useAuth } from '@/lib/auth';

import { useAcceptInvitationMutation } from '../api';
import { AuthHeading } from '../components/AuthHeading';
import { InvalidLink } from '../components/InvalidLink';
import { SetPasswordForm } from '../components/SetPasswordForm';

export default function AcceptInvitationPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const headingId = useId();
  const navigate = useNavigate();
  const { startSession } = useAuth();
  const accept = useAcceptInvitationMutation();

  if (!token) {
    return (
      <InvalidLink
        title="Invalid invitation link"
        detail="This invitation link is incomplete. Open the link from the invitation email again, or ask your gym owner to resend it."
        actionHref={ROUTES.auth.login}
        actionLabel="Back to sign in"
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <AuthHeading
        id={headingId}
        title="Welcome to Fitora"
        description="Set a password to activate your account."
      />
      <SetPasswordForm
        labelledBy={headingId}
        submitLabel="Activate account"
        pending={accept.isPending}
        error={accept.error}
        onSubmit={(newPassword, onError) =>
          accept.mutate(
            { token, newPassword },
            {
              onSuccess: (response) => {
                const user = startSession(response);
                navigate(ROLE_HOME[user.role], { replace: true });
              },
              onError,
            },
          )
        }
        tokenErrorAction={
          <Link to={ROUTES.auth.login} className="font-medium underline">
            Go to sign in
          </Link>
        }
      />
    </div>
  );
}
