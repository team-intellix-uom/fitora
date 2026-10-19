import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';

import { buttonVariants } from '@/components/ui/Button';

export function NotFound() {
  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-page p-8 text-center"
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-subtle text-brand-primary">
        <Compass aria-hidden="true" className="h-7 w-7" />
      </span>
      <p className="text-sm font-semibold text-brand-primary">404</p>
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="max-w-md text-sm text-muted">
        The page you are looking for does not exist or has been moved.
      </p>
      <Link to="/" className={buttonVariants({ variant: 'primary' })}>
        Go to home
      </Link>
    </main>
  );
}
