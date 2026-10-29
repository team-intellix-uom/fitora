import { LayoutList, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import { buttonVariants } from '@/components/ui';
import { useAuth } from '@/lib/auth';

import { featureMeta } from '../meta';
import { MEMBERSHIPS_PATHS } from '../paths';

import { ExpiringMemberships } from './ExpiringMembershipsPage';

/** /app/memberships: who needs renewing, plus the way to plans and selling. */
export default function MembershipsPage() {
  const { user } = useAuth();
  return (
    <>
      <PageHeader
        title="Memberships"
        eyebrow={`Module ${featureMeta.module} · ${featureMeta.name}`}
        description="Memberships ending soon. Renew them here or export the list for follow-up calls."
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
      <ExpiringMemberships />
    </>
  );
}
