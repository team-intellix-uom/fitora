import { Navigate } from 'react-router-dom';

import { useAuth } from '@/lib/auth';

import { canSeeFinanceReports } from '../../access';
import { BILLING_PATHS } from '../../paths';

/** /app/billing/reports opens the first report the user's role may see. */
export default function ReportsIndexPage() {
  const { user } = useAuth();
  return (
    <Navigate
      to={
        canSeeFinanceReports(user?.role)
          ? BILLING_PATHS.reportOutstanding
          : BILLING_PATHS.reportDailyCollection
      }
      replace
    />
  );
}
