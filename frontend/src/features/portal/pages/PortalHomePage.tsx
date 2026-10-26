import { PageHeader } from '@/components/common';
import { Card, CardBody, Skeleton } from '@/components/ui';
import { NotificationBell } from '@/features/notifications';

import { useMyDashboardQuery } from '../api';
import { BalanceBanner } from '../components/BalanceBanner';
import { LoadError } from '../components/LoadError';
import { MembershipStatusCard } from '../components/MembershipStatusCard';

function HomeSkeleton() {
  return (
    <Card>
      <CardBody className="flex flex-col gap-4">
        <span className="sr-only">Loading your membership</span>
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-6 w-48" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
        <Skeleton className="h-10 w-full sm:w-40" />
      </CardBody>
    </Card>
  );
}

export default function PortalHomePage() {
  const dashboard = useMyDashboardQuery();

  return (
    <>
      <PageHeader
        title="Home"
        description="Your membership at a glance."
        actions={<NotificationBell />}
      />
      <div className="flex flex-col gap-4">
        {dashboard.isPending ? (
          <HomeSkeleton />
        ) : dashboard.isError ? (
          <LoadError
            message="We couldn't load your membership."
            onRetry={() => void dashboard.refetch()}
          />
        ) : (
          <>
            <BalanceBanner amount={dashboard.data.outstandingBalance} />
            <MembershipStatusCard membership={dashboard.data.membership} />
          </>
        )}
      </div>
    </>
  );
}
