import { Construction, LayoutList, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';

import { formatFeatureMeta, PageHeader } from '@/components/common';
import { buttonVariants, EmptyState } from '@/components/ui';
import { useAuth } from '@/lib/auth';

import { featureMeta } from '../meta';
import { MEMBERSHIPS_PATHS } from '../paths';

// TODO(memberships): step 4 replaces the placeholder body with the expiring list.
export default function MembershipsPage() {
  const { user } = useAuth();
  return (
    <>
      <PageHeader
        title="Memberships"
        eyebrow={formatFeatureMeta(featureMeta)}
        actions={
          <div className="flex flex-wrap gap-2">
            {user?.role === 'OWNER' && (
              <Link
                to={MEMBERSHIPS_PATHS.plans}
                className={buttonVariants({ variant: 'secondary' })}
              >
                <LayoutList aria-hidden="true" className="h-4 w-4" />
                Membership plans
              </Link>
            )}
            {(user?.role === 'OWNER' || user?.role === 'RECEPTIONIST') && (
              <Link to={MEMBERSHIPS_PATHS.sell} className={buttonVariants()}>
                <Plus aria-hidden="true" className="h-4 w-4" />
                Sell membership
              </Link>
            )}
          </div>
        }
      />
      <EmptyState
        icon={Construction}
        title="Coming soon"
        description="The expiring memberships list is being built here."
      />
    </>
  );
}
