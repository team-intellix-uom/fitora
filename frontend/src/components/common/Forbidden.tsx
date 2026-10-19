import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';

import { buttonVariants } from '@/components/ui/Button';

/** Shown in place of a route the signed-in user's role may not access. */
export function Forbidden() {
  return (
    <div
      role="alert"
      className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-8 text-center"
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-danger-subtle text-danger">
        <ShieldAlert aria-hidden="true" className="h-7 w-7" />
      </span>
      <p className="text-sm font-semibold text-danger">403</p>
      <h1 className="text-2xl font-semibold">Access denied</h1>
      <p className="max-w-md text-sm text-muted">
        Your role does not have permission to view this page. Contact your gym owner if you think
        this is a mistake.
      </p>
      <Link to="/" className={buttonVariants({ variant: 'secondary' })}>
        Back to my home
      </Link>
    </div>
  );
}
