import { MailWarning } from 'lucide-react';

import { Button, toast } from '@/components/ui';
import { useAuth } from '@/lib/auth';

import { useResendVerificationMutation } from '../api';

/**
 * Shown while the signed-in user's email is unverified. Exported from the
 * feature index so the app shell can mount it above page content.
 */
export function EmailVerificationBanner() {
  const { user } = useAuth();
  const resend = useResendVerificationMutation();

  if (!user || user.emailVerified) return null;

  return (
    <div
      role="status"
      className="mb-6 flex flex-col gap-3 rounded-lg bg-warning-subtle px-4 py-3 text-sm text-warning sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="flex items-start gap-2">
        <MailWarning aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Please verify <strong>{user.email}</strong>. Check your inbox for the verification link.
        </span>
      </p>
      <Button
        variant="secondary"
        size="sm"
        loading={resend.isPending}
        disabled={resend.isSuccess}
        onClick={() =>
          resend.mutate(undefined, {
            onSuccess: () => toast.success(`Verification email sent to ${user.email}`),
          })
        }
      >
        {resend.isSuccess ? 'Email sent' : 'Resend email'}
      </Button>
    </div>
  );
}
