import { ChevronRight, GitBranch } from 'lucide-react';
import { Link } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { PageHeader } from '@/components/common';
import { Card } from '@/components/ui';

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Manage how your gym is set up on Fitora." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="transition-colors hover:border-brand-primary">
          <Link
            to={ROUTES.app.branches}
            className="flex items-center gap-4 rounded-xl p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-brand-primary">
              <GitBranch aria-hidden="true" className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium text-carbon-900">Branches</span>
              <span className="block text-sm text-muted">Add branches and edit their details</span>
            </span>
            <ChevronRight aria-hidden="true" className="h-5 w-5 text-muted" />
          </Link>
        </Card>
      </div>
    </>
  );
}
