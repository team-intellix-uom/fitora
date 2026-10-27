import { Navigate } from 'react-router-dom';

import { BILLING_PATHS } from '../paths';

/** /app/billing opens the invoice list (payments join it in step (e)). */
export default function BillingPage() {
  return <Navigate to={BILLING_PATHS.invoices} replace />;
}
