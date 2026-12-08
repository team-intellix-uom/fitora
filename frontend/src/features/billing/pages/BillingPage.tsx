import { Navigate } from 'react-router-dom';

import { BILLING_PATHS } from '../paths';

/** /app/billing opens the invoice list; the Billing tabs switch to payments. */
export default function BillingPage() {
  return <Navigate to={BILLING_PATHS.invoices} replace />;
}
