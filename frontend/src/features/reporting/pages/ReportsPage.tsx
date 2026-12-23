import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

import { PageHeader } from '@/components/common';

import { REPORT_LINKS } from '../reportLinks';

/** /app/reports: one card per report the OWNER and FINANCE roles can open. */
export default function ReportsPage() {
  return (
    <>
      <PageHeader title="Reports" description="Pick a report to view, export or print." />
      <ul aria-label="Reports" className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {REPORT_LINKS.map(({ title, description, to, icon: Icon }) => (
          <li key={to} className="min-w-0">
            <Link
              to={to}
              className="flex h-full items-start gap-4 rounded-xl border border-border bg-surface p-6 shadow-card hover:border-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-carbon-900"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-primary">
                <Icon aria-hidden="true" className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-section font-semibold text-carbon-900">{title}</span>
                <span className="mt-1 block text-body text-muted">{description}</span>
              </span>
              <ChevronRight aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
