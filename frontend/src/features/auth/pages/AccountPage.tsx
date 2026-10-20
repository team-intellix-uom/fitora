import { PageHeader } from '@/components/common';
import { Card, CardBody, CardHeader } from '@/components/ui';
import { ROLE_LABEL, useAuth } from '@/lib/auth';

import { useLoginHistoryQuery } from '../api';
import { ChangePasswordCard } from '../components/ChangePasswordCard';
import { EmailVerificationBanner } from '../components/EmailVerificationBanner';
import { LoginHistoryTable } from '../components/LoginHistoryTable';
import { SessionsCard } from '../components/SessionsCard';

const HISTORY_PAGE = { page: 0, size: 10 };

export default function AccountPage() {
  const { user } = useAuth();
  const history = useLoginHistoryQuery(HISTORY_PAGE);

  if (!user) return null;

  return (
    <>
      <PageHeader title="My account" description="Your sign-in details and security settings." />
      <EmailVerificationBanner />
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader title="Profile" />
          <CardBody>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted">Name</dt>
                <dd className="font-medium text-carbon-900">{user.fullName}</dd>
              </div>
              <div>
                <dt className="text-muted">Email</dt>
                <dd className="font-medium text-carbon-900">{user.email}</dd>
              </div>
              <div>
                <dt className="text-muted">Role</dt>
                <dd className="font-medium text-carbon-900">{ROLE_LABEL[user.role]}</dd>
              </div>
              {user.tenantName && (
                <div>
                  <dt className="text-muted">Gym</dt>
                  <dd className="font-medium text-carbon-900">{user.tenantName}</dd>
                </div>
              )}
            </dl>
          </CardBody>
        </Card>

        <ChangePasswordCard />
        <SessionsCard />

        <Card>
          <CardHeader
            title="Recent sign-ins"
            description="The last 10 attempts to sign in to your account."
          />
          <CardBody>
            <LoginHistoryTable
              items={history.data?.content}
              isLoading={history.isPending}
              caption="Your recent sign-ins"
            />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
