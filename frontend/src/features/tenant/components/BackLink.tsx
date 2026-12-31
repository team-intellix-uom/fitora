import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

/** "← Gyms" above a page title. */
export function BackLink({ to, children }: { to: string; children: string }) {
  return (
    <Link
      to={to}
      className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-carbon-900"
    >
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />
      {children}
    </Link>
  );
}
