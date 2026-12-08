import { PlaceholderPage } from '@/components/common';
import { useAuth } from '@/lib/auth';

import { OwnerDashboard } from '../dashboards/owner';
import { featureMeta } from '../meta';

export default function DashboardPage() {
  const { hasRole } = useAuth();
  if (hasRole('OWNER')) return <OwnerDashboard />;
  return <PlaceholderPage title="Dashboard" meta={featureMeta} />;
}
