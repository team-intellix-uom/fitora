import { isRouteErrorResponse, useRouteError } from 'react-router-dom';

import { ErrorFallback, NotFound } from '@/components/common';

/** errorElement for the root route: loader/lazy-chunk failures and render errors. */
export function RouteError() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  return <ErrorFallback error={error} />;
}
